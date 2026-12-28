import { mix, ramp } from './race.js'
import { skeleton } from './skeleton.js'
import { poolX, referenceDistance } from './telemetry.js'

// A visual anchor only. Splits, timing differences and records use the race clock.
export function guideX(line,race,time,pose){
  const swimmer=(line.id==='PB'||line.id==='PB 5'||line.track?.p?.chase)&&line.track?.p
  if(!swimmer)return poolX(referenceDistance(line,time,race.distance),race.pool)

  // Use the rendered pose, including any replay offset. Tour finals have no
  // free lane for a ghost, just like head-to-head duels.
  const t=time+(line.offset||0)
  if(t<=swimmer.reaction)return 0
  const {m,center,trunk,scale,head,limbs}=pose??skeleton(swimmer,t)
  const from=m.returning?race.pool:0
  const wall=race.pool-from
  if(m.done>=0)return wall
  const worldX=point=>center.x+scale*point.clone().applyQuaternion(trunk).x
  const x=worldX(head)

  // Stay at the pad through contact, easing back to the head during push-off.
  if(!m.index&&m.since<.45)return mix(from,x,ramp(m.since,0,.45))
  if(m.turn&&m.since<m.turn.release+.42)return mix(from,x,ramp(m.since,m.turn.release,m.turn.release+.42))
  if(m.index&&!m.turn&&m.since<.9)return mix(from,x,m.openTurn?ramp(m.since,.2,.9):ramp(m.since,.14,.64))

  if(m.touch&&m.until<.42){
    // During the final extension both hands reach together in breaststroke
    // and butterfly. In crawl and backstroke use the leading fingertip.
    const a=worldX(limbs[0].arm.tip),b=worldX(limbs[1].arm.tip)
    const hand=m.returning?Math.min(a,b,x):Math.max(a,b,x)
    return mix(x,Math.max(0,Math.min(race.pool,hand)),ramp(m.until,.42,.14))
  }
  if(!m.touch&&m.until<1.15){
    // The head reverses during a somersault. Carry the line forward to
    // the foot touch at the split instead of following it backwards.
    return mix(x,wall-m.dir*m.until,ramp(m.until,1.15,.75))
  }
  return x
}
