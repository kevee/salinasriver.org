import { TIME_ZONE } from './readings.js'

/**
 * Formats a flow in cfs. Low flows keep their decimals, because the
 * difference between 0.05 and 4 cfs matters on a river that often runs dry.
 */
const formatFlow = (value: number, locale: string): string => {
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
  return value.toLocaleString(locale, { maximumFractionDigits: digits })
}

const formatDecimal = (value: number, locale: string, digits = 1): string =>
  value.toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })

/** "Nov 28, 12:30 PM", in California time. */
const formatShortDateTime = (iso: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(new Date(iso))

/** "Nov 27", from a YYYY-MM-DD date with no time of day. */
const formatShortDate = (date: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date.slice(0, 10)}T12:00:00Z`))

/** "November" for 11. */
const monthName = (month: number, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month - 1, 15)),
  )

const formatList = (items: string[], locale: string): string =>
  new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(
    items,
  )

export {
  formatFlow,
  formatDecimal,
  formatShortDateTime,
  formatShortDate,
  monthName,
  formatList,
}
