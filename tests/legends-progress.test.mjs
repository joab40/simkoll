import assert from 'node:assert/strict'
import test from 'node:test'
import { developmentHistory, trainingWeeks } from '../server/legends-training.js'
import { careerHistory, recordGainz } from '../shared/legends-history.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { exercises } from '../shared/legends-training.js'
import { drills } from '../shared/legends-academy.js'
import { presets, validPlayerModel, initial } from '../shared/legends-player.js'
import { xpForLevel } from '../shared/legends-levels.js'
import { careerProgress, ranks } from '../src/legends-graphics/development.js'
import { gameDimensions } from '../src/legends-graphics/proportions.js'

const since='2026-03-23'
const date=days=>planningAddDays(since,days)
const input={
  since,today:date(6),trainingGroup:'junior',state:{},sessions:[],rests:[],
  swim:[{start_date:since,target_sessions_per_week:4}],
  cross:[{start_date:since,strength_sessions_per_week:2,dryland_sessions_per_week:2}],
}
const swim=(day,slot='morning_swim')=>({session_date:date(day),session_slot:slot,activity_type:'swim'})
const personal='extra_18888888-0000-4000-8000-111111111111'
const workout=(id,day,focus,group='junior')=>({id,workout_date:date(day),focus,target_groups:[group]})

test('Only completed sessions count. Resolve same-day swims, personal sessions and plans with the diary rules',()=>{
  const workouts=[workout('a',1,'sprint'),workout('b',1,'f2_frisim'),workout('c',4,'sprint')]
  const plans=[{id:'p',plan_date:date(3),activity_type:'swim',focus:'Teknik'}]
  const sessions=[
    {...swim(1),workout_reference:'workout:b'},
    {...swim(1,'afternoon_swim'),workout_reference:'workout:a'},
    {...swim(2,personal),personal_details:{focus:'Fart',title:'Private title'}},
    swim(3),{activity_type:'strength',session_date:date(4)},{activity_type:'dryland',session_date:date(5)},
  ]
  const responses=[{activity_date:date(4),day_type:'after',comment:'Private comment'}]
  const result=developmentHistory({...input,workouts,plans,sessions,responses})
  assert.deepEqual(result.now.real,{sprint:16.5,distance:8.25,technique:8.25,gym:17,land:17})
  assert.equal(careerProgress(result.now).xp,27)
  assert.equal(careerProgress(result.week).xp,0)
  assert.equal(result.month,null)
  assert.doesNotMatch(JSON.stringify(result),/Private|workout|session|junior/)
  assert.equal(careerProgress(developmentHistory({...input,workouts,plans,responses}).now).xp,0)
})

test('One of four swims gives 25 energy. Unknown and out-of-group focuses provide all-round development',()=>{
  for(const workouts of [[],[workout('a',0,'sprint','other')],[workout('a',0,'sprint'),workout('b',0,'distans')]]){
    const result=developmentHistory({...input,cross:[],workouts,sessions:[swim(0)]})
    assert.equal(result.areas.swim.earned,25)
    for(const id of ['sprint','distance','technique'])assert.equal(result.now.real[id],25/3)
    assert.equal(careerProgress(result.now).xp,10)
  }
})

test('Progress shares weekly caps and rest rules with the training center, ignoring future and pre-career sessions',()=>{
  const sessions=[-1,0,1,2,3,4,7,9,15].map(day=>swim(day))
  const batch={...input,cross:[],sessions,today:date(14),rests:[{week_start:date(7)}],
    swim:[{start_date:date(7),target_sessions_per_week:3},{...input.swim[0],end_date:date(6),active:false}],
    state:{week:date(7),spent:{swim:25},reserve:{swim:90},gainz:{jump:50}}}
  const before=structuredClone(batch)
  const result=developmentHistory(batch)
  assert.deepEqual(result.areas,trainingWeeks(batch).week)
  assert.equal(careerProgress(result.now).training,100)
  assert.equal(careerProgress(result.now).xp,70)
  assert.equal(developmentHistory({...batch,today:date(9)}).areas.swim.rest,true)
  assert.equal(careerProgress(developmentHistory({...input,sessions,swim:[]}).now).xp,0)
  assert.deepEqual(batch,before)
})

