import '../i18n/init'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ribbonWidth,
  chainSegments,
  layoutRows,
  renderRow,
  renderTank,
  segmentState,
  MIN_WIDTH,
  MAX_WIDTH,
} from './layout'
import type { LayoutRow } from './layout'
import { formatFlow } from './format'
import { floodCategory } from './flood'
import { buildRiverFlow } from './view'
import { cdecDate } from './readings'
import type { Readings } from './readings'
import { stations } from './system'

/**
 * Run with `npm test`. These cover the rules that decide what the diagram
 * claims about the river, using canned readings instead of live data.
 */

const fixture = (name: string): Readings =>
  JSON.parse(
    fs.readFileSync(
      path.join(process.cwd(), 'src/_lib/river/fixtures', `${name}.json`),
      'utf8',
    ),
  )

const schedule = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), 'src/_data/releaseSchedule.json'),
    'utf8',
  ),
)

const row = (flow: ReturnType<typeof buildRiverFlow>, id: string) => {
  const found = flow.rows.find((r) => r.id === id)
  assert.ok(found, `row ${id} exists`)
  return found
}

test('ribbon width grows with flow and stays inside its limits', () => {
  assert.equal(ribbonWidth(0), 0)
  assert.equal(ribbonWidth(0.05), MIN_WIDTH)
  assert.ok(ribbonWidth(60) < ribbonWidth(600))
  assert.equal(ribbonWidth(30000), MAX_WIDTH)
  // Square-root scale: four times the water is twice the width
  assert.ok(Math.abs(ribbonWidth(400) / ribbonWidth(100) - 2) < 0.001)
})

test('a segment is dry only when both ends measured zero', () => {
  assert.equal(segmentState({ from: 0, to: 0 }), 'dry')
  assert.equal(segmentState({ from: 12, to: 0 }), 'water')
  assert.equal(segmentState({ from: null, to: 0 }), 'unknown')
  assert.equal(segmentState({ from: 5, to: null }), 'unknown')
})

test('two gauges meet halfway and a lake passes inflow in and release out', () => {
  const tapered = chainSegments([100, 50], [false, false])
  assert.deepEqual(tapered[0].tail, { from: 100, to: 75 })
  assert.deepEqual(tapered[1].head, { from: 75, to: 50 })

  // inflow gauge, lake, release gauge
  const lake = chainSegments([20, undefined, 60], [false, false, false])
  assert.deepEqual(lake[0].tail, { from: 20, to: 20 })
  assert.deepEqual(lake[1].head, { from: 20, to: 20 })
  assert.deepEqual(lake[1].tail, { from: 60, to: 60 })
  assert.deepEqual(lake[2].head, { from: 60, to: 60 })
})

test('a missing reading never borrows a neighbor’s value', () => {
  const segments = chainSegments([100, null, 40], [false, false, false])
  assert.equal(segmentState(segments[1].head!), 'unknown')
  assert.equal(segmentState(segments[1].tail!), 'unknown')
  // The gauges on either side keep their own solid ribbon
  assert.deepEqual(segments[0].tail, { from: 100, to: 100 })
  assert.deepEqual(segments[2].head, { from: 40, to: 40 })
})

test('the mainstem only widens after a tributary joins', () => {
  const rows: LayoutRow[] = [
    { id: 'upper', lane: 'main', flow: 4 },
    { id: 'inflow', lane: 'tributary', flow: 20 },
    { id: 'lake', lane: 'tributary', flow: undefined },
    { id: 'release', lane: 'tributary', flow: 60, joins: true },
    { id: 'lower', lane: 'main', flow: 70 },
  ]
  const layout = layoutRows(rows)
  // Beside the tributary, the mainstem still carries only its own water
  assert.deepEqual(layout[1].main.tail, { from: 4, to: 4 })
  assert.deepEqual(layout[2].main.tail, { from: 4, to: 4 })
  // It widens in the row where the release joins
  assert.deepEqual(layout[3].main.tail, { from: 4, to: 64 })
  assert.equal(layout[3].joins, true)
  assert.deepEqual(layout[3].tributary.tail, { from: 60, to: 60 })
  // The next gauge tapers in from the estimate to its own reading
  assert.deepEqual(layout[4].main.head, { from: 64, to: 70 })
  // The tributary starts at its first station
  assert.equal(layout[1].tributary.head, null)
})

