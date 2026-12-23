import { raceFromHeat } from './race.js'
import { trialIntro, trialScore } from '../../shared/legends-trials.js'

// Keep the same swimmer objects bound to the scene and water. Update their
// clocks only on input, so scrubbing the eventual replay needs no new score.
export function trialRace(attempt,person){
  const {pool,event,ghost}=attempt
  const moves=Array(attempt.base.times.length).fill(null)
  let score=trialScore(attempt,moves)
  const lanes=[{lane:4,swimmers:[person],...score}]
  if(ghost)lanes.push({lane:5,ghost:true,swimmers:[{...person,nickname:'Mitt PB'}],...ghost})
  const heat={lanes,pool,event,laneCount:8,round:'Testlopp'}
  const race=raceFromHeat(heat)
  const me=race.swimmers[0]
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
    Object.assign(me,next.swimmers[0])
    const sorted=next.sorted.map(p=>race.swimmers.find(s=>s.lane===p.lane))
    Object.assign(race,{finish:next.finish,end:next.end,winner:sorted[0],sorted,chapters:next.chapters})
    return true
  }
  return {race,me,moves,heat,cue,press,opening:-trialIntro}
}
