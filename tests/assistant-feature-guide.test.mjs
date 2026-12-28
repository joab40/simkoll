import test from 'node:test'
import assert from 'node:assert/strict'
import { COACH_NAV_ITEMS } from '../shared/coach-navigation.js'
import { buildCoachAssistantFeatureSnapshot, coachAttendanceAnswer } from '../server/assistant-feature-guide.js'

test('attendance shortcuts respect personal menus, module scope and assigned reports without sharing groups', () => {
  const scope = {scope:'groups', groupIds:['fixture_secret']}
  const navigationAssignment = { coach:{reports:true,followup:true}, reports:{types:['attendance'], groups:['fixture_secret']} }
  const snapshot = options => buildCoachAssistantFeatureSnapshot({
    webappSettings:{}, modules:{reports:scope, followup:scope}, navigationAssignment, ...options,
  })
  assert.deepEqual(coachAttendanceAnswer(snapshot()).destinations, ['followup','reports'])
  assert.doesNotMatch(JSON.stringify(snapshot()), /fixture_secret/)
  const personal = snapshot({personalSettingsEnabled:true, personalSettings:{coach:{followup:false}}})
  assert.deepEqual(coachAttendanceAnswer(personal).destinations, ['reports'])
  assert.match(coachAttendanceAnswer(personal).text, /Uppföljning.*syns inte/)
  const restricted = snapshot({modules:{reports:{scope:'groups', groupIds:['other']}, followup:{scope:'off'}}})
  assert.deepEqual(coachAttendanceAnswer(restricted).destinations, [])
  assert.match(coachAttendanceAnswer(restricted).text, /aktivera .*Uppföljning.*Inställningar → Moduler/)
  assert.match(coachAttendanceAnswer(restricted).text, /rapporttypen och dina grupper/)
  assert.deepEqual(coachAttendanceAnswer(snapshot({personalAccount:false})).destinations, [])
  assert.deepEqual(coachAttendanceAnswer(null).destinations, [])
  assert.match(coachAttendanceAnswer(null).text, /kunde inte kontrollera/)
})

const findNav = (snapshot, key) => snapshot.navigation.find((item) => item.key === key)
const findFeature = (snapshot, feature) => snapshot.featureSettings.find((item) => item.feature === feature)

test('assistant menu snapshot follows the shared navigation keys and default visibility', () => {
  const snapshot = buildCoachAssistantFeatureSnapshot({ accountRole: 'coach', webappSettings: {} })
  assert.deepEqual(snapshot.navigation.map(({ key }) => key), COACH_NAV_ITEMS.map(({ key }) => key))
  assert.equal(findNav(snapshot, 'planning').inMenu, true)
  assert.equal(findNav(snapshot, 'planning').overviewShortcut, true)
  assert.equal(snapshot.personalSettingsEnabled, false)
})

test('ordinary coaches only see global menu settings, not supplied personal overrides', () => {
  const snapshot = buildCoachAssistantFeatureSnapshot({
    accountRole: 'coach',
    webappSettings: { coach: { planning: false } },
    personalSettingsEnabled: true,
    personalSettings: { coach: { planning: true } },
  })
  assert.equal(findNav(snapshot, 'planning').inMenu, false)
  assert.equal(findNav(snapshot, 'planning').overviewShortcut, false)
})

test('head coaches can see their own effective navigation when personal settings are enabled', () => {
  const snapshot = buildCoachAssistantFeatureSnapshot({
    accountRole: 'head_coach',
    webappSettings: { coach: { planning: false }, overview: { planning: false } },
    personalSettingsEnabled: true,
    personalSettings: { coach: { planning: true }, overview: { planning: true } },
  })
  assert.equal(snapshot.personalSettingsEnabled, true)
  assert.equal(findNav(snapshot, 'planning').inMenu, true)
  assert.equal(findNav(snapshot, 'planning').overviewShortcut, true)
})

test('feature snapshot includes only safe current switches and read-only guidance', () => {
  const snapshot = buildCoachAssistantFeatureSnapshot({
    accountRole: 'superadmin',
    webappSettings: { aiEnabled: false, openChat: { enabled: true, coachOnly: true, backgroundImage: 'private-image-data' }, swimmer: { customPep: false } },
    openChatSettings: { enabled: true, coachOnly: true },
    developmentTalksEnabled: false,
    pushSettings: { enabled: true, developmentTalks: false, publishedWorkouts: false },
  })
  assert.equal(findFeature(snapshot, 'AI-stöd').enabled, false)
  assert.equal(findFeature(snapshot, 'Info från tränarna').enabled, true)
  assert.equal(findFeature(snapshot, 'Info från tränarna').coachOnly, true)
  assert.equal(findFeature(snapshot, 'Utvecklingssamtal i simmarvyn').enabled, false)
  assert.equal(findFeature(snapshot, 'Pushnotiser för klubben').categories.developmentTalks, false)
  assert.equal(findFeature(snapshot, 'Pushnotiser för klubben').categories.publishedWorkouts, false)
  assert.equal(JSON.stringify(snapshot).includes('private-image-data'), false)
  assert.equal(snapshot.menuAndSettingsAreReadOnlyToAssistant, true)
})

test('assistant uses assigned menus and respects personal choices within them', () => {
  const snapshot = buildCoachAssistantFeatureSnapshot({
    accountRole:'coach', webappSettings:{}, navigationAssignment:{coach:{workout:true,swimmers:true},overview:{workout:true}},
    personalSettingsEnabled:true, personalSettings:{coach:{workout:false,planning:true},overview:{swimmers:true}},
  })
  assert.equal(findNav(snapshot,'planning').inMenu,false)
  assert.equal(findNav(snapshot,'swimmers').inMenu,true)
  assert.equal(findNav(snapshot,'swimmers').overviewShortcut,false)
  assert.equal(findNav(snapshot,'workout').inMenu,false)
})
