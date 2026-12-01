import Fetch from '@11ty/eleventy-fetch'
import gauges from '../data/gauges.js'
import { stations } from './system.js'

/**
 * Flood stages and forecasts from NOAA's National Water Prediction Service.
 *
 * NOAA sets the official flood stages for a gauge and forecasts the river
 * level several days out. Not every gauge has them: NOAA has no flood stages
 * for King City or Chualar.
 *
 * NOAA's stage is not always the same number as the USGS gage height (they
 * differ at Spreckels), so a station's flood status is worked out from
 * NOAA's own observed stage, never from the USGS reading.
 */

/**
 * NOAA's flood categories, lowest to highest. "action" is the level where
 * agencies start preparing; "minor" is what NOAA calls flood stage.
 */
type FloodCategory = 'none' | 'action' | 'minor' | 'moderate' | 'major'

type FloodStages = {
  action: number | null
  minor: number | null
  moderate: number | null
  major: number | null
}

type FloodReading = {
  /** Stage thresholds in feet. Null where NOAA has not defined one. */
  stages: FloodStages
  /** The latest stage NOAA observed, in feet. */
  observed: { stage: number; observedAt: string } | null
  /** The highest stage in NOAA's current forecast, in feet. */
  forecast: { stage: number; validAt: string } | null
}

const CATEGORIES: Exclude<FloodCategory, 'none'>[] = [
  'major',
  'moderate',
  'minor',
  'action',
]

/** The highest flood category a stage has reached. */
const floodCategory = (stage: number, stages: FloodStages): FloodCategory => {
  for (const category of CATEGORIES) {
    const threshold = stages[category]
    if (threshold !== null && stage >= threshold) return category
  }
  return 'none'
}

/** NOAA uses -9999 and -999 for "not defined". */
const defined = (value: unknown): number | null =>
  typeof value === 'number' && value > -900 ? value : null

/** The NOAA gauge id is the last part of the gauge's NOAA page address. */
const noaaGaugeId = (floodUrl: string) => floodUrl.split('/').filter(Boolean).pop()

const fetchGaugeFlood = async (
  noaaId: string,
): Promise<FloodReading | null> => {
  const data = await Fetch(
    `https://api.water.noaa.gov/nwps/v1/gauges/${noaaId}`,
    { duration: '1h', type: 'json' },
  )
  const categories = data?.flood?.categories || {}
  const stages: FloodStages = {
    action: defined(categories.action?.stage),
    minor: defined(categories.minor?.stage),
    moderate: defined(categories.moderate?.stage),
    major: defined(categories.major?.stage),
  }
  // Without a flood stage there is nothing to compare the river against
  if (stages.minor === null) return null

  const reading = (status: any, timeKey: 'observedAt' | 'validAt') => {
    const stage = defined(status?.primary)
    const time = new Date(status?.validTime)
    if (stage === null || isNaN(time.getTime()) || time.getFullYear() < 2000) {
      return null
    }
    return { stage, [timeKey]: time.toISOString() }
  }

  return {
    stages,
    observed: reading(data?.status?.observed, 'observedAt') as
      | FloodReading['observed']
      | null,
    forecast: reading(data?.status?.forecast, 'validAt') as
      | FloodReading['forecast']
      | null,
  }
}

/**
 * Fetches flood readings for every station that has a NOAA gauge, keyed by
 * station id. A gauge NOAA cannot answer for is left out.
 */
const fetchFlood = async (): Promise<Record<string, FloodReading>> => {
  const flood: Record<string, FloodReading> = {}
  await Promise.all(
    stations.map(async (station) => {
      const gauge = gauges.find((g) => g.name === station.gauge)
      const noaaId = gauge && noaaGaugeId(gauge.floodUrl)
      if (!noaaId) return
      try {
        const reading = await fetchGaugeFlood(noaaId)
        if (reading) flood[station.id] = reading
      } catch (err: any) {
        console.warn(
          `[river] Could not fetch flood stages for ${station.id}:`,
          err.message,
        )
      }
    }),
  )
  return flood
}

export { fetchFlood, floodCategory }

export type { FloodCategory, FloodStages, FloodReading }
