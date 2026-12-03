import fs from 'node:fs'
import path from 'node:path'
import Fetch, { AssetCache } from '@11ty/eleventy-fetch'
import { PARAMETERS, fetchLatest, fetchDailyMeans } from '../data/usgs.js'
import type { UsgsReading } from '../data/usgs.js'
import { usgsSites, usgsParameters } from '../data/usgs-sites.js'
import { fetchFlood } from './flood.js'
import type { FloodReading } from './flood.js'
import { cdecStations, SLO_SALINAS_RESERVOIR } from './reservoirs.js'
import { stations } from './system.js'
import type { ReservoirId } from './system.js'

/**
 * Everything the river flow diagram needs to know about today, gathered from
 * USGS, CDEC, San Luis Obispo County and NOAA. Each source fails on its own: a
 * missing source leaves its part of the readings empty.
 */

type StationReading = {
  /** Discharge in cubic feet per second. */
  flow?: UsgsReading
  /** Gage height in feet. */
  height?: UsgsReading
  /** Lake surface elevation in feet. */
  elevation?: UsgsReading
}

type StorageReading = {
  acreFeet: number
  /** ISO timestamp or YYYY-MM-DD date the storage was reported for. */
  observedAt: string
  /** True when observedAt is a date with no time of day. */
  dateOnly: boolean
  /** Lake elevation, when the storage source reports it. */
  elevation?: number
}

type MonthToDate = {
  /** Mean of the daily mean flows so far this month, in cfs. */
  mean: number
  days: number
  /** YYYY-MM-DD of the last day included. */
  through: string
}

type Readings = {
  /** ISO timestamp the readings were gathered. */
  generatedAt: string
  /** Latest USGS readings, keyed by station id from system.ts. */
  stations: Record<string, StationReading>
  storage: Partial<Record<ReservoirId, StorageReading>>
  /** Month-to-date mean release, keyed by station id. */
  monthToDate: Record<string, MonthToDate>
  /** NOAA flood stages and forecasts, keyed by station id. */
  flood?: Record<string, FloodReading>
}

const TIME_ZONE = 'America/Los_Angeles'

/**
 * A CDEC date as YYYY-MM-DD. CDEC writes dates without leading zeros
 * ("2026-12-1 00:00"), which neither sort nor parse as they are.
 */
const cdecDate = (date: unknown): string | null => {
  const match = String(date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!match) return null
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

/** The local calendar date in California, as YYYY-MM-DD. */
const localDate = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date)

const fetchStationReadings = async () => {
  const latest = await fetchLatest(usgsSites, usgsParameters)
  const readings: Record<string, StationReading> = {}
  for (const station of stations) {
    if (!station.usgs) continue
    const site = latest[station.usgs] || {}
    readings[station.id] = {
      flow: site[PARAMETERS.discharge],
      height: site[PARAMETERS.gageHeight],
      elevation: site[PARAMETERS.lakeElevation],
    }
  }
  return readings
}

/**
 * Daily storage for Nacimiento and San Antonio from the California Data
 * Exchange Center. CDEC lags by a day or two and marks missing days -9999.
 */
const fetchCdecStorage = async (now: Date) => {
  const storage: Partial<Record<ReservoirId, StorageReading>> = {}
  const start = localDate(new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000))
  const params = new URLSearchParams({
    Stations: Object.values(cdecStations).join(','),
    SensorNums: '15', // reservoir storage, acre-feet
    dur_code: 'D',
    Start: start,
    End: localDate(now),
  })
  try {
    const rows = await Fetch(
      `https://cdec.water.ca.gov/dynamicapp/req/JSONDataServlet?${params}`,
      { duration: '1h', type: 'json' },
    )
    for (const [reservoir, code] of Object.entries(cdecStations)) {
      const latest = rows
        .filter((row: any) => row.stationId === code && row.value > 0)
        .map((row: any) => ({ value: row.value, date: cdecDate(row.date) }))
        .filter((row: any) => row.date)
        .sort((a: any, b: any) => a.date.localeCompare(b.date))
        .pop()
      if (!latest) continue
      storage[reservoir as ReservoirId] = {
        acreFeet: latest.value,
        observedAt: latest.date,
        dateOnly: true,
      }
    }
  } catch (err: any) {
    console.warn('[river] Could not fetch CDEC storage:', err.message)
  }
  return storage
}

