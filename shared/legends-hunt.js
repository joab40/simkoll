import { planningMonday,planningAddDays } from './weekly-planning.js'
import { breakoutRules,rhythmScore,validRhythm } from './legends-rhythm.js'
import { huntCaps } from './legends-player.js'

// Keep the cycle running through ISO week 53 and daylight saving changes.
const rotation=['butterfly','backstroke','breaststroke','freestyle']
export const huntTarget=6
export const personalLimit=3
export function huntWeek(day){
  const week=planningMonday(day)
  const elapsed=(Date.parse(week)-Date.UTC(2026,11,28))/604800000
  const index=(elapsed%4+4)%4
  return {week,stroke:rotation[index],cap:huntCaps[index]}
}

export function huntView(state,day,summary=false){
  const event=huntWeek(day)
  const current=state.hunt?.week===event.week?state.hunt:null
  const view={...event,medals:current?.medals??[],rounds:current?.rounds??0}
  return summary?view:{...view,calm:current?.calm??false,last:current?.last??{},best:current?.best??{}}
}

export const paceKey=calm=>calm?'calm':'normal'
export function ghostMoves(last,stroke,calm){
  const moves=last?.[paceKey(calm)]
  const rules=breakoutRules(stroke,calm)
  return validRhythm(rules,moves,rules.duration)?moves:null
}

// Keep the previous four taps only. A replay has no write path. Both lanes
// use today's avatar so equipment and progression cannot decide a rematch.
export function recordBreakout(state,stroke,calm,moves){
  const last=state.lastBreakouts
  return {...last,[stroke]:{...last?.[stroke],[paceKey(calm)]:moves.slice()}}
}

export function scoreHunt(event,calm,moves){
  const rules=breakoutRules(event.stroke,calm)
  const {score,hits,offsets}=rhythmScore(rules,moves)
  const ghost=ghostMoves(event.last,event.stroke,calm)
  const previous=ghost?rhythmScore(rules,ghost).score:null
  const bronze=hits>=3
  const silver=previous!==null&&(score>previous||score===400)
  const gold=hits===4&&Math.abs(offsets[3])<=22*rules.scale
  const medals=['bronze','silver','gold'].filter((_,i)=>[bronze,silver,gold][i])
  const earned=medals.filter(key=>!event.medals.includes(key))
  const pace=paceKey(calm)
  const record=score>(event.best[pace]??-1)
  const hunt={week:event.week,calm,medals:[...event.medals,...earned],rounds:event.rounds+1,
    last:{...event.last,[pace]:moves.slice()},best:{...event.best,[pace]:record?score:event.best[pace]}}
  return {hunt,score,hits,earned,previous,record,contributes:bronze}
}

// The club query reads only these bounded counters, never taps or medals.
// Retain the last rotation so a swimmer can collect a cap after Sunday.
export function addHuntStar(history=[],week,group){
  const old=history.find(r=>r.week===week)
  const count=old?.group===group?old.stars:0
  return [{week,group,stars:Math.min(personalLimit,count+1)},
    ...history.filter(r=>r.week<week&&r.week>=planningAddDays(week,-21))]
}

function stars(history,week,group){
  const n=history?.find(r=>r.week===week&&r.group===group)?.stars
  return Number.isInteger(n)&&n>0?Math.min(personalLimit,n):0
}

// Others excludes the player. Add their own latest validated score once,
// including on the round which completes the group's goal.
export function huntRewards(state,day,team){
  if(!team)return {state,progress:team===false?{unavailable:true}:null}
  const {group,others}=team
  const current=planningMonday(day)
  const unlocked=[]
  const caps=state.huntCaps??[]
  let progress
  for(let i=0;i<4;i++){
    const {week,cap}=huntWeek(planningAddDays(current,-7*i))
    const own=stars(state.huntTeam,week,group)
    const total=Math.min(huntTarget,own+others.reduce((sum,h)=>sum+stars(h,week,group),0))
    if(!i)progress={total,own,unlocked}
    if(total>=huntTarget&&(!i||own)&&!caps.includes(cap))unlocked.push(cap)
  }
  return {state:unlocked.length?{...state,huntCaps:[...caps,...unlocked]}:state,progress}
}
