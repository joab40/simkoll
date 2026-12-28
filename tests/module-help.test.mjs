import test from 'node:test'
import assert from 'node:assert/strict'
import { CLUB_MODULES } from '../shared/club-modules.js'
import { COACH_NAV_ITEMS } from '../shared/coach-navigation.js'
import { COACH_HELP, MODULE_HELP } from '../shared/module-help.js'
import { featureFaqFor } from '../shared/feature-faq.js'
import { assistantChatFaq } from '../server/assistant-chat.js'
import { coachHelp, coachMenu, coachRequest } from '../src/coach-briefing.js'

test('coach help finds related views for Swedish compounds, feature names and different tasks', () => {
  const coach = featureFaqFor('coach')
  const cases = [
    ['vart hittar jag närvaro rapport', 'coach-attendance', 'module-followup', 'module-reports'],
    ['Har vi närvarorapporter?', 'coach-attendance', 'module-followup', 'module-reports'],
    ['Var ser jag närvaro mot simmål för en simmare?', 'coach-attendance', 'module-followup'],
    ['Var hittar jag närvaroprocent och frånvaro?', 'module-followup', 'module-reports'],
    ['Hur registrerar jag närvaro?', 'coach-mark-attendance'],
    ['Var finns kval kollen?', 'module-qualifications'],
    ['Vart hittar jag grupp trend?', 'module-trends'],
    ['Kan jag göra ett testutskick av enkäten?', 'pilot-evaluation', 'module-evaluation'],
    ['Får man påminnelser efter både styrka och simpass?', 'module-reminders', 'push', 'strength-checkin'],
  ]
  for (const [question,...ids] of cases) {
    assert.equal(coachRequest(question), null, question)
    const guide = assistantChatFaq('coach', question)
    for (const id of ids) assert.ok(guide.includes(coach.find(item => item.id === id).question), question + ' / ' + id)
  }
  assert.doesNotMatch(assistantChatFaq('swimmer', 'Var hittar jag närvaro rapport?'), /Uppföljning → Närvaro/)
  const options = coachMenu({ attendance: true }).topics.Hjälp
  assert.ok(options.some(([,question]) => question === 'Var hittar jag närvarorapporten?'))
  assert.match(coachHelp('news', false, [{key:'followup'}]).text, /Uppföljning → Närvaro/)
  assert.doesNotMatch(coachHelp('news', false).text, /Uppföljning → Närvaro/)
})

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

test('coach views, settings and account tools have help in the coach FAQ and assistant', () => {
  const entries = featureFaqFor('coach', 'modules')
  const keys = [...COACH_NAV_ITEMS.map(item => item.key), 'competition-entries', 'coach-accounts', 'coach-profile',
    'push-settings', 'logs', 'storage', 'settings', 'modules', 'views', 'club', 'reminders', 'integrations', 'accounts']
  for (const key of keys) {
    const {title,answer} = COACH_HELP[key]
    assert.ok(title && answer.length >= 2 && answer.every(text => text.length > 30), key)
    const entry = entries.find(item => item.id === 'module-' + key)
    assert.deepEqual(entry.answer, answer)
    for (const question of [entry.question, 'Vad gör ' + title + '?']) {
      assert.equal(coachRequest(question), null, question)
      assert.ok(assistantChatFaq('coach', question).includes(answer[0]), question)
    }
  }
})
