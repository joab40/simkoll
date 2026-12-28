import { wearOutfit } from '../../shared/legends-player.js'
import { angleScale } from '../../shared/legends-entry.js'
import { raceFromHeat, mix, ramp } from './race.js'
import { blockContacts } from './skeleton.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'

// Keep a single lane and a fixed animation clock for every retry.
// The tap and the avatar's drive time belong to the drill controller.
export function practiceLane(model,stroke,technique,round){
  const swimmer={model:{...wearOutfit(model,1),position:1},growth:model.careerGrowth}
  const race=raceFromHeat({pool:25,laneCount:8,event:{stroke,distance:50},round,
    lanes:[{lane:4,swimmers:[swimmer],times:[1600,1700],total:3300,reactions:[67]}]})
  race.winner.technique=technique
  return race
}

export function startLane(model,stroke,technique){
  const race=practiceLane(model,stroke,technique,'Startträning')
  const p=race.winner
  p.drill={angle:angleScale(race.back,technique).target,contacts:{}}
  race.practiceCamera=(camera,m,target)=>{
    // Swing from the block into a true side view before hand entry.
    const side=ramp(m.since,-.19,race.back?.16:.07)
    const wide=ramp(m.since,-.16,.22)
    const aim=m.x+mix(.3,.25,wide)
    const submerged=ramp(m.since-(p.drill.contacts.hands?.since??0),.08,.46)
    // Keep the high foot visible on tall avatars, with the same framing
    // for both sides of a comparison regardless of their start level.
    const lift=race.back?0:(.09+1.35*Math.max(0,p.size-1))*ramp(m.since,-.09,.08)*(1-ramp(m.since,.42,.7))
    // A fixed waterline makes the height of two back starts comparable.
    // Keep both surface crossings in view as the shoulders submerge.
    const surface=race.back?mix(.22,.56,wide):mix(1.21,Math.max(.14,m.y-.16),wide)+lift
    const height=mix(surface,race.back?-.36:Math.min(-.46,m.y-.14),submerged)
    const depth=2.65+.54*wide
    const extra=Math.max(0,p.drill.angle-30)*.043*ramp(m.since,race.back?.34:.27,.52)
    const ready=race.back?0:1-ramp(m.since,-.23,.12)
    const span=Math.max(1.95+.1*wide+extra-.29*ready,(2.86+1.02*wide-.47*ready)/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(aim+(1.9-.94*ready)*(1-side),height+.44*(1-side),m.z+depth)
    target.set(aim,height,m.z)
  }
  return race
}

export function startScene(canvas,model,stroke,technique,guide,fail,markers){
  const race=startLane(model,stroke,technique)
  const p=race.winner
  function lock(angle,settings=p.technique,level=p.startLevel){
    p.technique=settings
    p.startLevel=level
    p.drill.angle=angle
    const entry=blockContacts(p)
    Object.assign(p.drill.contacts,entry)
    return entry.hands.time-p.reaction
  }
  lock(p.drill.angle)
  const guides={current(camera,time,view,[pose]){
    if(markers&&time>=p.drill.contacts.hands.time-.001){
      for(const [key,hit] of Object.entries(p.drill.contacts)){
        const point=pose.center.clone().set(hit.x,0,pose.center.z).project(camera)
        const style=markers.style
        style.setProperty('--'+key+'-x',50*(1+point.x)+'%')
        style.setProperty('--'+key+'-y',50*(1-point.y)+'%')
      }
    }
    if(Math.abs(time-p.drill.contacts.hands.time)>.001)return
    // Measure in the centre plane to remove perspective on the near arm.
    const hip=pose.center.clone().project(camera)
    const project=key=>{
      const joint=pose.limbs[0].arm[key].clone().applyQuaternion(pose.trunk)
        .multiplyScalar(pose.scale).add(pose.center)
      joint.z=pose.center.z
      return joint.project(camera)
    }
    const width=canvas.clientWidth/2,height=canvas.clientHeight/2
    const length=(a,b)=>Math.hypot((b.x-a.x)*width,(b.y-a.y)*height)+'px'
    guide.style.left=50*(1+hip.x)+'%'
    guide.style.top=50*(1-hip.y)+'%'
    guide.style.width=length(hip,project(race.back?'shoulder':'tip'))
    if(race.back){
      const elbow=project('elbow')
      guide.style.setProperty('--elbow-x',(elbow.x-hip.x)*width+'px')
      guide.style.setProperty('--elbow-y',(hip.y-elbow.y)*height+'px')
      guide.style.setProperty('--arm-length',length(elbow,project('wrist')))
    }
  }}
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[],guides),fail)
  function render(relative,elapsed){
    return viewport.render(p.reaction+relative,4,elapsed)
  }
  if(!render(-.3,0))return null
  const spread=()=>Math.round(100*Math.abs(p.drill.contacts.hands.x-p.drill.contacts.feet.x))
  const feetTime=()=>p.drill.contacts.feet.since
  return {render,dispose:viewport.dispose,lock,spread,feetTime}
}
