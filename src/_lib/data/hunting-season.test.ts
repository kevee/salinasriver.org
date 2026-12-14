import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isHuntingSeason } from './hunting-season'

test('the hunting alert shows from October through January', () => {
  assert.equal(isHuntingSeason(new Date('2026-10-01T12:00:00-07:00')), true)
  assert.equal(isHuntingSeason(new Date('2026-12-13T12:00:00-08:00')), true)
  assert.equal(isHuntingSeason(new Date('2027-01-31T12:00:00-08:00')), true)
})

test('the hunting alert is hidden the rest of the year', () => {
  assert.equal(isHuntingSeason(new Date('2027-02-01T12:00:00-08:00')), false)
  assert.equal(isHuntingSeason(new Date('2026-07-04T12:00:00-07:00')), false)
  assert.equal(isHuntingSeason(new Date('2026-09-30T12:00:00-07:00')), false)
})

test('the season is read in Pacific time, not UTC', () => {
  // 11pm on January 31 in California is already February 1 in UTC
  assert.equal(isHuntingSeason(new Date('2027-02-01T07:00:00Z')), true)
  // 11pm on September 30 in California is already October 1 in UTC
  assert.equal(isHuntingSeason(new Date('2026-10-01T06:00:00Z')), false)
})
