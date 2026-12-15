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
