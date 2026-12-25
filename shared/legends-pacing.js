// The race profile is earned. Appearance, the label chosen in the editor,
// points spent on gear and XP from goals do not select a speed preset.
export const stages=[[1,'Nybörjare'],[11,'Klubbnivå'],[26,'Distriktsnivå'],[51,'Nationell nivå'],
  [76,'Svensk elit'],[101,'Internationell elit'],[126,'Världselit'],[151,'Legend']]
export const strategies={
  even:{label:'Jämnt',hint:'Håll en jämn fart genom loppet.'},
  attack:{label:'Öppna hårt',hint:'Ta ledningen tidigt. Du riskerar att tappa mer på slutet.'},
  finish:{label:'Spara till slutet',hint:'Öppna lugnt och öka på sista fjärdedelen.'},
}
const clamp=x=>Math.min(1,Math.max(0,x))
export function trainingFocus({sprint=0,distance=0,gym=0,land=0,technique=0}={}){
  const total=sprint+distance+gym+land+technique
  // A small starting sample should never lock a new player into one role.
  const weight=sprint+distance+.23*gym
  const bias=(sprint+.23*gym-distance)/Math.max(weight,1)*(1-Math.exp(-weight/1400))
  const focus=Math.round(1000*bias)/10
  const label=technique>total*.4?'Teknik':focus>=25?'Sprint':focus<=-25?'Distans':'Allround'
  return {focus,label,total}
}

// Normalised effort at the end of ONE leg. A relay exchange starts a new
// curve. A small immutable snapshot keeps replays independent of later training.
export function raceEffort(distance,endurance,focus,plan='even'){
  const demand=Math.min(1,.22+.18*Math.log2(Math.max(50,distance)/50))
  const strain=clamp(demand*(1-.64*endurance+.26*focus))
  const load=Math.round(100*clamp(strain*(plan==='attack'?1.25:plan==='finish'?.86:1)))
  return {plan,load}
}
export function fatigueAt(effort,fraction){
  if(!effort)return 0
  const p=clamp(fraction)
  return effort.load/100*p*(effort.plan==='attack'?1.32-.32*p:effort.plan==='finish'?.64+.36*p:1)
}

// The strategy redistributes speed, with a small cost if the opening is
// beyond the swimmer's endurance. The last quarter is the planned kick.
export function pacingCost(effort,p,endurance){
  if(effort.plan==='attack')return -.039+.064*p+.019*(1-endurance)*p*p
  if(effort.plan==='finish')return .031-.071*p*p-.009*(1-endurance)*p
  return 0
}

// Game pace anchors (hundredths per 25 m) for highly developed swimmers.
// They don't change when a coach imports a new record or changes a class.
// Separate bands preserve the gap between a sprint and a distance effort.
const anchors={
  freestyle:[990,1105,1220,1315,1370,1405],
  backstroke:[1090,1185,1300],butterfly:[1050,1185,1315],breaststroke:[1235,1355,1480],
}
const bands=[50,100,200,400,800,1500]
const distanceCost=[0,.028,.066,.12,.166,.196]
export function paceBand(event,stroke,pool){
  const i=Math.max(0,bands.indexOf(event.distance))
  // A medley relay swimmer races one stroke. Only individual medley
  // needs a composite anchor for all four strokes.
  const anchor=!event.relay&&event.stroke==='medley'?[0,1220,1330,1440][i]:anchors[stroke][i]
  const long=pool===50?[.055,.046,.039,.034,.029,.024][i]:0
  return {cost:distanceCost[i],peak:anchor*(1+long)}
}

export function careerPace({ability,focus,work},distance){
  const long=distance<=50?0:distance===100?.19:distance===200?.62:1
  const fit=focus*(1-2*long)
  // Consistent focus still matters when several skills approach 100.
  // Taper gains smoothly and keep first sessions on the entry curve.
  const maturity=1-Math.exp(-Math.max(0,work-1000)/18000)
  const blend=maturity*clamp((ability-.15)/.85)
  return {blend,fit,preference:.025*fit*clamp((work-1000)/4000)}
}
