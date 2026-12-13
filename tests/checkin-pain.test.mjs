import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validPain, painLabels, painSummary } from '../shared/checkin-pain.js'
import { fromDatabase, toDatabase } from '../api/responses.js'

const areas = { 'front-left-groin': 1, 'back-right-knee': 10, 'front-right-ankle': 4, 'back-left-shoulder': 7 }

test('pain allows multiple rated areas and distinguishes skipped from no', () => {
  assert.ok(validPain(areas))
  assert.match(painSummary(areas), /Vänster ljumske · fram 1\/10.*Höger knä · bak 10\/10/)
  assert.equal(painSummary({}), 'Ingen smärta')
  assert.equal(painSummary(undefined), '')
  for (const bad of [null, [], 'x', { invalid: 3 }, { constructor: 2 }, ...[0,11,1.5,null,'3'].map(score => ({ 'front-head': score }))]) {
    assert.equal(validPain(bad), false)
  }
})

test('both training phases round trip only with a profile and detailed access', () => {
  for (const type of ['before','after']) {
    const row = toDatabase({ type, pain: areas }, 'id', '2026-12-13')
    assert.deepEqual(fromDatabase(row, true).pain, areas)
    assert.equal(Object.hasOwn(fromDatabase(row, false), 'pain'), false)
    assert.equal(Object.hasOwn(toDatabase({ type, pain: areas }, null), 'pain'), false)
    assert.equal(Object.hasOwn(toDatabase({ type }, 'id'), 'pain'), false)
  }
})

test('all mapped areas match the database constraint', () => {
  const sql = readFileSync(new URL('../supabase/migrations/165_checkin_pain.sql', import.meta.url), 'utf8')
  const pattern = new RegExp(sql.match(/item.key !~ '([^']+)'/)[1])
  for (const key of Object.keys(painLabels)) assert.match(key, pattern)
})

import { checkinAnswerPatch } from '../shared/checkin-history.js'
test('history accepts corrections and removal but rejects unscored selections', () => {
  assert.deepEqual(checkinAnswerPatch({ pain: areas }), { pain: areas })
  assert.deepEqual(checkinAnswerPatch({ pain: null }), { pain: null })
  assert.equal(checkinAnswerPatch({ pain: { 'front-right-knee': null } }), null)
})
