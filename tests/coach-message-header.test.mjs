import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { coachMessageBadge } from '../src/coach-message-badge.js'
import { COACH_MENU_FEATURES, COACH_OVERVIEW_FEATURES, COACH_MENU_SECTIONS } from '../shared/coach-navigation.js'
import { buildCoachAssistantFeatureSnapshot } from '../server/assistant-feature-guide.js'

test('message badge exposes the full new count but keeps large visual badges compact', () => {
  assert.deepEqual(coachMessageBadge(0), { count: 0, text: '0', label: 'Meddelanden, inga nya meddelanden' })
  assert.equal(coachMessageBadge(1).label, 'Meddelanden, 1 nytt meddelande')
  assert.equal(coachMessageBadge(3).label, 'Meddelanden, 3 nya meddelanden')
  assert.equal(coachMessageBadge(99).text, '99')
  assert.equal(coachMessageBadge(540).text, '99+')
  assert.match(coachMessageBadge(540).label, /540 nya meddelanden/)
  for (const invalid of [NaN, Infinity, -1, null, undefined, '12']) assert.equal(coachMessageBadge(invalid).count, 0)
})

test('messages move from overview shortcuts to the header, retaining menu visibility controls', () => {
  assert.ok(COACH_MENU_FEATURES.some(([key]) => key === 'community'))
  assert.ok(COACH_MENU_SECTIONS.some(([, keys]) => keys.includes('community')))
  assert.ok(!COACH_OVERVIEW_FEATURES.some(([key]) => key === 'community'))
  const item = (settings) => buildCoachAssistantFeatureSnapshot({ webappSettings: settings }).navigation.find(({ key }) => key === 'community')
  assert.equal(item({}).headerShortcut, true)
  assert.equal(item({}).overviewShortcut, false)
  assert.equal(item({ coach: { community: false } }).headerShortcut, false)
  assert.equal(item({ overview: { community: false } }).headerShortcut, true, 'old overview preferences do not hide the new header shortcut')
})

test('actual coach view wires existing count, visibility and navigation to the shared header', async () => {
  const messages = await readFile(new URL('../src/coach-messages.jsx', import.meta.url), 'utf8')
  assert.ok(messages.includes("expandRequest={messageTarget?.channel === 'info' ? messageTarget : null}"), 'only the header info shortcut asks to expand')
  assert.ok(messages.includes('tab === messageTarget?.channel'), 'wait for channel activation before acknowledging the click')
  const source = await readFile(new URL('../src/coach-view.jsx', import.meta.url), 'utf8')
  const header = source.match(/<CoachHeader[\s\S]*?\n\s*<details/)?.[0] || ''
  assert.match(header, /messagesVisible=\{coachVisible\('community'\)\}/)
  assert.match(header, /messageCount=\{coachMessageCount\}/)
  assert.match(header, /messageGroups=\{coachMessageGroups\}/)
  assert.match(header, /messagesActive=\{view === 'community'\}/)
  assert.match(header, /onMessages=\{openMessagesFromHeader\}/)
  assert.match(source, /onMessageTargetChange\(\{ channel, id \}\)\s+openViewFromMenu\('community'\)/)
  assert.ok(source.includes("item && item.key !== 'community'"), 'old saved orders cannot restore the duplicate tab')
  assert.ok(source.includes("if (!coachMessageSeenKey || view === 'community') return"), 'wait for the read key before polling')
  assert.ok(source.includes("if (!coachMessageSeenKey || view !== 'community') return"), 'never mark a temporary key as read')
  assert.ok(source.includes('coachProfile?.id ? `simkoll-coach-messages-seen-${coachProfile.id}` : null'), 'personal coach read checkpoints use the stable account ID')
})
