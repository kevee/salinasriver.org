import gauges from './gauges.js'
import type { Gauge } from './gauges.js'
import { PARAMETERS, fetchLatest } from './usgs.js'
import { usgsSites, usgsParameters } from './usgs-sites.js'

/**
 * Represents a gauge with its current flow (cfs) and height measurements.
 * Extends the base Gauge type with additional measurement data.
 */
type GaugeWithMeasurements = Gauge & {
  /** Cubic feet per second, or null when USGS has no current reading */
  cfs: number | null
  /** Gage height in feet, or null when USGS has no current reading */
  height: number | null
  /** ISO timestamp of the flow observation */
  observedAt: string | null
  /** True while USGS still marks the reading as provisional */
  provisional: boolean
}

/**
 * Fetches the latest flow and gage height for each gauge.
 *
 * A missing reading is null, never 0. Zero means USGS measured a dry river.
 * @returns The list of gauges with their latest measurements
 */
const fetchGauges = async (): Promise<GaugeWithMeasurements[]> => {
  const latest = await fetchLatest(usgsSites, usgsParameters)

  if (!Object.keys(latest).length) {
    console.error('[fetch-gauges] No gauge readings found')
  }

  return gauges.map((gauge) => {
    const cfs = latest[gauge.id]?.[PARAMETERS.discharge]
    const height = latest[gauge.id]?.[PARAMETERS.gageHeight]
    return {
      ...gauge,
      cfs: cfs ? cfs.value : null,
      height: height ? height.value : null,
      observedAt: cfs?.observedAt || height?.observedAt || null,
      provisional: cfs?.provisional ?? true,
    }
  })
}

export default fetchGauges

export type { Gauge, GaugeWithMeasurements }
