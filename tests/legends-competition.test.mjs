import test from 'node:test'
import assert from 'node:assert/strict'
import { competitionAward, confirmRace, feeFor, raceGains, raceLines, raceWeek, settleRace, socialAward, socialTerms, standardCompetition, standardFees } from '../shared/legends-competition.js'
import { initial } from '../shared/legends-player.js'
import { beginTrial,finishTrial } from '../shared/legends-trials.js'
import { calendarPhase,defaultTour,planTour,startTerms,tourError } from '../shared/legends-tour-season.js'
import { tourMeets } from '../shared/legends-tour.js'
import { careerHistory } from '../shared/legends-history.js'
import { totalStroke,strokes } from '../shared/legends-special.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { choosePartner } from '../src/legends-relay.js'

const placed={distance:50,stroke:'breaststroke',place:1,total:3000}
const terms={...standardCompetition,fee:standardFees.sprint,prizes:[20,10,5],remaining:300,bonusLeft:250}
const prev={total:3100}
const monday='2026-12-21'

test('Isvaket is open on Christmas Day, after advance registration, through the following Sunday',()=>{
  const meet=tourMeets[0]
  assert.equal(meet.name,'Isvaket')
  const phase=calendarPhase(meet,'2026-12-25')
  assert.deepEqual([phase.first,phase.closes,phase.canRace],[monday,'2027-01-03',true])
  assert.equal(calendarPhase(meet,'2026-12-20').canRace,false)
  assert.equal(calendarPhase(meet,'2027-01-04').canRace,false)
  const config=structuredClone(defaultTour)
  config.competition.wholeWeek=false
  assert.equal(calendarPhase(meet,'2026-12-25',config).canRace,false)
  const multi={...meet,end:'2026-12-29'}
  assert.equal(calendarPhase(multi,'2027-01-10').canRace,true)
  assert.equal(calendarPhase(multi,'2027-01-11').canRace,false)
})

test('old seasons keep their settings and new publication rejects forged prices, keys and caps',()=>{
  const old=structuredClone(defaultTour)
  delete old.competition
  for(const s of Object.values(old.seasons)){delete s.fees;s.gainz=15}
  assert.equal(tourError(old),'')
  assert.deepEqual(feeFor(old.seasons['2026-2'],50),{energy:0,gainz:15,xp:9})
  for(const change of [r=>r.starts=-1,r=>r.podium[2]=30,r=>r.bonusLimit=1e7,r=>r.wholeWeek=1,
    r=>r.bonuses.pb.coins=-5,r=>r.bonuses.world.xp=1.5,r=>r.bonuses.club.extra=1,
    r=>r.social.duel.xp=101,r=>r.social.relay.gainz=0,r=>r.social.relay.energy=1,r=>delete r.social.duel]){
    const config=structuredClone(defaultTour)
    change(config.competition)
    assert.ok(tourError(config))
  }
  for(const n of [-1,2.1,51,'8',null]){
    const config=structuredClone(defaultTour)
    config.seasons['2027-1'].fees.long.energy=n
    assert.ok(tourError(config))
  }
})

test('old entry costs are ignored and custom relay and duel rewards share the configured allowance',()=>{
  const config=structuredClone(defaultTour)
  delete config.competition.social
  const season=config.seasons['2027-1']
  season.fees.sprint.energy=5
  assert.equal(tourError(config),'')
  assert.deepEqual(feeFor(season,50),{energy:0,gainz:10,xp:6})
  assert.equal(socialTerms('duel',monday,config).xp,6)
  config.competition.starts=2
  config.competition.social={duel:{gainz:3,xp:13},relay:{gainz:8,xp:7}}
  assert.equal(tourError(config),'')
  let state={gainz:{}}
  const race=(kind,day,played=true)=>{
    const award=socialAward(socialTerms(kind,day,config),placed,{},state.socialStarts,played)
    state=settleRace(state,{gainz:state.gainz,energy:0},award,25)
    return award
  }
  assert.equal(race('duel',monday,false).free,'miss')
  assert.equal(race('duel',monday).xp,13)
  assert.equal(race('relay','2026-12-27').gainz,8)
  assert.equal(race('duel','2026-12-27').free,'limit')
  assert.deepEqual(state.raceCredit.weeks[monday],[20,11])
  assert.equal(race('relay','2026-12-28').xp,7)
  config.competition.starts=0
  assert.equal(race('duel','2027-01-04').free,'limit')
  assert.equal(state.raceCredit.xp,27)
})

