import assert from 'node:assert/strict'
import test from 'node:test'
import {openStatus, textRows} from '../automotive/src/lib/openingHours.ts'

const garage = [{day: 'Lunedì – Venerdì', open: '08:00', close: '18:30', closed: false}, {day: 'Sabato', open: '08:00', close: '12:30', closed: false}]
const at = iso => new Date(iso)

test('configured weekday and Saturday hours are respected in Europe/Rome', () => {
  assert.equal(openStatus(garage, at('2026-12-07T07:00:00Z')), true) // Mon 08:00 Rome
  assert.equal(openStatus(garage, at('2026-12-07T06:59:00Z')), false) // Mon 07:59 Rome
  assert.equal(openStatus(garage, at('2026-12-07T17:29:00Z')), true) // Mon 18:29 Rome
  assert.equal(openStatus(garage, at('2026-12-07T17:30:00Z')), false) // Mon 18:30 Rome
  assert.equal(openStatus(garage, at('2026-12-05T11:00:00Z')), true) // Sat 12:00 Rome
  assert.equal(openStatus(garage, at('2026-12-05T12:00:00Z')), false) // Sat 13:00 Rome
  assert.equal(openStatus(garage, at('2026-12-06T09:00:00Z')), false) // Sun
})

test('summer time and the configured time zone decide the weekday and hour', () => {
  assert.equal(openStatus(garage, at('2026-07-06T06:00:00Z')), true) // Mon 08:00 CEST
  assert.equal(openStatus(garage, at('2026-07-06T05:59:00Z')), false)
  assert.equal(openStatus(garage, at('2026-12-07T13:00:00Z'), 'America/New_York'), true) // Mon 08:00 EST
  assert.equal(openStatus(garage, at('2026-12-07T12:59:00Z'), 'America/New_York'), false)
  assert.equal(openStatus(garage, at('2026-12-07T07:00:00Z'), 'Not/AZone'), true) // invalid zone falls back to Europe/Rome
})

test('custom schedules replace the old built-in hours', () => {
  const week = [{day: 'Lunedì - Domenica', open: '10:00', close: '14:00'}]
  assert.equal(openStatus(week, at('2026-12-06T10:00:00Z')), true) // Sun 11:00 Rome
  assert.equal(openStatus(week, at('2026-12-07T07:00:00Z')), false) // Mon 08:00 Rome
  const closedMonday = [{day: 'Lunedì', open: '08:00', close: '18:00', closed: true}, {day: 'Tuesday - Friday', open: '09:00', close: '17:00'}]
  assert.equal(openStatus(closedMonday, at('2026-12-07T10:00:00Z')), false)
  assert.equal(openStatus(closedMonday, at('2026-12-08T10:00:00Z')), true)
  assert.equal(openStatus([{day: 'Venerdì – Lunedì', open: '08:00', close: '12:00'}], at('2026-12-06T08:00:00Z')), true) // Sun inside a wrapped range
})

test('unknown schedules return null instead of a guess', () => {
  for (const rows of [undefined, [], [{day: 'Da definire', open: '08:00', close: '12:00'}], [{day: 'Lunedì', open: 'mattina', close: 'sera'}], [{day: 'Lunedì', open: '12:00', close: '08:00'}]]) {
    assert.equal(openStatus(rows, at('2026-12-07T10:00:00Z')), null)
  }
})

test('saved weekday text drives the open and closed light', () => {
  const rows = textRows('Lun–Ven 09:00–18:30\nSab 09:00–12:30 | Dom chiuso')
  assert.equal(openStatus(rows, at('2026-12-03T10:00:00+01:00')), true)
  assert.equal(openStatus(rows, at('2026-12-03T19:00:00+01:00')), false)
  assert.equal(openStatus(rows, at('2026-12-06T11:00:00+01:00')), false)
  assert.equal(openStatus(textRows('Su appuntamento'), at('2026-12-03T10:00:00+01:00')), null)
})
