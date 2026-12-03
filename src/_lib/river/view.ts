import i18next from 'i18next'
import { monitoringLocationUrl } from '../data/usgs.js'
import gauges from '../data/gauges.js'
import { flowStatus } from '../data/flow-status.js'
import type { FlowStatus } from '../data/flow-status.js'
import { placeAccessPoints } from './access.js'
import type { AccessPoint } from './access.js'
import { floodCategory } from './flood.js'
import type { FloodCategory } from './flood.js'
import { formatFlow, formatList } from './format.js'
import {
  layoutRows,
  renderRow,
  renderTank,
  PASS_HEAD_HEIGHT,
} from './layout.js'
import type { Flow, LayoutRow } from './layout.js'
import { localDate } from './readings.js'
import type { Readings } from './readings.js'
import { reservoirs } from './reservoirs.js'
import { stations } from './system.js'
import type { Station } from './system.js'

/**
 * Turns the river model and today's readings into what the page renders:
 * one row per station or access point, with its drawing, its numbers and
 * its status.
 */

type ReleaseSchedule = {
  year: number
  status: string
  draftDate: string
  sourceName: string
  sourceUrl: string
  reservoirDataUrl: string
  months: {
    month: number
    combined: number
    nacimiento: number
    sanAntonio: number
  }[]
}

type RowStatus = 'water' | 'dry' | 'unknown'

type ReservoirView = {
  /** Share of capacity, 0 to 100. Null with no storage reading. */
  percent: number | null
  acreFeet: number | null
  storageObservedAt: string | null
  storageDateOnly: boolean
  elevation: number | null
  elevationObservedAt: string | null
  feetBelowFull: number | null
  sourceName: { en: string; es: string }
  sourceUrl: string
}

type ReleaseView = {
  /** True when a USGS gauge measures the release. */
  gauged: boolean
  /** Planned mean release for this month, in cfs. */
  planned: number | null
  /** The month the plan is for, 1 to 12. */
  month: number
  monthToDate: number | null
  monthToDateDays: number
}

type FloodView = {
  /** The stage NOAA last observed, in feet. Null with no current reading. */
  stage: number | null
  observedAt: string | null
  /** The category the river is in now. */
  category: FloodCategory
  /** NOAA's flood stage for this gauge, in feet. */
  floodStage: number
  /** Feet below flood stage. Negative when the river is above it. */
  feetBelow: number | null
  /** The highest forecast stage, when NOAA has a current forecast. */
  forecast: { stage: number; validAt: string; category: FloodCategory } | null
  /** NOAA's page for this gauge. */
  url: string
}

type AccessView = {
  /**
   * How the flow at the access point's gauge compares with the range
   * recommended for it. Null when the gauge has no current reading.
   */
  status: FlowStatus | null
}

type RowView = {
  id: string
  kind: Station['kind'] | 'access'
  lane: Station['lane']
  node: 'dot' | 'tank' | 'marker' | 'mouth' | 'access'
  translate: Station['translate']
  /** Site path of the row's page, without the language. */
  link: string | null
  usgsUrl: string | null
  /** Null for stations that do not measure flow. */
  status: RowStatus | null
  flow: number | null
  height: number | null
  observedAt: string | null
  provisional: boolean
  /** When a stale reading was last seen, if USGS has stopped reporting. */
  lastSeen: string | null
  reservoir: ReservoirView | null
  release: ReleaseView | null
  /** Null for stations NOAA has no flood stage for. */
  flood: FloodView | null
  /** Set on access point rows only. */
  access: AccessView | null
  /** SVG markup for the row's piece of river. */
  graph: string
  /**
   * The same piece of river with the access points hidden. Set only on the
   * stations that draw differently then: with fewer rows between two gauges,
   * each row takes a bigger share of the taper.
   */
  graphWithoutAccess: string | null
  /** SVG markup for the reservoir tank. */
  tank: string | null
}

type RiverFlow = {
  generatedAt: string
  rows: RowView[]
  /** One-sentence status of the river, per language. */
  summary: Record<string, string>
  schedule: ReleaseSchedule
}

/** A reading older than this is treated as no reading. */
const STALE_HOURS = 36

const isStale = (observedAt: string, generatedAt: string) =>
  new Date(generatedAt).getTime() - new Date(observedAt).getTime() >
  STALE_HOURS * 60 * 60 * 1000

const measuresFlow = (station: Station) =>
  station.kind === 'gauge' || station.kind === 'release'

/** A row before its drawing is added. */
type StationRow = Omit<RowView, 'graph' | 'graphWithoutAccess'>

