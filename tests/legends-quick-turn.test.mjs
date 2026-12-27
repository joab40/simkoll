import test from 'node:test'
import assert from 'node:assert/strict'
import { strokes } from '../shared/legends-special.js'
import { turnRules,turnRecord,exitMs,exitTarget } from '../shared/legends-turn.js'
import { trainingAction,roundRules,scoreMoves } from '../shared/legends-training.js'
import { quickTurn,turnFeedback,turnPoses } from '../src/legends-quick-turn.js'
import { techniqueSwimmer,studio } from '../src/legends-arena/race.js'
import { skeleton } from '../src/legends-arena/skeleton.js'

const rulesFor=(stroke,calm=false)=>turnRules(roundRules('turn',0),stroke,calm)
const ideal=rules=>rules.steps.map(({period,target})=>Math.round(period*target))

function simulate(rules){
  const events={saved:[]}
  const game=quickTurn({rules,change:(stage,result)=>Object.assign(events,{stage,result}),
    draw:pose=>{events.pose=pose},finish:moves=>events.saved.push([...moves])})
  game.begin(0)
  return {...game,events}
}

test('three taps reach a turn result in under five seconds, with a read-only replay',()=>{
  for(const stroke of strokes)for(const calm of [false,true]){
    const rules=rulesFor(stroke,calm)
    assert.equal(rules.flip,['freestyle','backstroke'].includes(stroke))
    const {events,frame,press,replay}=simulate(rules)
    let time=0
    const moves=ideal(rules)
    for(const [i,ms] of moves.entries()){
      assert.equal(events.stage,['approach','push','angle'][i])
      press(time) // ignore a duplicate click on the previous frame
      frame(time+=ms)
      assert.ok(Math.abs(events.pose-turnPoses(rules.flip)[i+1])<.003)
      press(time+=15)
    }
    assert.equal(events.stage,'exit')
    assert.equal(frame(time+=exitMs),false)
    if(!calm)assert.ok(time<5000)
    assert.equal(events.stage,'done')
    assert.equal(events.result.angle,exitTarget)
    assert.equal(scoreMoves(rules,moves).score,300)
    const freeze=events.pose
    replay(time)
    frame(time+1400)
    assert.equal(events.stage,'replay')
    frame(time+3300)
    assert.equal(events.pose,freeze)
    assert.deepEqual(events.saved,[moves])
  }
})

test('interrupted or missed turns cannot earn a score, either before or after a tap',()=>{
  const rules=rulesFor('freestyle')
  const game=simulate(rules)
  game.frame(1100)
  game.press(1110)
  game.pause(1220)
  game.frame(7000)
  assert.equal(game.events.stage,'pause')
  assert.deepEqual(game.events.saved,[])
  const miss=simulate(rules)
  miss.frame(2100)
  miss.press(2200)
  assert.equal(miss.events.stage,'miss')
  assert.deepEqual(miss.events.saved,[])
})

test('feedback identifies the largest error and missed timing costs glide distance',()=>{
  const rules=rulesFor('breaststroke')
  const feedback=(i,fraction)=>{
    const moves=ideal(rules)
    moves[i]=Math.round(rules.steps[i].period*fraction)
    return turnFeedback(rules,moves)
  }
  assert.match(feedback(0,.35).tip,/båda händerna/)
  assert.match(feedback(1,.32).tip,/fötterna/)
  assert.ok(feedback(1,.32).power<feedback(1,.62).power)
  assert.match(feedback(2,.2).tip,/flackt/)
  assert.match(feedback(2,.85).tip,/djupt/)
})

test('the 3D exit follows the chosen angle for every stroke and leaves wall contact intact',()=>{
  for(const {avatar} of studio.swimmers)for(const stroke of strokes){
    const base=techniqueSwimmer(avatar,stroke)
    const [,touch,plant,,end]=turnPoses(rulesFor(stroke).flip)
    for(const angle of [-5,6,20]){
      const p={...base,turnDrill:{angle,power:1}}
      for(const dt of [touch,plant]){
        const before=skeleton(base,p.split+dt)
        const after=skeleton(p,p.split+dt)
        assert.deepEqual(after.center,before.center)
        assert.deepEqual(after.trunk,before.trunk)
      }
      const {m,wave}=skeleton(p,p.split+end)
      assert.ok(Math.abs(m.pitch*180/Math.PI+angle)<.01)
      assert.equal(wave,null)
      assert.ok(m.y<0)
      const slow=skeleton({...p,turnDrill:{angle,power:.65}},p.split+end)
      assert.ok(m.distance>slow.m.distance)
    }
  }
})

const week={swim:{earned:35},dryland:{earned:0},strength:{earned:0}}
const initial={state:{records:{'turn-0':555}},week,revision:0,points:0}
const start={action:'round-start',mode:'turn',tier:0,turn:{stroke:'backstroke',calm:false},revision:0,limit:5}
const finish={action:'round-end',roundId:'abc',revision:1,moves:ideal(rulesFor('backstroke'))}
const open=body=>({...initial,state:trainingAction(initial,body,0,'abc').next,revision:1})

test('the server scores one 3D turn once, separately from the six-wall game and other tempos',()=>{
  for(const limit of [0,5]){
    const round=open({...start,limit})
    const {next,center,result}=trainingAction(round,finish,4000)
    assert.equal(center.gainz.turn,limit)
    assert.equal(center.energy,35-limit)
    assert.equal(result.score,300)
    assert.equal(center.records['turn-0'],555)
    assert.equal(center.records[turnRecord('backstroke',0,false)],300)
    assert.equal(center.records[turnRecord('backstroke',0,true)],undefined)
    assert.equal(center.records[turnRecord('freestyle',0,false)],undefined)
    const retry=trainingAction({...round,state:next,revision:2},finish,5000)
    assert.equal(retry.next,undefined)
    assert.deepEqual(retry.result,result)
  }
})

test('the server rejects invalid turns and does not accept a quick score for a classic round',()=>{
  for(const bad of [{mode:'jump'},{limit:25},{turn:null},{turn:{stroke:'medley',calm:true}},{turn:{stroke:'freestyle',calm:0}}]){
    assert.throws(()=>open({...start,...bad}))
  }
  const round=open(start)
  for(const moves of [[0,0,0],[150,500,null],[250,350,2400],[],[700,750,500.3]]){
    assert.throws(()=>trainingAction(round,{...finish,moves},4000))
  }
  assert.throws(()=>trainingAction(round,finish,2200))
  assert.throws(()=>trainingAction(open({...start,turn:undefined}),finish,20000))
})
