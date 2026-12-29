import test from 'node:test'
import assert from 'node:assert/strict'
import { addHuntStar,ghostMoves,huntRewards,huntView,huntWeek,paceKey,scoreHunt } from '../shared/legends-hunt.js'
import { canWearHuntCaps,huntCaps,initial,saveOutfit,shopCapPrints } from '../shared/legends-player.js'
import { breakoutRules } from '../shared/legends-rhythm.js'
import { trainingAction } from '../shared/legends-training.js'
import { planningAddDays } from '../shared/weekly-planning.js'
import { gymDay } from '../shared/legends-strength.js'
import { huntTeam } from '../server/legends-hunt.js'
import { breakoutPose,ghostPose } from '../src/legends-arena/breakout.js'
import { practiceLane } from '../src/legends-arena/practice-lane.js'

const monday='2026-12-28'
const now=Date.parse(monday+'T12:00Z')
const event=huntWeek(monday)
const week={swim:{earned:25},strength:{earned:0},dryland:{earned:0}}
const base={week,points:100,revision:0,state:{week:monday,spent:{shared:5},gainz:{fifteen:100}},huntGroup:'junior'}
const request={action:'round-start',mode:'fifteen',tier:0,limit:0,revision:0,
  breakout:{week:monday,stroke:event.stroke,calm:false}}
const rules=breakoutRules(event.stroke,false)
const offset=(rules,...ms)=>rules.targets.map((t,i)=>t+(ms[i]??0))

test('one continuous Stockholm rotation including week 53, Monday midnight and summer time',()=>{
  assert.equal(event.stroke,'butterfly')
  assert.deepEqual(huntWeek(gymDay(Date.parse('2027-01-03T22:59:59Z'))),event)
  assert.equal(huntWeek(gymDay(Date.parse('2027-01-03T23:00:00Z'))).stroke,'backstroke')
  assert.equal(huntWeek(gymDay(Date.parse('2027-06-06T22:00Z'))).week,'2027-06-07')
  const first=Array.from({length:4},(_,i)=>huntWeek(planningAddDays(monday,i*7)))
  assert.deepEqual(first.map(e=>e.cap),huntCaps)
  assert.equal(new Set(first.map(e=>e.stroke)).size,4)
  assert.equal(huntWeek(planningAddDays(monday,28)).stroke,event.stroke)
  assert.equal(huntWeek('2026-12-27').stroke,'freestyle')
})

test('medals persist independently, silver compares the last valid attempt rather than the PB and ghosts stay in their tempo',()=>{
  let state={}
  const play=(calm,...ms)=>{
    const r=breakoutRules(event.stroke,calm)
    const result=scoreHunt(huntView(state,monday),calm,offset(r,...ms))
    state.hunt=result.hunt
    return result
  }
  assert.deepEqual(play(false).earned,['bronze','gold'])
  assert.equal(play(false,143,142,65,57).contributes,false)
  const rematch=play(false,70,42,110,23)
  assert.deepEqual(rematch.earned,['silver'])
  assert.equal(rematch.record,false)
  assert.equal(rematch.hunt.best.normal,400)
  assert.deepEqual(play(false,70,42,110,23).earned,[])
  assert.equal(play(true).previous,null)
  assert.equal(huntView(state,monday).calm,true)
  assert.equal(huntView(state,'2027-01-04').calm,false)
  assert.deepEqual(ghostMoves(state.hunt.last,event.stroke,false),offset(rules,70,42,110,23))
  assert.deepEqual(ghostMoves(state.hunt.last,event.stroke,true),breakoutRules(event.stroke,true).targets)
  assert.equal(ghostMoves(state.hunt.last,'breaststroke',false),null)
  assert.deepEqual(huntView(state,'2027-01-04').medals,[])
  assert.deepEqual(huntView(state,'2027-01-04').last,{})
  state={}
  assert.deepEqual(play(true,0,0,0,34).earned,['bronze'])
  assert.deepEqual(play(true,0,0,0,33).earned,['silver','gold'])
  state={}
  play(false)
  assert.deepEqual(play(false).earned,['silver'],'a matching perfect score is enough at the ceiling')
})

test('the server pins the weekly stroke, clock and free price and awards once despite retries',()=>{
  for(const body of [{...request,limit:5},{...request,breakout:{...request.breakout,stroke:'freestyle'}},
    {...request,breakout:{...request.breakout,week:'2026-12-21'}}]){
    assert.throws(()=>trainingAction(base,body,now,'bad'))
  }
  const started=trainingAction(base,{...request,stars:55,group:'other'},now,'r')
  const ctx={...base,state:started.next,revision:1}
  const finish={action:'round-end',revision:1,roundId:'r',moves:offset(rules,-111,110,-110,23),earned:['gold'],score:400}
  assert.throws(()=>trainingAction(ctx,finish,now+120))
  assert.throws(()=>trainingAction(ctx,{...finish,moves:rules.targets.slice(0,3)},now+5000))
  assert.throws(()=>trainingAction(ctx,{...finish,moves:offset(rules,-271)},now+5000))
  const {next,center,result}=trainingAction(ctx,finish,now+5000)
  assert.equal(center.energy,20)
  assert.equal(result.energy,0)
  assert.equal(result.hits,3)
  assert.deepEqual(result.earned,['bronze'])
  assert.deepEqual(next.huntTeam,[{group:'junior',week:monday,stars:1}])
  assert.deepEqual(next.gainz,base.state.gainz)
  for(const key of ['practice','special','lastBreakouts','records','round'])assert.equal(next[key],undefined)
  assert.equal(next.hunt.rounds,1)
  const retry=trainingAction({...ctx,state:next,revision:2},finish,now+6000)
  assert.deepEqual(retry.result,result)
  assert.equal(retry.next,undefined)
  assert.equal(trainingAction({...ctx,huntGroup:'other'},finish,now+5000).next.huntTeam,undefined)
  const sunday=Date.parse('2027-01-03T22:59:58Z')
  const old=trainingAction(base,request,sunday,'r')
  assert.throws(()=>trainingAction({...ctx,state:old.next},finish,sunday+5000),e=>e.status===409)
})

