import { chaseModel,chaseTarget } from '../../shared/legends-chase.js'
import { defaultTechniques } from '../../shared/legends-technique.js'
import { strokeName } from '../../shared/legends-player.js'
import { laneTrack,timeAt } from './telemetry.js'
import { sectionPlan,openTurnRelease } from './race.js'

// A game reference, independent of the player's progress, fatigue, outfit
// and coach edits. Keep the stroke-specific rig (including the pullout).
const elite=Object.fromEntries(Object.entries(defaultTechniques).map(([stroke,base])=>[stroke,{
  ...base,
  ...(base.pivot&&{pivot:110}),
  ...(stroke!=='breaststroke'&&{breakout:stroke==='freestyle'?11.5:13,kick:2.4}),
  ...(stroke==='freestyle'&&{elbow:110,reach:105}),
  ...(stroke==='butterfly'&&{kickTwo:110}),
  ...(stroke==='breaststroke'&&{lift:110,heels:105}),
}]))

export function chaseLane(chase){
  const {category,times,total,reactions,id}=chase
  return {lane:5,ghost:true,chase,times,total,reactions,startLevel:100,turnLevel:100,techniques:elite,
    underLevels:Object.fromEntries(Object.keys(elite).map(stroke=>[stroke,100])),
    swimmers:[{nickname:'Rekordspöket · '+id,model:chaseModel(category)}]}
}

export function chaseLine(track,offset=0){
  return {...chaseTarget(track.p.chase),track,offset}
}

// Wall differences are cumulative. A separate local comparison uses the
// two modelled tracks, so a stretch of swimming is never billed as tap loss.
export function chaseMoments(race){
  const [me,ghost]=race.swimmers
  const tracks=[laneTrack(me),laneTrack(ghost)]
  const {pool,distance}=race
  const at=(track,d)=>Math.round(timeAt(track,d)*100)
  function moment(kind,index,label,from,to,part){
    const anchor=kind==='swim'?from:index*pool
    const times=tracks.map(track=>at(track,to)-at(track,from))
    const marks=tracks.map(track=>at(track,anchor))
    return {kind,index,label,part,anchor,times,delta:times[0]-times[1],marks,gap:marks[0]-marks[1],
      estimated:anchor%(pool*ghost.chase.step)!==0}
  }
  const moments=[moment('start',0,'Start',0,15,'Första 15 m')]
  for(let i=0;i<me.marks.length;i++){
    const wall=i*pool
    if(i)moments.push(moment('turn',i,'Vändning '+wall+' m',wall-5,wall+10,'5 m in + 10 m ut'))
    // Sample one stretch of surface swimming for each stroke, including
    // all four in an IM. The two clocks meet at the same distance.
    if(me.strokes[i]!==me.strokes[i-1]){
      moments.push(moment('swim',i,strokeName(me.strokes[i]),wall+15,wall+20,(wall+15)+'–'+(wall+20)+' m'))
    }
  }
  moments.push(moment('finish',me.marks.length,'Målgång',distance-5,distance,'Sista 5 m'))
  return moments
}

// The start shares one signal unless the player aligns take-offs. Match
// the same distance or wall without changing either swimmer's clock.
export function chaseClip(item,race,syncRelease=false){
  const {kind,index,label,marks}=item
  const [me,ghost]=race.swimmers
  const start=kind==='start'
  const at=marks[0]/100
  const aligned=start&&syncRelease
  const offset=aligned?ghost.reaction-me.reaction:(marks[1]-marks[0])/100
  const clip={kind,index,label,at,offset,speed:.25,chase:true}
  if(kind==='swim'){
    const to=at+Math.max(...item.times)/100
    return {...clip,from:at,to,chapters:[[at,item.anchor+' m'],[at+.4,'+0,40 s'],[at+.8,'+0,80 s'],[at+1.2,'+1,20 s']].filter(([t])=>t<=to)}
  }
  if(kind==='finish')return {...clip,from:at-2.2,to:at+.55,
    chapters:[[at-2.2,'Upplopp'],[at-.62,'Sista taget'],[at-.27,'Sträckning'],[at,'Mål']]}
  const from=aligned?me.reaction-.55:at-(start?.55:1.55)
  const plan=sectionPlan(ghost,index)
  const own=sectionPlan(me,index)
  const launch=start?ghost.reaction-offset:at
  const breakout=launch+plan.origin
  const to=Math.max(breakout,(start?me.reaction:at)+own.origin)+.55
  const {open}=plan
  const marksAt=start?[[from,'På plats'],...(aligned?[]:[[0,'Signal']]),
    ...(aligned||me.reaction===ghost.reaction?[[launch,'Frånskjut']]:[[launch,'Spökets frånskjut'],[me.reaction,'Ditt frånskjut']]),
    [launch+(race.back?.16:.124),race.back?'Båge':'Bensvep']]:
    [[from,'Inför väggen'],[at,'Väggen'],[at+(open?.37:-.36),'Samling']]
  if(!start){
    const elite=plan.turn?.release??(open?openTurnRelease:.364)
    const mine=own.turn?.release??(open?openTurnRelease:.364)
    if(Math.abs(mine-elite)<.005)marksAt.push([at+mine,'Frånskjut'])
    else marksAt.push([at+elite,'Spökets frånskjut'],[at+mine,'Ditt frånskjut'])
  }
  marksAt.push([launch+1.6,'Streamline'],[breakout,'Spökets uppgång'])
  const myBreakout=(start?me.reaction:at)+own.origin
  if(Math.abs(myBreakout-breakout)>.02)marksAt.push([myBreakout,'Din uppgång'])
  return {...clip,from,to,chapters:marksAt.sort(([a],[b])=>a-b)}
}
