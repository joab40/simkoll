import { Vector3,Quaternion } from 'three'
import { motion,ramp,mix,track } from './race.js'

export const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const X=vec(1),Y=vec(0,1),Z=vec(0,0,1)
const rot=(axis,r)=>new Quaternion().setFromAxisAngle(axis,r)
const polar=(r,a)=>vec(r*Math.cos(a),r*Math.sin(a))
const dir=(a,b,u)=>a.lerp(b,u).normalize()
const pi=Math.PI
const reach=vec(1,.018,-.22)
const trail=vec(-1,-.12,.038)
// Directions of upper arm and forearm over one complete crawl cycle.
// Separate rotations for the catch, pull, release and high elbow recovery.
const cycle=[
  [0,1,-.065,.01, 1,-.19,-.07],
  [.13,.97,-.14,.16, .95,-.33,-.18],
  [.22,.19,-.73,.46, -.06,-.88,-.43],
  [.34,-.67,-.59,.31, -.72,-.66,-.28],
  [.44,-1,-.14,.14, -.98,-.21,-.11],
  [.51,-.89,.28,.4, -.91,-.4,.05],
  [.61,-.43,.68,.59, -.69,-.73,.04],
  [.69,.04,.74,.7, -.29,-.95,.11],
  [.77,.61,.48,.66, .32,-.97,-.03],
  [.86,.91,.19,.37, .88,-.41,-.28],
  [.95,.98,.01,.09, 1,-.14,-.11],
]
const wraps=[[cycle.at(-1)[0]-1,...cycle.at(-1).slice(1)],...cycle,[1,...cycle[0].slice(1)],[1.13,...cycle[1].slice(1)]]

// Analytic two-link IK keeps hands and feet planted on the block and the wall.
function bend(origin,target,pole,a,b){
  const axis=target.clone().sub(origin)
  const d=Math.min(a+b-.00001,Math.max(.05,axis.length()))
  axis.normalize()
  const across=pole.addScaledVector(axis,-axis.dot(pole))
  if(across.lengthSq()<1e-12)across.crossVectors(axis,Math.abs(axis.z)<.9?Z:Y)
  across.normalize()
  const along=(a*a-b*b+d*d)/(2*d)
  return [origin.clone().addScaledVector(axis,along).addScaledVector(across,Math.sqrt(Math.max(0,a*a-along*along))),
    origin.clone().addScaledVector(axis,d)]
}

function arm(m,side,shoulder,toWorld,local){
  // End the last pull beside the hip for the tuck. At the finish only
  // the lead arm goes through recovery to full extension at the pad.
  const remaining=m.returning?-.21-m.done:-.71-m.flip
  const stop=m.returning&&side>0?0:.44
  const cycleTime=m.clock+(side<0?.5:0)
  const forecast=cycleTime+remaining*m.tempo
  const target=stop+Math.round(forecast-stop)
  const strokeTime=Math.min(target,cycleTime+(target-forecast)*ramp(remaining,1.8,.05))
  const u=(strokeTime+10)%1
  const pose=track(u,wraps)
  function direction(i){
    const stroke=vec(...pose.slice(i,i+3)).normalize()
    const line=reach.clone()
    if(i===3)line.set(1,-.01,-.36)
    const v=dir(line.clone(),stroke,remaining<.55?1:m.swim)
    if(!m.returning){
      const standing=vec(-1,i===0?.025:-.18,i===0?.126:.041)
      if(m.launch<.32){
        const lift=ramp(m.launch,-.04,.32)
        v.copy(standing).lerp(line,lift)
        v.y-=.91*Math.sin(pi*lift)
        v.normalize()
      }
      dir(v,trail,ramp(m.flip,-.84,-.67))
      if(m.flip<0&&m.flip>-.67){
        // Sweep out to the sides rather than passing through the chest.
        const f=ramp(m.flip,-.67,-.07)
        const swing=Math.sin(pi*f)
        v.set(-Math.cos(pi*f),-.12*swing,swing).normalize()
        dir(v,trail,1-ramp(f,0,.2))
        dir(v,line,ramp(f,.7,1))
      }
    }else{
      const touch=side>0?vec(1,-.012,-.08):trail
      dir(v,touch,ramp(m.done,-.32,-.21))
    }
    v.z*=side
    return v
  }
  const upper=direction(0),lower=direction(3)
  let elbow=shoulder.clone().addScaledVector(upper,.322)
  let wrist=elbow.clone().addScaledVector(lower,.282)
  let hand=lower.clone()
  hand.y-=m.swim*.36*Math.sin(pi*ramp(u,.54,.88))
  hand.normalize()
  const block=m.set*(1-ramp(m.launch,.015,.29))
  if(block>0){
    const target=local(vec(.012,.825,side*.245))
    const [e,w]=bend(shoulder,target,vec(-.9,.35,side),.322,.282)
    elbow.lerp(e,block);wrist.lerp(w,block)
    hand.lerp(vec(0,-1).applyQuaternion(toWorld.clone().invert()),block).normalize()
  }
  // Absorb forward momentum at the wall. The lead hand stays in contact
  // as the shoulder moves on and the swimmer comes upright.
  const grip=side>0 ? ramp(m.done,0,.38) : ramp(m.done,.08,.56)
  if(grip){
    const target=local(vec(.166,.047,side*.252))
    const [e,w]=bend(shoulder,target,vec(-.63,0,side),.322,.282)
    elbow.lerp(e,grip);wrist.lerp(w,grip)
    dir(hand,vec(.02,-1,0),grip)
  }
  if((side>0&&m.done>=0)||grip>.82){
    const towardWall=vec(-1).applyQuaternion(toWorld.clone().invert())
    const target=wrist.clone().addScaledVector(towardWall,m.x-.19*hand.dot(towardWall)-wrist.dot(towardWall))
    const [e,w]=bend(shoulder,target,vec(-.63,0,side),.322,.282)
    const lock=side>0?1:ramp(grip,.82,1)
    elbow.lerp(e,lock);wrist.lerp(w,lock)
  }
  // Blending IK into a free stroke must not shorten either bone.
  if(block>0||grip>0){
    ;[elbow,wrist]=bend(shoulder,wrist,elbow.clone().sub(shoulder),.322,.282)
  }
  return {shoulder,elbow,wrist,hand,tip:wrist.clone().addScaledVector(hand,.19)}
}