test('a relay can claim the sixth reward while a tour start is in progress without losing the seventh result',()=>{
  const meet=tourMeets[0]
  const input={meetId:meet.id,stroke:'breaststroke',distance:50,pool:meet.pool}
  const ledger={[tourMeets[1].id]:[{...placed,played:monday,energy:5,gainz:10},{...placed,played:monday,free:'miss',gainz:0}]}
  const book=planTour({ledger},{...input,events:['50-breaststroke']},monday,defaultTour)
  const state={socialStarts:{[monday]:4}}
  const active=beginTrial(input,initial,careerProgress(),{...book,...state,tour:{today:monday,config:defaultTour}},'id',0)
  assert.equal(active.tour.terms.limited,false)
  const leg=socialAward(socialTerms('relay',monday,defaultTour),placed,ledger,state.socialStarts)
  const next=settleRace(state,{gainz:{},energy:0},leg,25)
  assert.equal(next.raceCredit.xp,6)
  const finished=finishTrial({...book,active},{id:'id',simulate:true},0,monday,next.socialStarts)
  const {award,total}=finished.last.result
  assert.equal(award.free,'limit')
  assert.equal(settleRace(next,{},award,25),next)
  assert.equal(finished.tourBook[active.key].best.total,total)
  assert.equal(finished.ledger[meet.id][0].total,total)
  assert.equal(raceWeek(finished.ledger,monday,defaultTour,next.socialStarts).count,6)
  assert.equal(raceWeek(finished.ledger,'2026-12-28',defaultTour,next.socialStarts).left,6)
})

test('the first time, an improvement, a tie and a fourth place pay distinct rewards',()=>{
  const first=competitionAward(placed,terms,null,true)
  assert.deepEqual([first.personal,first.xp,first.coins],['first',26,25])
  const pb=competitionAward(placed,terms,prev,true)
  assert.deepEqual([pb.personal,pb.xp,pb.coins],['pb',36,30])
  for(const [index,[xp,coins]] of [[21,20],[16,10],[11,5],[6,0]].entries()){
    const reward=competitionAward({...placed,place:index+1},terms,placed,true)
    assert.deepEqual([reward.xp,reward.coins,reward.personal],[xp,coins,undefined])
  }
  assert.equal(first.energy,0)
  for(const [t,pressed,why] of [[terms,false,'miss'],[{...terms,limited:true},true,'limit']]){
    const a=competitionAward(placed,t,prev,pressed)
    assert.deepEqual([a.free,a.energy,a.gainz,a.xp,a.coins],[why,0,0,0,0])
    assert.equal(settleRace(prev,{},a,25),prev)
  }
})

test('only the highest newly passed reference line counts, by class and course',()=>{
  const active={raceClass:'Dam-junior',key:'25-50-breaststroke',tour:{terms:{...terms}}}
  const lookup=(key,category,id,changes)=>{
    assert.deepEqual([key,category,changes],[active.key,'Dam','published'])
    return {total:{KJR:3090,SR:3070,VR:3020}[id]}
  }
  const lines=raceLines(active,lookup,'published')
  assert.deepEqual(lines,{VR:3020,SR:3070,KJR:3090})
  assert.deepEqual(raceLines({},lookup),{})
  confirmRace(active,lookup,'published')
  for(const [total,record,xp,coins] of [[3090,undefined,36,30],[3089,'KJR',76,80],[3020,'SR',111,130],[3000,'VR',186,280]]){
    const a=competitionAward({...placed,total},active.tour.terms,prev,true)
    assert.deepEqual([a.record,a.xp,a.coins],[record,xp,coins])
  }
  const repeat=competitionAward(placed,{...terms,lines,pbUsed:true},{total:3010},true)
  assert.deepEqual([repeat.record,repeat.personal,repeat.xp,repeat.coins],[undefined,undefined,21,20])
  const capped=competitionAward(placed,{...terms,lines,bonusLeft:4,remaining:8},prev,true)
  assert.deepEqual([capped.xp,capped.coins,capped.capped,capped.xpCapped],[10,8,true,true])
})

