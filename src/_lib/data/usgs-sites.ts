import gauges from './gauges.js'
import { PARAMETERS } from './usgs.js'
import { stations } from '../river/system.js'

/**
 * Every USGS site the site reads, so the access point pages and the river
 * flow diagram share one request to USGS.
 */
const usgsSites: number[] = [
  ...new Set([
    ...gauges.map((gauge) => gauge.id),
    ...stations.flatMap((station) => (station.usgs ? [station.usgs] : [])),
  ]),
].sort((a, b) => a - b)

const usgsParameters: string[] = [
  PARAMETERS.discharge,
  PARAMETERS.gageHeight,
  PARAMETERS.lakeElevation,
]

export { usgsSites, usgsParameters }