const buildRow = (
  station: Station,
  readings: Readings,
  schedule: ReleaseSchedule,
): StationRow => {
  const reading = readings.stations[station.id] || {}
  const generatedAt = readings.generatedAt

  const flowReading = reading.flow
  const flowIsCurrent =
    !!flowReading && !isStale(flowReading.observedAt, generatedAt)
  const flow = flowReading && flowIsCurrent ? flowReading.value : null

  let status: RowStatus | null = null
  if (measuresFlow(station)) {
    status = flow === null ? 'unknown' : flow <= 0 ? 'dry' : 'water'
  }

  let reservoir: ReservoirView | null = null
  let tank: string | null = null
  if (station.kind === 'reservoir' && station.reservoir) {
    const facts = reservoirs[station.reservoir]
    const storage = readings.storage[station.reservoir]
    const usgsElevation =
      reading.elevation && !isStale(reading.elevation.observedAt, generatedAt)
        ? reading.elevation
        : undefined
    const elevation = usgsElevation?.value ?? storage?.elevation ?? null
    const percent = storage ? (storage.acreFeet / facts.capacity) * 100 : null
    reservoir = {
      percent,
      acreFeet: storage ? storage.acreFeet : null,
      storageObservedAt: storage ? storage.observedAt : null,
      storageDateOnly: storage ? storage.dateOnly : false,
      elevation,
      elevationObservedAt: usgsElevation
        ? usgsElevation.observedAt
        : storage?.elevation != null
          ? storage.observedAt
          : null,
      feetBelowFull: elevation === null ? null : facts.fullElevation - elevation,
      sourceName: facts.storageSource.name,
      sourceUrl: facts.storageSource.url,
    }
    tank = renderTank(
      percent,
      Object.values(facts.marks).map((mark) => (mark / facts.capacity) * 100),
    )
  }

  let release: ReleaseView | null = null
  if (station.kind === 'release' && station.reservoir) {
    const today = localDate(new Date(generatedAt))
    const year = parseInt(today.slice(0, 4), 10)
    const month = parseInt(today.slice(5, 7), 10)
    const planned =
      schedule.year === year
        ? schedule.months.find((entry) => entry.month === month)
        : undefined
    const monthToDate = readings.monthToDate[station.id]
    release = {
      gauged: !!station.usgs,
      planned: planned
        ? (planned[station.reservoir as 'nacimiento' | 'sanAntonio'] ?? null)
        : null,
      month,
      monthToDate: monthToDate ? monthToDate.mean : null,
      monthToDateDays: monthToDate ? monthToDate.days : 0,
    }
  }

  let flood: FloodView | null = null
  const floodReading = readings.flood?.[station.id]
  const gauge = gauges.find((g) => g.name === station.gauge)
  if (floodReading && floodReading.stages.minor !== null && gauge) {
    const observed =
      floodReading.observed &&
      !isStale(floodReading.observed.observedAt, generatedAt)
        ? floodReading.observed
        : null
    // A forecast peak that has already passed says nothing about what is next
    const forecast =
      floodReading.forecast &&
      new Date(floodReading.forecast.validAt) > new Date(generatedAt)
        ? floodReading.forecast
        : null
    flood = {
      stage: observed ? observed.stage : null,
      observedAt: observed ? observed.observedAt : null,
      category: observed
        ? floodCategory(observed.stage, floodReading.stages)
        : 'none',
      floodStage: floodReading.stages.minor,
      feetBelow: observed ? floodReading.stages.minor - observed.stage : null,
      forecast: forecast
        ? {
            ...forecast,
            category: floodCategory(forecast.stage, floodReading.stages),
          }
        : null,
      url: gauge.floodUrl,
    }
  }

  return {
    id: station.id,
    kind: station.kind,
    lane: station.lane,
    node:
      station.kind === 'reservoir'
        ? 'tank'
        : station.mouth
          ? 'mouth'
          : station.kind === 'marker'
            ? 'marker'
            : 'dot',
    translate: station.translate,
    link: station.link || null,
    usgsUrl: station.usgs ? monitoringLocationUrl(station.usgs) : null,
    status,
    flow,
    height:
      reading.height && !isStale(reading.height.observedAt, generatedAt)
        ? reading.height.value
        : null,
    observedAt: flowReading && flowIsCurrent ? flowReading.observedAt : null,
    provisional: flowReading ? flowReading.provisional : false,
    lastSeen: flowReading && !flowIsCurrent ? flowReading.observedAt : null,
    reservoir,
    release,
    flood,
    access: null,
    tank,
  }
}

/**
 * An access point's row. It says one thing: whether the flow is good there,
 * judged the same way as on the access point's own page.
 */
