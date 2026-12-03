import type { Station } from './system.js'

/**
 * Access points on the river flow diagram. They are the files in
 * src/_data/accessPoints; this places them between the stations.
 */

/** The parts of an access point's JSON file the diagram uses. */
type AccessPoint = {
  slug: string
  /** Name of the gauge in data/gauges.ts that the flow range is set against. */
  gauge: string
  flowLow: number
  flowHigh: number
  /** Miles up the river from its mouth. Without one, the point is left out. */
  riverMile?: number
  translate: { en: { title: string }; es: { title: string } }
}

type Placed =
  | { station: Station; point?: undefined }
  | { point: AccessPoint; station?: undefined }

/**
 * Lists the stations and the access points together, upstream to downstream.
 *
 * Stations keep their order. An access point goes after the last station
 * that is at or above it on the river, so a point at a gauge sits right
 * below the gauge. Only stations with a river mile count, which keeps access
 * points out of the middle of a tributary: they wait for the row where the
 * tributary joins.
 */
const placeAccessPoints = (
  stations: Station[],
  points: AccessPoint[],
): Placed[] => {
  const remaining = points
    .filter((point) => typeof point.riverMile === 'number')
    .sort(
      (a, b) =>
        (b.riverMile as number) - (a.riverMile as number) ||
        a.slug.localeCompare(b.slug),
    )
  const anchors = stations.filter((station) => station.riverMile !== undefined)

  const placed: Placed[] = []
  const take = (above: (mile: number) => boolean) => {
    while (remaining.length && above(remaining[0].riverMile as number)) {
      placed.push({ point: remaining.shift() as AccessPoint })
    }
  }

  // Anything above the first station comes before it
  const first = anchors[0]
  if (first) take((mile) => mile > (first.riverMile as number))

  stations.forEach((station) => {
    placed.push({ station })
    const anchor = anchors.indexOf(station)
    if (anchor === -1) return
    const next = anchors[anchor + 1]
    take((mile) => !next || mile > (next.riverMile as number))
  })

  return placed
}

export { placeAccessPoints }

export type { AccessPoint, Placed }
