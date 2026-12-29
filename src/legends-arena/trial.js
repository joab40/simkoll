import { initial,presets } from '../../shared/legends-player.js'
import { meetById, tourEntry } from '../../shared/legends-tour.js'
import { raceFromHeat,turnAt } from './race.js'
import { lengthsFor } from '../../shared/legends-km-engine.js'
import { trialIntro, trialScore } from '../../shared/legends-trials.js'
import { chaseLane } from './chase.js'

export function trialHeat(event,pool,person,score,ghost,opponent){
  const lane=({times,total,reactions,techniques,efforts,startLevel,turnLevel,underLevels},number,swimmer)=>({times,total,reactions,efforts,startLevel,turnLevel,underLevels,...(techniques&&{techniques}),lane:number,swimmers:[swimmer]})
  const lanes=[{...lane(score,4,person),best:ghost?.total}]
  if(opponent){
    lanes.push(lane(opponent.score,5,opponent))
    return {lanes,pool,event,laneCount:8,round:'Kompisduell',trial:true,duel:true,
      ...(ghost&&{personal:lane(ghost,4,person)})}
  }
  if(score.chase){
    lanes.push(chaseLane(score.chase))
    return {lanes,pool,event,laneCount:8,round:'Rekordjakten',trial:true,
      ...(ghost&&{personal:lane(ghost,4,person)})}
  }
  if(ghost)lanes.push({...lane(ghost,5,{...person,nickname:'Mitt PB'}),ghost:true})
  const meet=meetById(score.meetId)
  return {lanes,pool,event,laneCount:8,round:meet?'Final':score.km?'KM':'Testlopp',trial:true,...(meet&&{venue:meet.venue})}
}

function finalHeat(heat,tour,techniques){
  heat.round='Final'
  heat.venue=tour.venue
  heat.techniques=techniques
  tour.rivals.forEach(({avatar,nickname,...score},i)=>{
    const model={...initial,...presets[avatar],cap:[3,4,12][i],goggles:i+1,position:1}
    heat.lanes.push({...score,lane:[3,5,6][i],swimmers:[{nickname,model}]})
  })
  return heat
}

// Tour opponents are fixed per event. Use the saved swimmer clock and
// keep the PB as a guide, freeing lane five for the actual finalist.
export function trialReplayHeat(event,pool,person,row,pb){
  const heat=trialHeat(event,pool,person,row,pb)
  if(!row.simulated||!meetById(row.meetId))return heat
  if(pb)heat.personal=heat.lanes.pop()
  return finalHeat(heat,tourEntry(row.meetId,event,pool,{},row.award?.pace??row.pace),row.techniques)
}

// Times in the 3D player are seconds, unlike the results in hundredths.
// For close-ups line up the wall touches, never the taps. The full replay
// and the finish always use the original shared race clock.
export function trialClip(item,row,ghost,pool,event){
  const {kind,index}=item
  const mark=(r,i)=>r.times.slice(0,i).reduce((a,b)=>a+b,0)/100
  const at=mark(row,index)
  if(kind==='length')return {kind,label:item.label,from:at,to:mark(row,index+1),speed:1,
    chapters:[[at,'Början'],[mark(row,index+1)-2,'Sista två sekunderna']]}
  if(kind==='finish')return {kind,label:'Målgång',from:at-3,to:at+1.1,speed:.5,
    chapters:[[at-3,'Upplopp'],[at,'Målgång']]}
  const turn=kind==='turn'
  const from=turn?at-2:-1.25
  const chapters=[[from,turn?'Inför väggen':'På plats'],[at,turn?'Väggen':'Signal']]
  const taps=[row.moves?.[index],ghost?.moves?.[index]]
  for(const [i,tap] of taps.entries()){
    if(tap!=null)chapters.push([at+tap/1000,i?ghost.simulated?'PB-tajming':'PB-tryck':row.simulated?'Avatarens tajming':'Ditt tryck'])
  }
  if(!turn)chapters.push([row.reactions[0]/100,'Fötterna släpper'])
  const wall=turn&&event?turnAt({...row,strokes:lengthsFor(event,pool)},index):null
  chapters.push([at+(turn?(wall?.release??1.1):2.1),turn?'Frånskjut':'Glid'])
  const offset=turn&&ghost?mark(ghost,index)-at:0
  return {kind,index,at,offset,taps,from,to:at+3.1,speed:.5,label:turn?'Vändning '+index*pool+' m':'Start',
    chapters:chapters.sort((a,b)=>a[0]-b[0])}
}

// Keep the same swimmer objects bound to the scene and water. Update their
// clocks only on input, so scrubbing the eventual replay needs no new score.
export function trialRace(attempt,person,opponent){
  const {pool,event,ghost,tour}=attempt
  const moves=Array(attempt.base.times.length).fill(null)
  let score=trialScore(attempt,moves)
  const heat=trialHeat(event,pool,person,{...score,techniques:attempt.techniques,chase:!tour&&attempt.chase},tour?null:ghost,tour?null:opponent)
  if(tour){
    finalHeat(heat,tour,attempt.techniques)
    heat.lanes[0].best=ghost?.total
  }
  const {lanes}=heat
  const race=raceFromHeat(heat)
  const me=race.swimmers.find(p=>p.lane===4)
  race.followLane=me.lane
  function cue(t){
    if(t<0)return {index:0,offset:Math.round(t*1000),ready:false,word:'Klara'}
    const index=moves.findIndex((n,i)=>n===null&&t<=(i?me.marks[i-1]+.45:.65))
    if(index<0)return {index,ready:false,word:'Mot mål'}
    const offset=Math.round((t-(index?me.marks[index-1]:0))*1000)
    const ready=!index||offset>=-450
    return {index,offset,ready,word:ready?index?'Vänd!':'Start!':'Vändning'}
  }
  function press(t){
    const {index,offset,ready}=cue(t)
    if(!ready||t>=me.finish)return false
    moves[index]=offset
    score=trialScore(attempt,moves)
    Object.assign(lanes[0],score)
    const next=raceFromHeat(heat)
    Object.assign(me,next.swimmers.find(p=>p.lane===4))
    const sorted=next.sorted.map(p=>race.swimmers.find(s=>s.lane===p.lane))
    Object.assign(race,{finish:next.finish,end:next.end,winner:sorted[0],sorted,chapters:next.chapters})
    return true
  }
  return {race,me,moves,heat,cue,press,opening:-trialIntro}
}
