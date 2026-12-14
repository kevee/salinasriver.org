import fetchGauges from './fetch-gauges'
import fetchLagoonGauge from './fetch-lagoon-gauge'
import addRiverFlow from '../river'
import { flowStatus } from './flow-status'
import { isHuntingSeason } from './hunting-season'
import type { GaugeWithMeasurements } from './fetch-gauges'

interface AccessPoint {
  lat: number
  [key: string]: any
}

const addGlobalData = async (eleventyConfig) => {
  const gauges = await fetchGauges()
  // Fetch gauge data and store it in a global variable
  eleventyConfig.addGlobalData('gauges', gauges)

  //eleventyConfig.addGlobalData('lagoonGaugeHeight', fetchLagoonGauge)

  // Readings and layout for the river flow diagram
  await addRiverFlow(eleventyConfig)

  // If any guage data's height is greater than the flood level, set isFlooding to true
  eleventyConfig.addGlobalData(
    'eleventyComputed.isFlooding',
    () => (data) =>
      data &&
      data.gauges.some(
        (gauge) => gauge.height != null && gauge.height >= gauge.flood,
      ),
  )

  eleventyConfig.addGlobalData(
    'eleventyComputed.accessPointsSortLatitude',
    () => (data) => {
      if (!data || !data.accessPoints) {
        console.log('POINT FAILED')
        return []
      }
      return Object.values(
        data.accessPoints as Record<string, AccessPoint>,
      ).sort((a: AccessPoint, b: AccessPoint) => a.lat - b.lat)
    },
  )

  eleventyConfig.addGlobalData(
    'eleventyComputed.accessPointsByCounty',
    () => (data) => {
      if (!data || !data.accessPoints) return []
      const sorted = Object.values(
        data.accessPoints as Record<string, AccessPoint>,
      ).sort((a: AccessPoint, b: AccessPoint) => a.lat - b.lat)
      const groups: Record<string, AccessPoint[]> = {}
      for (const point of sorted) {
        const county = point.county || 'Unknown'
        if (!groups[county]) groups[county] = []
        groups[county].push(point)
      }
      return Object.entries(groups).map(([county, points]) => ({
        county,
        points,
      }))
    },
  )

  eleventyConfig.addGlobalData(
    'eleventyComputed.tripsSortLatitude',
    () => (data) => {
      if (!data || !data.trips) {
        return []
      }
      return Object.values(data.trips as Record<string, AccessPoint>).sort(
        (a: AccessPoint, b: AccessPoint) => a.lat - b.lat,
      )
    },
  )

  eleventyConfig.addFilter(
    'flowStatus',
    (gaugeName: string, flowLow: number, flowHigh: number) => {
      const gauge = gauges.find(
        (g: GaugeWithMeasurements) => g.name === gaugeName,
      )
      return flowStatus(gauge?.cfs, flowLow, flowHigh)
    },
  )

  // Whether the refuge's waterfowl hunting season is on at build time
  eleventyConfig.addFilter('isHuntingSeason', () => isHuntingSeason())

  eleventyConfig.addFilter('gauge', (gaugeName: string, attribute: string) => {
    const gauge = gauges.find(
      (g: GaugeWithMeasurements) => g.name === gaugeName,
    )
    if (!gauge) {
      return null
    }
    if (attribute === 'url') {
      return `https://waterdata.usgs.gov/monitoring-location/${gauge?.id}`
    }
    return gauge?.[attribute]
  })
}

export default addGlobalData
