import test from 'node:test'
import assert from 'node:assert/strict'
import { coachInfoReadKey, latestCoachMessageId, markCoachMessageRead, swimmerInboxSummary } from '../src/coach-info.js'

test('latest coach message ignores swimmer replies', () => {
  const messages = [
    { id: 'coach-old', senderRole: 'coach', createdAt: '2026-10-15T10:00:00Z' },
    { id: 'swimmer-new', senderRole: 'swimmer', createdAt: '2026-10-16T12:00:00Z' },
    { id: 'coach-new', senderRole: 'coach', createdAt: '2026-10-16T11:00:00Z' },
  ]
  assert.equal(latestCoachMessageId(messages), 'coach-new')
})

test('opening the yellow envelope stores the latest message as read', () => {
  const values = new Map()
  const storage = { setItem: (key, value) => values.set(key, value) }
  assert.equal(markCoachMessageRead(storage, 'profile-a', 'message-a'), true)
  assert.equal(values.get(coachInfoReadKey('profile-a')), 'message-a')
})

test('read state remains safe when browser storage is unavailable', () => {
  const storage = { setItem: () => { throw new Error('blocked') } }
  assert.equal(markCoachMessageRead(storage, 'profile-a', 'message-a'), false)
  assert.equal(markCoachMessageRead(null, 'profile-a', 'message-a'), false)
})

test('inbox counts new group, coach and private messages once and hides private content', () => {
  const thread = {kind:'direct',id:'a'}
  const notices = [{id:'message-1', important:true, thread, text:'privat innehåll'}]
  const preview = {latest:{id:'two',content:'Samling'},unread:2}
  const summary = swimmerInboxSummary({preview,notices,groupCount:3})
  assert.equal(summary.count,6)
  assert.equal(summary.badge,6)
  assert.equal(summary.thread,thread)
  assert.doesNotMatch(summary.hint,/privat innehåll/)
  assert.equal(swimmerInboxSummary({preview,notices:[],groupCount:101}).badge,'99+')
  const seen = swimmerInboxSummary({preview,lastRead:'two',notices:[],groupCount:0})
  assert.equal(seen.count,0)
  assert.equal(seen.hint,'')
})

test('an outstanding confirmation stays pinned after opening the channel without inflating the badge', () => {
  const preview = {latest:{id:'a',important:true},pending:['group:a']}
  const state = {preview,lastRead:'a',notices:[],groupCount:0}
  const pending = swimmerInboxSummary(state)
  assert.match(pending.important,/1 att bekräfta/)
  assert.equal(pending.count,0)
  assert.equal(swimmerInboxSummary({...state,confirmed:['group:a']}).important,'')
  assert.match(swimmerInboxSummary({...state,preview:{latest:preview.latest},lastRead:'b'}).important,/Viktigt från tränarna/)
})