const buildAccessRow = (
  point: AccessPoint,
  stationRows: StationRow[],
): StationRow => {
  const station = stations.find((s) => s.gauge === point.gauge)
  const gaugeRow = stationRows.find((row) => row.id === station?.id)
  return {
    id: `access-${point.slug}`,
    kind: 'access',
    lane: 'main',
    node: 'access',
    translate: {
      en: { name: point.translate.en.title },
      es: { name: point.translate.es.title },
    },
    link: `/access-points/${point.slug}/`,
    usgsUrl: null,
    status: null,
    flow: null,
    height: null,
    observedAt: null,
    provisional: false,
    lastSeen: null,
    reservoir: null,
    release: null,
    flood: null,
    access: {
      status: flowStatus(gaugeRow?.flow, point.flowLow, point.flowHigh),
    },
    tank: null,
  }
}

/**
 * Writes the one-sentence status shown above the diagram. It only states
 * what the gauges measured, so it stays true on a river that can be dry in
 * the middle and wet at both ends.
 */
const buildSummary = (rows: StationRow[], locale: string) => {
  const t = (key: string, values: Record<string, string> = {}) =>
    i18next.t(`riverFlow.summary.${key}`, {
      lng: locale,
      interpolation: { escapeValue: false },
      ...values,
    })
  const names = (list: StationRow[]) =>
    formatList(
      list.map((row) => row.translate[locale as 'en' | 'es'].name),
      locale,
    )

  const sentences: string[] = []

  const release = rows.find((row) => row.id === 'nacimientoRelease')
  if (release && release.flow !== null) {
    sentences.push(t('release', { flow: formatFlow(release.flow, locale) }))
  }

  const mainstem = rows.filter(
    (row) => row.lane === 'main' && row.kind === 'gauge',
  )
  const flowing = mainstem.filter((row) => row.status === 'water')
  const dry = mainstem.filter((row) => row.status === 'dry')
  const unknown = mainstem.filter((row) => row.status === 'unknown')

  if (flowing.length === mainstem.length) {
    sentences.push(t('allFlowing'))
  } else if (dry.length === mainstem.length) {
    sentences.push(t('allDry'))
  } else {
    if (flowing.length) sentences.push(t('flowing', { places: names(flowing) }))
    if (dry.length) sentences.push(t('dry', { places: names(dry) }))
  }
  if (unknown.length) {
    sentences.push(t('noReading', { places: names(unknown) }))
  }

  // Flooding leads the summary: it is the thing a reader most needs to know
  const flooding = rows.filter(
    (row) => row.flood && !['none', 'action'].includes(row.flood.category),
  )
  const nearFlood = rows.filter((row) => row.flood?.category === 'action')
  const warnings: string[] = []
  if (flooding.length) {
    warnings.push(t('flooding', { places: names(flooding) }))
  }
  if (nearFlood.length) {
    warnings.push(t('nearFlood', { places: names(nearFlood) }))
  }
  sentences.unshift(...warnings)

  return sentences.join(' ')
}

const buildRiverFlow = (
  readings: Readings,
  schedule: ReleaseSchedule,
  accessPoints: AccessPoint[] = [],
): RiverFlow => {
  const stationRows = stations.map((station) =>
    buildRow(station, readings, schedule),
  )

  const placed = placeAccessPoints(stations, accessPoints)
  const rows = placed.map((item) =>
    item.point
      ? buildAccessRow(item.point, stationRows)
      : stationRows[stations.indexOf(item.station)],
  )

  const stationLayoutRows: LayoutRow[] = stations.map((station, i) => ({
    id: station.id,
    lane: station.lane,
    flow: (measuresFlow(station) ? stationRows[i].flow : undefined) as Flow,
    joins: station.joins,
  }))
  const layouts = layoutRows(
    placed.map((item, i) =>
      item.point
        ? { id: rows[i].id, lane: 'main', flow: undefined, passes: true }
        : stationLayoutRows[stations.indexOf(item.station)],
    ),
  )
  // The river as it is drawn when the reader hides the access points
  const withoutAccess = layoutRows(stationLayoutRows).map((layout) =>
    renderRow(layout),
  )

  return {
    generatedAt: readings.generatedAt,
    rows: rows.map((row, i) => {
      const station = placed[i].station
      const graph = renderRow(
        layouts[i],
        station ? undefined : PASS_HEAD_HEIGHT,
      )
      const plain = station ? withoutAccess[stations.indexOf(station)] : graph
      return {
        ...row,
        graph,
        graphWithoutAccess: plain === graph ? null : plain,
      }
    }),
    summary: {
      en: buildSummary(stationRows, 'en'),
      es: buildSummary(stationRows, 'es'),
    },
    schedule,
  }
}

export { buildRiverFlow, STALE_HOURS }

export type {
  RiverFlow,
  RowView,
  AccessView,
  ReservoirView,
  ReleaseView,
  FloodView,
  ReleaseSchedule,
}
