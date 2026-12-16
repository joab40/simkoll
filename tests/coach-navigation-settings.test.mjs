import test from 'node:test'
import assert from 'node:assert/strict'
import { COACH_MENU_FEATURES, COACH_MENU_SECTIONS, coachVisibility, changeCoachVisibility } from '../shared/coach-navigation.js'

test('each configurable coach feature appears once', () => {
  for (const [key] of COACH_MENU_FEATURES) assert.equal(COACH_MENU_SECTIONS.flatMap(([,keys])=>keys).filter(k=>k===key).length,1,key)
})
test('shortcut enables menu, hiding menu clears shortcut, menu alone stays possible', () => {
  let settings = {coach:{workout:false}, overview:{workout:true}, swimmer:{workout:false}}
  const change = (column, value) => {
    settings = changeCoachVisibility(settings,'workout',column,value)
    return coachVisibility(settings,'workout')
  }
  assert.equal(coachVisibility(settings,'workout').shortcut,false)
  assert.deepEqual(change('shortcut',true),{menu:true,shortcut:true})
  assert.deepEqual(change('shortcut',false),{menu:true,shortcut:false})
  change('shortcut',true)
  assert.deepEqual(change('menu',false),{menu:false,shortcut:false})
  assert.deepEqual(change('menu',true),{menu:true,shortcut:false})
  assert.equal(settings.swimmer.workout,false)
  assert.equal(coachVisibility({},'community').shortcut,false)
})

import { coachShortcutOrder, moveCoachShortcut } from '../shared/coach-navigation.js'
test('shortcut order works in both directions and keeps hidden choices intact', () => {
  const settings = { overview: { groups:false }, overviewOrder:['today','groups','workout','workout','community','unknown'] }
  const moved = moveCoachShortcut(settings,'workout','today')
  assert.deepEqual(moved.overviewOrder.slice(0,3),['workout','today','groups'])
  assert.deepEqual(moveCoachShortcut(moved,'workout','groups').overviewOrder,coachShortcutOrder(settings.overviewOrder))
  assert.equal(moved.overview.groups,false)
  assert.ok(!moved.overviewOrder.includes('community'))
  assert.deepEqual(coachShortcutOrder({}),coachShortcutOrder([]))
})

import { assignedNavigation, accountNavigation, personalNavigation } from '../shared/coach-navigation.js'

test('coach menus start with only assigned options and custom choices cannot add a menu or shortcut', () => {
  const grant = { coach: { swimmers: true, workout: true, community: true }, overview: { workout: true, groups: true, community: true } }
  const coach = { role: 'coach', navigation_assignment: grant }
  const defaults = { coach: { workout: false, groups: true }, aiEnabled: false }
  const nav = accountNavigation(coach, defaults)
  assert.deepEqual(coachVisibility(nav,'workout'), { menu:true, shortcut:true })
  assert.equal(nav.aiEnabled, false)
  assert.equal(nav.overview.community, false)
  assert.equal(nav.overview.groups, false)
  const personal = { coach: { workout:false, groups:true }, overview:{ swimmers:true, workout:true } }
  const customized = { ...coach, personal_settings_enabled:true, personal_settings:personal }
  assert.deepEqual(coachVisibility(accountNavigation(customized),'workout'), {menu:false, shortcut:false})
  assert.deepEqual(coachVisibility(accountNavigation(customized),'swimmers'), {menu:true, shortcut:false})
  assert.equal(accountNavigation(customized).coach.groups, false)
  assert.equal(accountNavigation({ ...customized, navigation_assignment:{} }).coach.swimmers, false)
  assert.equal(assignedNavigation({coach:{workout:'true'}}).coach.workout,false)
  assert.equal(accountNavigation({role:'superadmin', personal_settings_enabled:true, personal_settings:personal}, defaults).coach.groups,true)
})

test('personal order and hidden options persist without blocking future grants', () => {
  const grant = { coach:{workout:true, swimmers:true}, overview:{workout:true,swimmers:true} }
  const hidden = changeCoachVisibility(assignedNavigation(grant), 'workout', 'menu', false)
  const saved = personalNavigation(grant, moveCoachShortcut(hidden, 'swimmers','today'))
  assert.deepEqual(saved.coach,{workout:false})
  assert.deepEqual(saved.overviewOrder.slice(0,2),['swimmers','today'])
  grant.coach.groups = grant.overview.groups = true
  const effective = accountNavigation({role:'coach',navigation_assignment:grant,personal_settings_enabled:true,personal_settings:saved})
  assert.equal(effective.overview.groups, true)
  assert.equal(effective.coach.workout, false)
  assert.equal(effective.overviewOrder[0], 'swimmers')
})
