import test from 'node:test'
import assert from 'node:assert/strict'
import { CLUB_MODULES } from '../shared/club-modules.js'
import { MODULE_HELP } from '../shared/module-help.js'
import { featureFaqFor } from '../shared/feature-faq.js'
import { assistantChatFaq } from '../server/assistant-chat.js'
import { coachRequest } from '../src/coach-briefing.js'

test('Each club module has the same help in the coach FAQ and assistant', () => {
  assert.deepEqual(Object.keys(MODULE_HELP).sort(), Object.keys(CLUB_MODULES).sort())
  const entries = featureFaqFor('coach', 'modules')
  for (const [key, name] of Object.entries(CLUB_MODULES)) {
    const entry = entries.find(item => item.id === 'module-' + key)
    assert.deepEqual(entry.answer, MODULE_HELP[key])
    assert.ok(entry.answer.length >= 2 && entry.answer.every(text => text.length > 30))
    for (const question of [entry.question, 'Vad gör modulen ' + name + '?', 'Vad gör ' + name + '?']) {
      assert.equal(coachRequest(question), null, question)
      const guide = assistantChatFaq('coach', question)
      for (const text of entry.answer) assert.ok(guide.includes(text), question)
    }
  }
  assert.deepEqual(featureFaqFor('swimmer', 'modules'), [])
})