function leg(m,t,side,hip,base){
  const beat=side*m.swim
  const a=6*pi*m.clock
  const thigh=1.3*m.fold+.17*beat*Math.sin(a)+m.dolphin*.24*Math.sin(t*12-.82+base.lane)
  const calf=-.83*m.fold+beat*Math.sin(a-1)*.186-.035*Math.abs(beat)+m.dolphin*(.39*Math.sin(t*12-1.6+base.lane)-.11)
  const knee=hip.clone().add(polar(-.456,thigh))
  const ankle=knee.clone().add(polar(-.44,calf))
  const foot=polar(-1,calf+.09+.77*m.fold)
  const plant=1-ramp(m.launch,side>0?.118:.016,side>0?.41:.308)
  if(plant>0){
    const raised=m.set*(side<0?1:0)
    const target=vec(mix(-.127,-.58,raised)-m.x,.826+raised*.118-m.y,side*.125)
    const angle=Math.atan2(-target.y,-target.x)*plant
    const length=mix(.896,target.clone().sub(hip).length(),plant)
    const release=hip.clone().add(polar(-length,angle))
    release.z=target.z*plant+hip.z*(1-plant)
    const [k,f]=bend(hip,release,vec(Math.sin(angle),-Math.cos(angle),side*.1),.456,.44)
    knee.copy(k);ankle.copy(f)
    foot.copy(polar(1,mix(-.36,-pi+calf+.09,1-plant)))
  }
  // The soles of the feet stay on the timing pad until leg extension.
  const contact=ramp(m.flip,-.27,-.015)*(1-ramp(m.flip,.147,.286))
  if(m.flip>-.27&&m.flip<.364){
    const target=vec(m.x-24.954,-.043,side*.123)
    const [k,f]=bend(hip,ankle.lerp(target,contact),vec(0,-1,side*.13*contact),.456,.44)
    knee.copy(k);ankle.copy(f)
    const upright=ramp(m.flip,-.25,-.025)*(1-ramp(m.flip,.224,.364))
    dir(foot,vec(.02,-1,0),upright)
  }
  return {hip,knee,ankle,foot}
}

export function skeleton(p,t){
  const m=motion(p,t)
  const heading=rot(Y,m.returning?pi:0)
  const trunk=heading.clone().multiply(rot(Z,m.pitch)).multiply(rot(X,m.roll))
  const lower=heading.clone().multiply(rot(Z,m.pitch*ramp(m.launch,0,.4))).multiply(rot(X,m.roll*(1-.63*m.swim)))
  const center=vec(m.x,m.y,m.z)
  const inv=trunk.clone().invert()
  const local=v=>v.sub(vec(m.x,m.y,0)).applyQuaternion(inv)
  const flex=.36*(1-ramp(m.launch,.04,.48))*m.set+.59*ramp(m.flip,-.96,-.48)*(1-ramp(m.flip,-.44,-.06))
  const breathe=m.breath
  const glance=(1-m.set)*Math.sin(t*1.35+p.lane)
  const headRotation=rot(Y,.41*breathe)
    .multiply(rot(Z,-flex+.72*breathe+.16*ramp(m.done,.05,.71)))
    .multiply(rot(X,.22*glance-.53*breathe+.24*ramp(m.done,.52,1.18)))
  const head=vec(.631,.004+.012*m.swim).add(vec(.138,-.012).applyQuaternion(headRotation))
  head.lerp(vec(.762,.034),breathe)
  const limbs=[1,-1].map(side=>{
    const shoulder=vec(.514,.002,side*(p.avatar===4?.198:.186))
    return {side,arm:arm(m,side,shoulder,trunk,local),leg:leg(m,t,side,vec(0,0,side*.092),p)}
  })
  return {m,center,trunk,lower,head,headRotation,limbs}
}
