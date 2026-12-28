import { neutralStart, startTapEffect } from './legends-start.js'
import { angleScale } from './legends-entry.js'

// Game units, not a model for estimating a real swimmer's performance.
// The client animates the same trajectory that the server scores from timings.
export const drills = {
  launch: {title:'Startjakten', skill:'Startteknik', goal:'Reagera på signalen och träffa rätt vinkel.', count:2},
  glide: {title:'Glidmästaren', skill:'Streamline', goal:'Håll en rak linje och släpp när farten är rätt.', count:1},
  fifteen: {title:'15-metersjakten', skill:'Övergång', goal:'Kombinera starten och glidet. Jaga din bästa tid.', count:3},
}
export const isDrill = mode => typeof mode==='string' && Object.hasOwn(drills,mode)
export const airMs=1800, maxReaction=2500, maxHold=4800, diveMs=380, landingMs=850, releaseMs=680
export const clamp = n => Math.max(0,Math.min(1,n))
const standardEntry=angleScale(false)
export const aimMs=1000
export const entryAngle = (ms,target=standardEntry.target) => target+(airMs*clamp(ms/airMs)-aimMs)/100
export const waitMs = id => 1100 + [...id].reduce((n,ch)=>(n*31+ch.charCodeAt(0))%1250,0)

export function startSkills(gainz,entry=standardEntry) {
  // Diminishing returns keep very experienced avatars within reach.
  const trained = key => (gainz[key]||0)/(300+(gainz[key]||0))
  const spring=.4*trained('rope')+.35*trained('jump')+.25*Math.max(trained('squat'),trained('deadlift'))
  const technique=trained('launch')
  const line=.55*trained('core')+.45*trained('glide')
  const transition=trained('fifteen')
  return {spring,technique,line,transition,target:entry.target,angleWindow:entry.zone+technique}
}

export const flightMs = 460
export const entryMs = launch => launch.block * 10 + flightMs

export function takeoff(skills,reaction,angleMs) {
  const {spring,technique,angleWindow}=skills
  // Keep the original raw input in ms for scoring and the tap history.
  const block=neutralStart(.6*technique+.25*spring+.15*skills.transition)+startTapEffect(reaction)
  const angle=entryAngle(angleMs,skills.target)
  const timing=clamp(1-(reaction-160)/740)
  const power=.6*timing+.4*spring
  const flight=1.98+1.08*power
  const offset=angle-skills.target
  // The target moved, but the academy clock, centre and scoring curve
  // still use the same timing input as previously recorded attempts.
  const deviation=clamp(Math.abs(offset)/(7+angleWindow))
  const precision=1-deviation
  const speed=(3.1+1.15*power+.14*technique)*(1-.32*deviation**1.45)
  return {reaction,block,angle,flight,speed,power,precision,offset,clean:Math.abs(offset)<=angleWindow}
}

export function glidePlan(mode,skills,launch) {
  // In the isolated drill everyone pushes off at the same speed.
  const {speed,offset}=launch||{speed:3.72,offset:0}
  const deep=Math.max(0,offset)/8
  const drag=.137-.037*skills.line+.027*deep
  const pace=1.81
  // dv/dt = -drag * v². Switch to swimming as glide speed approaches pace.
  const ideal=1000*(1/pace-1/speed)/drag
  const window=205+100*skills.line+(mode==='fifteen'?100*skills.transition:0)
  return {speed,drag,ideal,window,pace}
}
export const glideMeters = ({speed,drag},ms) => Math.log1p(speed*drag*ms/1000)/drag

export function academyResult(mode,gainz,moves,profile) {
  const skills=startSkills(gainz,profile)
  const launch=mode==='glide'?null:takeoff(skills,moves[0],moves[1])
  const plan=glidePlan(mode,skills,launch)
  const hold=mode==='launch'?plan.ideal:moves.at(-1)
  const delta=hold-plan.ideal
  const control=clamp(1-Math.abs(delta)/(plan.window*5))
  const streamlined=.6*control+.4*(.6+.4*skills.line)
  const distance=glideMeters(plan,hold)
  // Count useful glide only. Coasting past the handover slows the swimmer.
  const glide=Math.min(distance,glideMeters(plan,plan.ideal))*(.74+.26*streamlined)
  const cleanRelease=Math.abs(delta)<=plan.window
  const entry=launch ? entryMs(launch)/1000 : 0
  const end=(launch?.flight||0)+distance
  const swim=(15-end)/plan.pace+.42*(1-control)+.2*(1-streamlined)-.12*skills.transition-.12*skills.line
  const seconds=entry+hold/1000+swim
  const hits=Number(launch?.reaction<=380)+Number(!!launch?.clean)+Number(mode!=='launch'&&cleanRelease)
  // Store a small snapshot, independent of later Gainz, for best-run playback.
  const replay={entry,...(launch&&{block:launch.block}),flight:launch?.flight||0,angle:launch?.angle||0,hold,glide:distance,speed:plan.speed,drag:plan.drag,swim}
  const value=mode==='launch'?Math.round(1000*(.52*launch.power+.4*launch.precision+.08*skills.technique))
    :Math.round(100*(mode==='glide'?glide:seconds))
  return {value,hits,replay,launch,delta,cleanRelease,streamline:Math.round(100*streamlined)}
}

export function validDrill(mode,moves,elapsed,id) {
  if(!Array.isArray(moves)||moves.length!==drills[mode].count||!moves.every(n=>Number.isInteger(n)&&n>=0))return false
  if(mode!=='glide'&&(moves[0]>maxReaction||moves[1]>airMs))return false
  if(mode!=='launch'&&(moves.at(-1)<100||moves.at(-1)>maxHold))return false
  const required=(mode==='glide'?0:waitMs(id)+moves[0]+moves[1])+(mode==='launch'?0:moves.at(-1))
  const animation=(mode==='glide'?0:diveMs)+(mode==='launch'?landingMs:mode==='glide'?releaseMs:0)
  return elapsed>=required+animation-60
}
