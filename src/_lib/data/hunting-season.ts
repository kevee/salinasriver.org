/**
 * Months when waterfowl hunters may be in the Salinas River National Wildlife
 * Refuge. The refuge says the season runs from "approximately mid-October to
 * mid-January", and the state season it follows ran October 24 to January 31
 * in 2026-27. The alert covers all of October through January so it never
 * starts late or ends early when the state moves the dates.
 *
 * https://www.fws.gov/refuge/salinas-river/visit-us/activities/hunting
 * https://wildlife.ca.gov/Hunting/Waterfowl
 */
const HUNTING_MONTHS = [10, 11, 12, 1]

/** Whether a date falls in the refuge's waterfowl hunting season, in Pacific time. */
const isHuntingSeason = (date: Date = new Date()): boolean => {
  const month = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'numeric',
    }).format(date),
  )
  return HUNTING_MONTHS.includes(month)
}

export { isHuntingSeason }
