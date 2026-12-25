import { Quaternion } from 'three'
import { bend,vec } from './skeleton.js'

const Z=vec(0,0,1)
const rotate=r=>new Quaternion().setFromAxisAngle(Z,r)
const vertical=Math.PI/2
export const pullHeight=2.31

// All dimensions are local to the athlete. Feet and bar are constraints,
// not independent animations. Both hands follow the same rigid bar.
export function gymPose(p,mode,effort){
  const u=effort*effort*(3-2*effort)
  const bench=mode==='bench',pull=mode==='pullup'
  const center=vec(),bar=vec()
  let tilt=0
  if(bench){
    center.set(.1,.60,0)
    // Follow a shallow J path, moving from shoulder line to the chest.
    bar.set(-.425+.119*(1-(1-u)**2),1.26-.475*u,0)
    tilt=-vertical
  }else if(pull){
    center.set(-.04-.08*u,1.14+.536*u,0)
    bar.set(.125,pullHeight,0)
    tilt=-.075*u
  }else{
    // Bend forward from the hips just enough to keep the bar over midfoot.
    // The shin and thigh swing in opposite directions from the fixed heel.
    const shin=.04+.48*u,thigh=.07+1.49*u
    const femur=Math.sqrt(.456**2-(.107+.027*u)**2)
    const tibia=Math.sqrt(.44**2-(.027*u)**2)
    center.set(-.045+tibia*Math.sin(shin)-femur*Math.sin(thigh),
      .066+tibia*Math.cos(shin)+femur*Math.cos(thigh),0)
    const radius=Math.hypot(.562,.115)
    tilt=Math.atan2(.115,.562)+Math.asin(-center.x/radius)
    bar.set(0,center.y+Math.sqrt(radius**2-center.x**2),0)
  }
  const trunk=rotate(vertical-tilt)
  const local=world=>world.sub(center).applyQuaternion(trunk.clone().invert())
  const headRotation=rotate(bench?-.07:pull?-.13:.68*tilt)
  const head=vec(.631,.004).add(vec(.149,-.021).applyQuaternion(headRotation))
  const limbs=[1,-1].map(side=>{
    const shoulder=vec(.514,.002,side*p.shoulder)
    const grip=local(bar.clone().setZ(side*(pull?.36:bench?.335:.393)))
    const hand=bench?vec(.25-.22*u,-.97):pull?vec(1,0):vec(.93,.37)
    hand.normalize()
    const twist=pull?0:Math.PI
    const wristTarget=grip.addScaledVector(hand,-.1)
      .addScaledVector(vec(-hand.y,hand.x),pull?.032:-.032)
    const pole=bench?vec(-.75,0,side):pull?vec(-.4,.28,side):vec(-1,.11,side*.26)
    const [elbow,wrist]=bend(shoulder,wristTarget,pole,.322,.282)
    const arm={shoulder,elbow,wrist,hand,twist}
    const hip=vec(0,0,side*.092)
    let knee,ankle,foot
    if(bench){
      ankle=vec(.487,.066-center.y,side*.224)
      ;[knee]=bend(hip,ankle,vec(1,1,side*.24),.456,.44)
      foot=vec(1,0,side*.15)
    }else if(pull){
      const thigh=.105+.125*u,shin=.54+.15*u
      knee=hip.clone().add(vec(.456*Math.sin(thigh),-.456*Math.cos(thigh),0))
      ankle=knee.clone().add(vec(-.44*Math.sin(shin),-.44*Math.cos(shin),0))
      foot=vec(1,-.28,side*.08)
    }else{
      ankle=vec(-.045,.066,side*.199).sub(center)
      const shin=.04+.48*u,tibia=Math.sqrt(.44**2-(.027*u)**2)
      knee=ankle.clone().add(vec(tibia*Math.sin(shin),tibia*Math.cos(shin),side*.027*u))
      foot=vec(1,0,side*.25)
    }
    return {side,arm,leg:{hip,knee,ankle,foot:foot.normalize()}}
  })
  const m={set:1,launch:-1,swim:0,until:1,done:0,breath:0}
  return {center,trunk,lower:new Quaternion(),bar,head,headRotation,limbs,m}
}