test('weekly limits use the actual start week, not the meet date or rehearsal attempts',()=>{
  const config=structuredClone(defaultTour)
  config.competition.starts=1
  const meet=tourMeets[0]
  const state=planTour({},{meetId:meet.id,events:['50-breaststroke']},monday,config)
  const same=tourMeets.find(m=>m.id!==meet.id&&m.pool===meet.pool)
  const result={...competitionAward(placed,terms,prev,true),played:monday}
  state.ledger={[same.id]:[result,{...result,free:'miss',gainz:0,xp:0}]}
  const view=date=>startTerms(state,meet.id,placed,date,config)
  assert.deepEqual(raceWeek(state.ledger,monday,config),{monday,count:1,limit:1,left:0,bonusLeft:220})
  assert.ok(view('2026-12-27').pbUsed&&view('2026-12-27').limited)
  assert.ok(!view('2026-12-28').pbUsed&&!view('2026-12-28').limited)
  state.ledger={[tourMeets.find(m=>m.pool!==meet.pool).id]:[result]}
  assert.equal(view(monday).pbUsed,false)
})

test('stroke, history and wallet share one Gainz allocation and configured XP replaces automatic XP',()=>{
  const sum=values=>Object.values(values).reduce((a,b)=>a+b,0)
  for(const pool of [25,50])for(const distance of [50,100,200,400,800,1500])for(let gainz=1;gainz<=50;gainz++){
    const gains=raceGains({distance,gainz},pool)
    assert.equal(sum(gains),gainz)
    if(pool===distance)assert.equal(gains.turn,undefined)
  }
  assert.deepEqual(raceGains({distance:50,gainz:10},25),{fifteen:4,glide:3,launch:2,turn:1})
  const state={week:monday,reserve:{shared:3},spent:{swim:2,dryland:1},gainz:{launch:10},gearBonus:1}
  const view={energy:10,reserve:3,gainz:state.gainz}
  const award={...placed,played:'2026-12-27',energy:0,gainz:10,xp:41,coins:12}
  const next=settleRace(state,view,award,25)
  assert.deepEqual([next.spent,next.reserve,next.prizeCoins],[state.spent,state.reserve,12])
  assert.equal(totalStroke(next.special,'breaststroke'),10)
  assert.equal(sum(next.history.recent[monday]),10)
  const h=careerHistory({state:next,week:monday,since:monday,training:{}})
  assert.equal(careerProgress(h.now).xp-careerProgress(h.week).xp,41)
  const distance=settleRace(next,{...view,gainz:next.gainz},{...award,stroke:'medley',distance:400,gainz:15},50)
  assert.ok(strokes.every(id=>totalStroke(distance.special,id)>0))
  assert.equal(strokes.reduce((n,id)=>n+totalStroke(distance.special,id),0),25)
  assert.equal(distance.raceCredit.xp,82)
})

test('relay teammates use club IDs, can share an avatar, swap legs and leave a practice slot',()=>{
  const a={id:'a',nickname:'Lia'},b={...a,id:'b'}
  const before=[a,b,null]
  assert.deepEqual(choosePartner(before,0,b),[b,a,null])
  assert.deepEqual(choosePartner(before,2,a),[null,b,a])
  assert.deepEqual(choosePartner(before,1,null),[a,null,null])
  assert.deepEqual(before,[a,b,null])
})
