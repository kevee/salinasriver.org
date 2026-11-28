import Fetch from '@11ty/eleventy-fetch'

/**
 * Client for the USGS Water Data API (api.waterdata.usgs.gov).
 *
 * This replaces the legacy waterservices.usgs.gov endpoints, which USGS is
 * retiring in February 2027. Every function here returns an empty result when
 * USGS is unreachable, so an outage degrades the pages instead of failing the
 * build.
 */

const API = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections'

/** USGS parameter codes used on this site. */
const PARAMETERS = {
  discharge: '00060', // cubic feet per second
  gageHeight: '00065', // feet
  lakeElevation: '62614', // feet above NGVD29, the datum the water agencies use
} as const

type UsgsReading = {
  value: number
  /** ISO timestamp of the observation, not of the build. */
  observedAt: string
  /** USGS marks recent data as provisional until it has been reviewed. */
  provisional: boolean
}

/** Latest readings, keyed by USGS site number and then by parameter code. */
type UsgsLatest = Record<number, Record<string, UsgsReading>>

type UsgsDailyValue = {
  /** Local calendar date, YYYY-MM-DD. */
  date: string
  value: number
}

const fetchOptions = () =>
  process.env.USGS_API_KEY
    ? { headers: { 'X-Api-Key': process.env.USGS_API_KEY } }
    : {}

const siteParam = (siteIds: number[]) =>
  siteIds.map((id) => `USGS-${id}`).join(',')

const request = async (collection: string, query: Record<string, string>) => {
  const params = new URLSearchParams({ f: 'json', limit: '1000', ...query })
  const data = await Fetch(`${API}/${collection}/items?${params}`, {
    duration: '1h',
    type: 'json',
    fetchOptions: fetchOptions(),
  })
  return (data?.features || []).map((feature: any) => feature.properties)
}

const latestRequests = new Map<string, Promise<UsgsLatest>>()

/**
 * Fetches the most recent reading of each parameter at each site, in one
 * request. Sites or parameters with no data are left out of the result.
 */
const fetchLatest = (
  siteIds: number[],
  parameterCodes: string[],
): Promise<UsgsLatest> => {
  const key = `${siteIds.join(',')}|${parameterCodes.join(',')}`
  const existing = latestRequests.get(key)
  if (existing) return existing

  const pending = (async () => {
    const latest: UsgsLatest = {}
    try {
      const rows = await request('latest-continuous', {
        monitoring_location_id: siteParam(siteIds),
        parameter_code: parameterCodes.join(','),
      })
      for (const row of rows) {
        const site = parseInt(
          String(row.monitoring_location_id).replace('USGS-', ''),
          10,
        )
        const value = parseFloat(row.value)
        if (isNaN(site) || isNaN(value) || !row.time) continue
        latest[site] = latest[site] || {}
        latest[site][row.parameter_code] = {
          value,
          observedAt: new Date(row.time).toISOString(),
          provisional: row.approval_status !== 'Approved',
        }
      }
    } catch (err: any) {
      console.warn('[usgs] Could not fetch latest readings:', err.message)
    }
    return latest
  })()

  latestRequests.set(key, pending)
  return pending
}

/**
 * Fetches daily mean values for one site and parameter between two local
 * dates (inclusive), sorted oldest first.
 */
const fetchDailyMeans = async (
  siteId: number,
  parameterCode: string,
  startDate: string,
  endDate: string,
): Promise<UsgsDailyValue[]> => {
  try {
    const rows = await request('daily', {
      monitoring_location_id: siteParam([siteId]),
      parameter_code: parameterCode,
      statistic_id: '00003', // daily mean
      time: `${startDate}/${endDate}`,
    })
    return rows
      .map((row: any) => ({
        date: String(row.time).slice(0, 10),
        value: parseFloat(row.value),
      }))
      .filter((row: UsgsDailyValue) => !isNaN(row.value))
      .sort((a: UsgsDailyValue, b: UsgsDailyValue) =>
        a.date.localeCompare(b.date),
      )
  } catch (err: any) {
    console.warn(
      `[usgs] Could not fetch daily values for ${siteId}:`,
      err.message,
    )
    return []
  }
}

const monitoringLocationUrl = (siteId: number) =>
  `https://waterdata.usgs.gov/monitoring-location/USGS-${siteId}/`

export { PARAMETERS, fetchLatest, fetchDailyMeans, monitoringLocationUrl }

export type { UsgsReading, UsgsLatest, UsgsDailyValue }
