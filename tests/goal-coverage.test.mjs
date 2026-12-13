import test from 'node:test'
import assert from 'node:assert/strict'
import { goalCoverage } from '../src/goal-coverage.js'

test('only eligible swimmers in the selection need an active development goal', () => {
  const profiles = ['Åsa', 'Ebbe', 'Ada', 'Bosse'].map(id => ({ id, displayName: id }))
  profiles.push({ id: 'test', isTestProfile: true }, { id: 'inactive', active: false }, { id: 'pending', approvalStatus: 'pending' })
  const goals = [
    { profileId: 'Ada', archivedAt: '2026-01-01' }, { profileId: 'Åsa', status: 'complete' },
    { profileId: 'Ebbe', status: 'complete' }, { profileId: 'Ebbe', status: 'active' }, { profileId: 'other' },
  ]
  const result = goalCoverage(profiles, goals)
  assert.equal(result.total, 4)
  assert.deepEqual(result.missing.map(p => p.id), ['Ada', 'Bosse', 'Åsa'])
  assert.deepEqual(goalCoverage(profiles.slice(1, 2), goals), { missing: [], total: 1 })
})