test('Dated Gainz compare week openings across DST, keep only the latest 13 active weeks and preserve older totals',()=>{
  let state={gainz:{rope:40}}
  const training={}
  for(let i=0;i<20;i++){
    const week=date(7*i)
    training[week]={gym:50}
    state={...state,week}
    const history=recordGainz(state,'rope',10)
    state={...state,history,gainz:{rope:state.gainz.rope+10}}
  }
  assert.equal(Object.keys(state.history.recent).length,13)
  assert.equal(state.history.legacy,true)
  const result=careerHistory({state,since,week:state.week,training})
  assert.deepEqual(['now','week','month','quarter'].map(key=>result[key].played.rope),[240,230,190,110])
  assert.deepEqual(['now','week','month','quarter'].map(key=>result[key].real.gym),[1000,950,750,350])
  assert.equal(recordGainz(state,'jump',0),state.history)
})

test('Old Gainz stay in the career without guessing dates. Short histories do not unlock early comparisons',()=>{
  const week=date(98)
  const legacy={week,gainz:{squat:200}}
  const read=state=>careerHistory({state,since,week,training:{}})
  assert.equal(careerProgress(read(legacy).now).xp,120)
  assert.equal(read(legacy).week,null)
  const history=recordGainz(legacy,'jump',25)
  const next=read({...legacy,history,gainz:{squat:200,jump:25}})
  assert.equal(careerProgress(next.week).xp,120)
  assert.equal(careerProgress(next.now).xp,135)
  assert.equal(next.month,null)
  assert.equal(next.quarter,null)
  assert.equal(careerHistory({state:{},week:date(28),since,training:{}}).quarter,null)
})

test('gear improves skills without level XP, even across a week boundary with existing Gainz',()=>{
  let state={week:since,gainz:{turn:100}}
  const play=week=>{
    state.week=week
    state.history=recordGainz(state,'turn',120,20)
    state.gearBonus=(state.gearBonus||0)+20
    state.gainz.turn+=120
  }
  play(since)
  play(date(7))
  const history=careerHistory({state,since,week:state.week,training:{}})
  assert.equal(careerProgress(history.week).xp,120)
  assert.equal(careerProgress(history.now).xp,180)
  assert.equal(careerProgress(history.now).gainz,340)
  const technique=stats=>stats.scores.find(s=>s.id==='technique').progress
  assert.ok(technique(careerProgress(history.now))>technique(careerProgress({played:{turn:300}})))
})

test('Training and game award 40 and 60 XP per hundred. Each exercise specializes the same avatar',()=>{
  const score=(r,id)=>r.scores.find(s=>s.id===id).value
  const byMode=mode=>careerProgress({played:{[mode]:1000}})
  const real={sprint:100}
  assert.equal(careerProgress({real}).xp,40)
  assert.equal(careerProgress({real,played:{turn:100}}).xp,100)
  assert.equal(careerProgress({played:{fake:9000,rope:-30,jump:Infinity}}).xp,0)
  for(const id of Object.keys({...exercises,...drills})){
    const state=byMode(id)
    assert.equal(state.xp,600,id)
    assert.ok(state.scores.some(s=>s.value>0),id)
    assert.notDeepEqual(state.build,careerProgress().build)
  }
  assert.ok(score(byMode('squat'),'start')>score(byMode('bench'),'start'))
  assert.ok(score(byMode('jump'),'power')>score(byMode('core'),'power'))
  assert.ok(score(byMode('glide'),'line')>score(byMode('turn'),'line'))
  assert.ok(score(byMode('rope'),'endurance')>score(byMode('core'),'endurance'))
  for(const [level,title] of ranks){
    const next=careerProgress({real:{distance:xpForLevel(level)/.4}})
    assert.equal(next.level,level)
    assert.equal(next.rank,title)
  }
})

test('All five figures grow from the same career without persisting game state on the editable model',()=>{
  const start=careerProgress(),end=careerProgress({real:{gym:7000},played:{jump:8000}})
  for(const preset of presets){
    const model={...initial,...preset}
    const shape=state=>gameDimensions({...model,careerGrowth:state.growth})
    assert.ok(shape(end).height>shape(start).height)
    assert.ok(shape(end).width>shape(start).width)
    assert.ok(shape(end).height<=gameDimensions(model).height)
    assert.ok(validPlayerModel(model))
    assert.ok(!validPlayerModel({...model,careerGrowth:end.growth}))
  }
})
