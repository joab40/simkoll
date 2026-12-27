import { wearOutfit } from '../../shared/legends-player.js'
import { angleScale } from '../legends-quick-start.js'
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
  p.drill={angle:angleScale(race.back).target,contacts:{}}
  race.practiceCamera=(camera,m,target)=>{
    // Swing from the block into a true side view before hand entry.
    const side=ramp(m.since,-.19,race.back?.16:.33)
    const wide=ramp(m.since,-.16,.22)
    const aim=m.x+mix(.3,.49,wide)
    const height=mix(race.back?.2:1.21,Math.max(.14,m.y-.16),wide)
    const depth=2.65+.54*wide
    const extra=Math.max(0,p.drill.angle-30)*.043*ramp(m.since,.34,.52)
    const span=Math.max(1.95+.1*wide+extra,(2.86+1.02*wide)/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(aim+1.9*(1-side),height+.44*(1-side),m.z+depth)
    target.set(aim,height,m.z)
  }
  return race
}

export function startScene(canvas,model,stroke,technique,guide,fail){
  const race=startLane(model,stroke,technique)
  const p=race.winner
  function lock(angle){
    p.drill.angle=angle
    const entry=blockContacts(p)
    Object.assign(p.drill.contacts,entry)
    return entry.hands.time-p.reaction
  }
  lock(p.drill.angle)
  const guides={current(camera,time,view,[pose]){
    if(Math.abs(time-p.drill.contacts.hands.time)>.001)return
    const tip=pose.limbs[0].arm.tip.clone().applyQuaternion(pose.trunk)
      .multiplyScalar(pose.scale).add(pose.center).project(camera)
    guide.style.left=50*(1+tip.x)+'%'
    guide.style.top=50*(1-tip.y)+'%'
  }}
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[],guides),fail)
  function render(relative,elapsed){
    return viewport.render(p.reaction+relative,4,elapsed)
  }
  if(!render(-.3,0))return null
  return {render,dispose:viewport.dispose,lock}
}