test('the club aggregate excludes the player, other groups and non-invited members, with no public account or tap data',async()=>{
  const history=stars=>[{week:monday,group:'junior',stars}]
  const read=async q=>{
    assert.match(q,/club_group=eq.junior/)
    for(const filter of ['profiles.active=eq.true','profiles.approval_status=eq.approved','profiles.is_test_profile=eq.false','profiles.terms_accepted_at=not.is.null'])assert.ok(q.includes(filter))
    assert.doesNotMatch(q,/nickname|model|lastBreakouts|training_state->hunt,/)
    return Response.json(['me','peer','uninvited','moved'].map(profile_id=>({profile_id,stars:history(3),
      profiles:{training_group:profile_id==='moved'?'ungdom_svart':'Junior'}})))
  }
  const team=await huntTeam('me','junior',['me','peer','moved'],read)
  assert.deepEqual(team,{group:'junior',others:[history(3)]})
  assert.equal(await huntTeam('me','junior',['peer'],read),null)
  assert.equal(await huntTeam('me',null,null,read),null)
  assert.equal(await huntTeam('me','junior',null,async()=>({ok:true,truncated:true})),false)
  let huntTeamRows
  for(let i=0;i<5;i++)huntTeamRows=addHuntStar(huntTeamRows,monday,'junior')
  const {state,progress}=huntRewards({huntTeam:huntTeamRows},monday,team)
  assert.deepEqual(progress,{total:6,own:3,unlocked:[event.cap]})
  assert.deepEqual(state.huntCaps,[event.cap])
  assert.equal(huntRewards(state,monday,team).state,state)
  assert.deepEqual(huntRewards({},monday,false).progress,{unavailable:true})
  assert.equal(huntRewards({huntTeam:huntTeamRows},monday,{...team,group:'new'}).progress.total,0)
  assert.equal(huntRewards({huntTeam:huntTeamRows},monday,null).state.huntCaps,undefined)
  const missed={huntTeam:huntTeamRows}
  assert.deepEqual(huntRewards(missed,planningAddDays(monday,21),team).state.huntCaps,[event.cap])
  assert.equal(huntRewards(missed,planningAddDays(monday,28),team).state.huntCaps,undefined)
  for(let i=1;i<25;i++)huntTeamRows=addHuntStar(huntTeamRows,planningAddDays(monday,7*i),'junior')
  assert.equal(huntTeamRows.length,4)
})

test('reward caps cannot be forged via saved looks or the shop, and can be worn in 3D',()=>{
  for(const cap of huntCaps){
    const model={...initial,cap,swimClub:'sss'}
    const withSlot={...saveOutfit(model,1),cap:0}
    assert.equal(canWearHuntCaps(model),false)
    assert.equal(canWearHuntCaps(withSlot),false)
    assert.equal(canWearHuntCaps(withSlot,[cap]),true)
    assert.equal(shopCapPrints.includes(cap),false)
    assert.equal(practiceLane(withSlot,'freestyle').winner.model.cap,cap)
  }
})

test('the 3D ghost replays the actual taps through rewinds, in either tempo, and cannot see future kicks',()=>{
  for(const stroke of ['butterfly','breaststroke','freestyle','backstroke'])for(const calm of [false,true]){
    const r=breakoutRules(stroke,calm)
    const moves=offset(r,50,-80,190,20)
    const last={[paceKey(calm)]:moves}
    assert.deepEqual(ghostMoves(last,stroke,calm),moves)
    assert.equal(ghostMoves(last,stroke,!calm),null)
    for(const time of [0,...moves,r.duration,moves[1]-1,0]){
      const actual=ghostPose(r,time,moves,47)
      const expected=breakoutPose(r,time,moves.filter(v=>v<=time),47)
      assert.deepEqual(actual,expected)
      assert.ok(Number.isFinite(actual.distance))
    }
  }
})
test('weekly stars count a selected away teammate once and ignore unrelated or old-group counters',async()=>{
  const player=(id,group)=>({profile_id:id,club_key:'key-'+id,club_group:group,profiles:{training_group:group},
    stars:[{group,week:monday,stars:2}]})
  const a=player('a','junior'),b=player('b','junior'),d=player('d','ungdom_svart'),e=player('e','ungdom_svart')
  d.stars.unshift({group:'junior',week:monday,stars:3})
  const invited=[a,b,d,e].map(p=>p.profile_id)
  const read=async q=>{
    if(q.includes('club_group=eq.junior'))return Response.json([a,b])
    assert.match(q,/club_key=in\.\(key-d\)/)
    return Response.json([d,e])
  }
  const social={team:async key=>key===a.club_key?new Map([a,b,d].map(p=>[p.club_key,p])):null}
  const all=await huntTeam('a','junior',invited,read,social)
  assert.deepEqual(all.others,[b.stars,b.stars])
  assert.equal(huntRewards({huntTeam:a.stars},monday,all).progress.total,6)
  d.profiles.training_group='junior'
  assert.deepEqual((await huntTeam('a','junior',invited,read,social)).others,[b.stars])
})