test('an ungauged tributary joins as unknown and adds nothing', () => {
  const layout = layoutRows([
    { id: 'upper', lane: 'main', flow: 50 },
    { id: 'release', lane: 'tributary', flow: null, joins: true },
    { id: 'lower', lane: 'main', flow: 55 },
  ])
  assert.equal(segmentState(layout[1].tributary.tail!), 'unknown')
  assert.deepEqual(layout[1].main.tail, { from: 50, to: 50 })
  assert.match(renderRow(layout[1]), /rf-join-unknown/)
})

test('rows render water, dry and unknown reaches differently', () => {
  const layout = layoutRows([
    { id: 'a', lane: 'main', flow: 80 },
    { id: 'b', lane: 'main', flow: 0 },
    { id: 'c', lane: 'main', flow: 0 },
    { id: 'd', lane: 'main', flow: null },
  ])
  assert.match(renderRow(layout[0]), /<polygon class="rf-water"/)
  assert.match(renderRow(layout[2]), /class="rf-dry"/)
  assert.match(renderRow(layout[3]), /class="rf-unknown"/)
  // The drawing is decoration; the text carries the information
  assert.match(renderRow(layout[0]), /aria-hidden="true"/)
})

test('the tank fills to the share of capacity and clamps over 100%', () => {
  assert.match(renderTank(50), /height="15"/)
  assert.match(renderTank(140), /height="30"/)
  assert.match(renderTank(null), /rf-tank-unknown/)
})

test('low flows keep their decimals in both languages', () => {
  assert.equal(formatFlow(0.05, 'en'), '0.05')
  assert.equal(formatFlow(60.2, 'en'), '60.2')
  assert.equal(formatFlow(60.2, 'es'), '60,2')
  assert.equal(formatFlow(21400, 'en'), '21,400')
})

test('every station has a name in both languages, and link text with a link', () => {
  for (const station of stations) {
    for (const lang of ['en', 'es'] as const) {
      assert.ok(station.translate[lang].name, `${station.id} ${lang} name`)
      if (station.link) {
        assert.ok(station.translate[lang].linkText, `${station.id} ${lang} link`)
      }
    }
  }
  // A tributary always ends by joining the mainstem
  const tributaries = stations.filter((s) => s.lane === 'tributary')
  assert.ok(tributaries.length > 0)
  stations.forEach((station, i) => {
    if (station.lane !== 'tributary' || station.joins) return
    assert.equal(stations[i + 1]?.lane, 'tributary', `${station.id} joins`)
  })
})

test('summer: releases are compared with the plan for the month', () => {
  const flow = buildRiverFlow(fixture('summer'), schedule)
  const release = row(flow, 'nacimientoRelease')
  assert.equal(release.flow, 318)
  assert.equal(release.release?.planned, 312) // July
  assert.equal(release.release?.monthToDate, 309.6)
  // San Antonio has a plan but no gauge
  const sanAntonio = row(flow, 'sanAntonioRelease')
  assert.equal(sanAntonio.release?.gauged, false)
  assert.equal(sanAntonio.release?.planned, 252)
  assert.equal(sanAntonio.status, 'unknown')
  assert.match(flow.summary.en, /Nacimiento Dam is releasing 318 cfs/)
  assert.match(flow.summary.en, /no flow at Santa Margarita and Paso Robles/)
  assert.match(flow.summary.es, /No hay flujo en Santa Margarita y Paso Robles/)
})

test('dry: the summary names where the river stops', () => {
  const flow = buildRiverFlow(fixture('dry'), schedule)
  assert.equal(row(flow, 'soledad').status, 'dry')
  assert.match(flow.summary.en, /Water is flowing at Bradley and King City\./)
  assert.match(
    flow.summary.en,
    /no flow at Santa Margarita, Paso Robles, Soledad, Chualar, and Spreckels\./,
  )
})

test('flood: a lake over its full level reports as above full', () => {
  const flow = buildRiverFlow(fixture('flood'), schedule)
  const lake = row(flow, 'nacimientoLake')
  assert.ok(lake.reservoir!.percent! > 100)
  assert.ok(lake.reservoir!.feetBelowFull! < 0)
  assert.equal(flow.summary.en.includes('every gauge'), true)
})

test('outage: missing and stale readings show as unknown, never as zero', () => {
  const flow = buildRiverFlow(fixture('outage'), schedule)
  const paso = row(flow, 'paso')
  assert.equal(paso.flow, null)
  assert.equal(paso.status, 'unknown')
  // King City last reported five days ago
  const kingCity = row(flow, 'kingCity')
  assert.equal(kingCity.flow, null)
  assert.equal(kingCity.status, 'unknown')
  assert.ok(kingCity.lastSeen)
  // No storage reading leaves the lake without a percentage
  assert.equal(row(flow, 'nacimientoLake').reservoir?.percent, null)
  assert.equal(row(flow, 'santaMargaritaLake').reservoir?.percent, null)
  // The dam release is not announced when its gauge is down
  assert.doesNotMatch(flow.summary.en, /is releasing/)
  assert.match(flow.summary.en, /no current reading at Paso Robles/)
})

