import test from 'node:test'
import assert from 'node:assert/strict'
import { dayPainReports } from '../src/day-pain.js'

const date = '2026-12-13'
const profiles = new Map(['a','b','c'].map(id => [id, { id }]))
const before = { activityDate: date, profileId: 'a', type: 'before', createdAt: '2026-12-13T10:00:00Z', pain: { 'front-right-ankle': 4, 'back-left-knee': 3 } }

test('daily pain counts swimmers once, highest score first, keeping a later no', () => {
  const after = { ...before, type: 'after', createdAt: '2026-12-13T12:00:00Z', pain: {} }
  const reports = dayPainReports([before, after, { ...before, profileId: 'b', pain: { 'front-head': 7 } }, { ...before, profileId: 'c', pain: {} }], profiles, date)
  assert.deepEqual(reports.map(entry => entry.profile.id), ['b','a'])
  assert.deepEqual(reports[1].answers, [after, before])
})

test('daily pain excludes other days, other groups, anonymous, missing and invalid answers', () => {
  const rows = [{ profileId: 'x' }, { profileId: null }, { activityDate: '2026-12-12' }, { competition: true }, { pain: undefined }, { pain: { unknown: 9 } }].map(patch => ({ ...before, ...patch }))
  assert.deepEqual(dayPainReports(rows, profiles, date), [])
})