/**
 * The county's real-time site sets a session cookie on a redirect before it
 * serves the page, so we follow redirects by hand and carry the cookie.
 */
const fetchWithCookies = async (url: string) => {
  const cookies = new Map<string, string>()
  let current = url
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(current, {
      redirect: 'manual',
      headers: {
        'User-Agent': 'salinasriver.org site build (+https://salinasriver.org)',
        Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      signal: AbortSignal.timeout(20000),
    })
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      const index = pair.indexOf('=')
      cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1))
    }
    const location = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current).toString()
      continue
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return response.text()
  }
  throw new Error('Too many redirects')
}

/** Reads one tile ("Current Storage", "Reservoir Elevation") off the page. */
const parseSloTile = (html: string, label: string) => {
  const match = html.match(
    new RegExp(
      `${label}\\s*<small>[\\s\\S]*?<div class="h3">\\s*([\\d.,-]+)[\\s\\S]*?data-livestamp="([^"]+)"`,
    ),
  )
  if (!match) return null
  const value = parseFloat(match[1].replace(/,/g, ''))
  const observedAt = new Date(match[2])
  if (isNaN(value) || isNaN(observedAt.getTime())) return null
  return { value, observedAt: observedAt.toISOString() }
}

/**
 * Santa Margarita Lake has no USGS or CDEC feed. San Luis Obispo County
 * publishes it on a web page with no API, so we read the numbers off the
 * page. If the page changes shape, the lake shows "no reading".
 */
const fetchSantaMargaritaStorage = async (): Promise<
  StorageReading | undefined
> => {
  const asset = new AssetCache('slo-salinas-reservoir')
  if (asset.isCacheValid('1h')) {
    return asset.getCachedValue()
  }
  try {
    const html = await fetchWithCookies(SLO_SALINAS_RESERVOIR)
    const storage = parseSloTile(html, 'Current Storage')
    const elevation = parseSloTile(html, 'Reservoir Elevation')
    if (!storage) throw new Error('Storage not found on the page')
    const reading: StorageReading = {
      acreFeet: storage.value,
      observedAt: storage.observedAt,
      dateOnly: false,
      elevation: elevation?.value,
    }
    await asset.save(reading, 'json')
    return reading
  } catch (err: any) {
    console.warn(
      '[river] Could not read Santa Margarita Lake storage:',
      err.message,
    )
    return undefined
  }
}

/** Month-to-date mean flow at each gauged dam release. */
const fetchMonthToDate = async (now: Date) => {
  const monthToDate: Record<string, MonthToDate> = {}
  const today = localDate(now)
  const start = `${today.slice(0, 8)}01`
  for (const station of stations) {
    if (station.kind !== 'release' || !station.usgs) continue
    const days = await fetchDailyMeans(
      station.usgs,
      PARAMETERS.discharge,
      start,
      today,
    )
    if (!days.length) continue
    monthToDate[station.id] = {
      mean: days.reduce((sum, day) => sum + day.value, 0) / days.length,
      days: days.length,
      through: days[days.length - 1].date,
    }
  }
  return monthToDate
}

/**
 * Loads canned readings from src/_lib/river/fixtures/<name>.json. Set
 * RIVER_FIXTURE=<name> to see the diagram in a state the river is not in
 * today: a flood, a dry summer, or a data outage.
 */
const loadFixture = (name: string): Readings => {
  const file = path.join(
    process.cwd(),
    'src',
    '_lib',
    'river',
    'fixtures',
    `${name}.json`,
  )
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

const fetchReadings = async (): Promise<Readings> => {
  if (process.env.RIVER_FIXTURE) {
    console.log(`[river] Using fixture "${process.env.RIVER_FIXTURE}"`)
    return loadFixture(process.env.RIVER_FIXTURE)
  }

  const now = new Date()
  const [stationReadings, cdecStorage, santaMargarita, monthToDate, flood] =
    await Promise.all([
      fetchStationReadings(),
      fetchCdecStorage(now),
      fetchSantaMargaritaStorage(),
      fetchMonthToDate(now),
      fetchFlood(),
    ])

  const storage = { ...cdecStorage }
  if (santaMargarita) storage.santaMargarita = santaMargarita

  return {
    generatedAt: now.toISOString(),
    stations: stationReadings,
    storage,
    monthToDate,
    flood,
  }
}

export { fetchReadings, localDate, cdecDate, TIME_ZONE }

export type { Readings, StationReading, StorageReading, MonthToDate }