test('a schedule for another year is not shown as this year’s plan', () => {
  const flow = buildRiverFlow(fixture('summer'), { ...schedule, year: 2025 })
  assert.equal(row(flow, 'nacimientoRelease').release?.planned, null)
})

test('a stage is placed in the highest flood category it has reached', () => {
  const bradley = { action: 12, minor: 14, moderate: 20, major: 22 }
  assert.equal(floodCategory(2.5, bradley), 'none')
  assert.equal(floodCategory(12, bradley), 'action')
  assert.equal(floodCategory(13.9, bradley), 'action')
  assert.equal(floodCategory(14, bradley), 'minor')
  assert.equal(floodCategory(20.6, bradley), 'moderate')
  assert.equal(floodCategory(25, bradley), 'major')
  // Soledad has no moderate or major stage, so it tops out at minor
  const soledad = { action: 16, minor: 18, moderate: null, major: null }
  assert.equal(floodCategory(30, soledad), 'minor')
})

test('flood: gauges report their category and the summary leads with it', () => {
  const flow = buildRiverFlow(fixture('flood'), schedule)
  assert.equal(row(flow, 'bradley').flood?.category, 'moderate')
  assert.equal(row(flow, 'paso').flood?.category, 'minor')
  assert.equal(row(flow, 'soledad').flood?.category, 'minor')
  // Bradley is 20.6 ft against a 14 ft flood stage
  assert.ok(Math.abs(row(flow, 'bradley').flood!.feetBelow! + 6.6) < 0.001)
  // Spreckels is not flooding yet, but is forecast to
  const spreckels = row(flow, 'spreckels').flood!
  assert.equal(spreckels.category, 'action')
  assert.equal(spreckels.forecast?.category, 'minor')
  assert.match(
    flow.summary.en,
    /^The river is above flood stage at Paso Robles, Bradley, and Soledad\. The river is near flood stage at Spreckels\./,
  )
  assert.match(flow.summary.es, /^El río está por encima del nivel de inundación/)
})

test('gauges without a NOAA flood stage show no flood status', () => {
  const flow = buildRiverFlow(fixture('flood'), schedule)
  assert.equal(row(flow, 'kingCity').flood, null)
  assert.equal(row(flow, 'chualar').flood, null)
  // Tributaries and lakes never carry one
  assert.equal(row(flow, 'nacimientoRelease').flood, null)
})

test('normal flows are not described as flooding', () => {
  const flow = buildRiverFlow(fixture('summer'), schedule)
  const bradley = row(flow, 'bradley').flood!
  assert.equal(bradley.category, 'none')
  assert.ok(bradley.feetBelow! > 0)
  assert.doesNotMatch(flow.summary.en, /flood/)
})

test('outage: a gauge with no NOAA observation still shows its flood stage', () => {
  const flow = buildRiverFlow(fixture('outage'), schedule)
  const paso = row(flow, 'paso').flood!
  assert.equal(paso.stage, null)
  assert.equal(paso.category, 'none')
  assert.equal(paso.floodStage, 29)
  // Soledad had no NOAA reading at all
  assert.equal(row(flow, 'soledad').flood, null)
})

test('a forecast peak that has already passed is dropped', () => {
  const readings = fixture('flood')
  readings.flood!.spreckels.forecast = {
    stage: 24.5,
    validAt: new Date(
      new Date(readings.generatedAt).getTime() - 60 * 60 * 1000,
    ).toISOString(),
  }
  const flow = buildRiverFlow(readings, schedule)
  assert.equal(row(flow, 'spreckels').flood?.forecast, null)
})

test('CDEC dates without leading zeros become sortable dates', () => {
  assert.equal(cdecDate('2026-12-1 00:00'), '2026-12-01')
  assert.equal(cdecDate('2026-3-9 '), '2026-03-09')
  assert.equal(cdecDate('2026-11-28 00:00'), '2026-11-28')
  assert.equal(cdecDate('---'), null)
  // The 10th sorts after the 9th, which the raw strings do not
  assert.ok(cdecDate('2026-12-10')! > cdecDate('2026-12-9')!)
})
