import fs from 'node:fs'
import path from 'node:path'
import {
  formatFlow,
  formatDecimal,
  formatShortDateTime,
  formatShortDate,
  monthName,
} from './format.js'
import { fetchReadings } from './readings.js'
import { buildRiverFlow } from './view.js'
import type { ReleaseSchedule } from './view.js'

const loadReleaseSchedule = (): ReleaseSchedule =>
  JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), 'src', '_data', 'releaseSchedule.json'),
      'utf8',
    ),
  )

/**
 * Adds the `riverFlow` global data used by the river flow page, and the
 * locale-aware formatting filters its components use.
 */
const addRiverFlow = async (eleventyConfig) => {
  const readings = await fetchReadings()
  eleventyConfig.addGlobalData(
    'riverFlow',
    buildRiverFlow(readings, loadReleaseSchedule()),
  )

  const locale = (context) => context.page?.lang || 'en'

  eleventyConfig.addFilter('formatFlow', function (value) {
    if (value == null) return ''
    return formatFlow(Number(value), locale(this))
  })

  eleventyConfig.addFilter('formatDecimal', function (value, digits = 1) {
    if (value == null) return ''
    return formatDecimal(Number(value), locale(this), digits)
  })

  eleventyConfig.addFilter('formatShortDateTime', function (iso: string) {
    if (!iso) return ''
    return formatShortDateTime(iso, locale(this))
  })

  eleventyConfig.addFilter('formatShortDate', function (date: string) {
    if (!date) return ''
    return formatShortDate(date, locale(this))
  })

  eleventyConfig.addFilter('monthName', function (month: number) {
    return monthName(Number(month), locale(this))
  })
}

export default addRiverFlow
