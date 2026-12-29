import { Vector3,Quaternion } from 'three'
import { bodyWave, spineOffset } from './body-wave.js'
import { rearAnkle,rearPitch } from './kick-plate.js'
import { motion,ramp,mix,track,footRelease,backRelease,openTurnRelease } from './race.js'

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
function loop(keys){
  return [[keys.at(-1)[0]-1,...keys.at(-1).slice(1)],...keys,[1,...keys[0].slice(1)],[1+keys[1][0],...keys[1].slice(1)]]
}
// Shorten the extension ahead of the catch, keep pressure through the
// push and pass the recovering hand over the shoulder a little later.
const sprintCycle=loop([
  [0,1,-.10,.01, .98,-.25,-.08],
  [.055,.96,-.21,.19, .81,-.56,-.18],
  [.165,.36,-.71,.49, -.09,-.94,-.32],
  [.265,-.21,-.85,.44, -.45,-.81,-.27],
  [.36,-.81,-.45,.29, -.79,-.56,-.19],
  [.44,-1,-.14,.14, -.98,-.21,-.11],
  [.515,-.92,.31,.39, -.92,-.27,.09],
  [.61,-.54,.72,.56, -.62,-.68,.22],
  [.70,.04,.79,.64, -.18,-.93,.11],
  [.79,.64,.49,.59, .46,-.84,-.12],
  [.89,.94,.13,.32, .91,-.37,-.31],
  [.955,1,-.02,.08, 1,-.21,-.11],
])
const strokes={
  freestyle:loop(cycle),
  // Butterfly has a simultaneous Y-shaped catch, inward press, then
  // a low, wide recovery. The elbows clear before the wrists.
  butterfly:loop([
    [0,1,-.04,.04, 1,-.12,-.07],
    [.105,.94,-.09,.32, .91,-.36,.21],
    [.19,.76,-.22,.62, .43,-.84,-.32],
    [.275,.17,-.41,.89, -.03,-.74,-.70],
    [.355,-.47,-.54,.64, -.45,-.48,-.77],
    [.44,-.92,-.10,.28, -.84,-.38,-.24],
    [.51,-.94,.37,.22, -.97,.08,-.13],
    [.57,-.84,.49,.47, -.90,.04,.39],
    [.665,-.43,.44,.79, -.58,.04,.79],
    [.74,.09,.42,.90, -.08,.03,.97],
    [.83,.68,.32,.67, .60,.05,.79],
    [.92,.95,.14,.23, .95,-.04,.29],
  ]),
  // Supine frame. A flexed elbow under water, straight return above it.
  backstroke:loop([
    [0,1,.04,.05, 1,.12,.02],
    [.09,.93,.14,.36, .86,.45,.28],
    [.18,.47,.12,.9, .18,.95,.21],
    [.285,-.13,.14,.98, -.84,.52,-.04],
    [.385,-.68,.22,.71, -.87,.34,-.5],
    [.46,-.97,.18,.17, -.95,.25,-.13],
    [.51,-1,0,.09, -1,-.06,.04],
    [.62,-.80,-.60,.09, -.78,-.63,.06],
    [.75,0,-1,.07, .04,-1,.04],
    [.88,.79,-.61,.05, .82,-.58,.03],
    [.96,.98,-.18,.03, .99,-.14,.02],
  ]),
  breaststroke:loop([
    [0,1,-.03,-.16, 1,-.05,-.35],
    [.105,.99,-.05,.08, .96,-.13,.27],
    [.225,.78,-.19,.61, .71,-.54,.45],
    [.31,.37,-.31,.86, .28,-.89,-.33],
    [.385,.05,-.47,.88, .3,-.56,-.88],
    [.455,-.03,-.73,.54, .52,-.32,-.86],
    [.53,.08,-.87,.13, .77,.16,-.62],
    [.61,.65,-.65,-.14, .98,.12,-.32],
    [.725,.98,-.17,-.15, 1,-.08,-.35],
    [.82,1,-.03,-.16, 1,-.05,-.35],
  ]),
}

// Analytic two-link IK keeps hands and feet planted on the block and the wall.
export function bend(origin,target,pole,a,b){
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

// Hold the finishing arm at the hip while the other completes one
// continuous pull from extension into the somersault.
const rollPull=[
  [-1.52,1,0,.06, 1,.09,.04],[-1.28,.97,-.03,.22, .91,-.36,.1],
  [-1.12,.52,-.36,.76, .12,-.93,-.35],[-.96,-.3,-.74,.56, -.6,-.68,-.32],
  [-.82,-.87,-.39,.17, -.93,-.36,-.12],[-.69,-1,-.12,.038, -1,-.12,.038],
]
const backSweep=[
  [0,.61,-.23,.174],[.075,.68,-.186,.335],[.175,.795,.01,.55],
  [.26,.954,.12,.43],[.34,1.066,.12,.218],[.44,1.09,.025,.048],
]
const turnStroke=[
  [-.67,-.08,-.06,.22,-3.02],[-.56,.04,-.147,.27,-2.41],
  [-.43,.507,-.31,.275,-.76],[-.32,.834,-.247,.228,-.21],
  [-.18,1.061,-.053,.066,.08],[-.07,1.085,0,.027,0],
]
const pullStroke=[
  [0,1.09,0,.025,0],[.21,1,-.15,.36,-.45],[.42,.61,-.45,.38,-1.96],
  [.63,.002,-.207,.144,-2.87],[.78,-.043,-.161,.126,-3.12],
  [.91,.19,-.205,.09,-2.05],[1.06,.476,-.25,.045,-.21],
  [1.24,.861,-.174,.036,.13],[1.53,1.101,-.008,.02,0],
]

// Horizontal distance from the shoulder, wrist elevation in pool space
// and hand pitch. The arms gather under the chin and skim the surface
// even when the coach changes the height of the breath.
const breastReach=[
  [.14,.53,-.115,-.25],[.24,.39,-.17,-.55],[.31,.23,-.21,-.66],
  [.375,.155,-.15,-.24],[.43,.194,-.042,.105],[.48,.252,-.01,.095],
  [.54,.35,.003,.04],[.61,.505,-.014,-.02],[.68,.578,-.082,-.08],
  [.76,.58,-.12,-.04],
]

// Upper arm and forearm directions in pool space. After pulling on
// the lip, lead with high elbows, swing wide and then stack the hands.
const blockArms=[
  [-.04,-.54,-.58,.63, -.32,-.86,-.42],
  [.012,-.69,-.32,.65, -.55,-.75,-.37],
  [.061,-.78,.22,.59, -.64,-.68,-.36],
  [footRelease,-.62,.56,.55, -.57,-.78,-.26],
  [.18,-.26,.55,.79, .04,-.99,.07],
  [.247,.52,.33,.79, .8,-.52,.25],
  [.31,.94,.06,.33, .95,-.22,-.23],
  [.38,.99,-.12,-.12, .91,-.14,-.43],
]

function arm(m,side,shoulder,toWorld,local,size){
  // End the last pull beside the hip for the tuck. At the finish only
  // the lead arm goes through recovery to full extension at the pad.
  const together=m.stroke==='breaststroke'||m.stroke==='butterfly'
  const rollIn=m.stroke==='backstroke'&&m.flip<0&&!m.touch
  const remaining=m.until-(m.touch?.21:rollIn?1.52:.71/(m.entrySpeed??1))
  const stop=rollIn?(side>0?.5:0):m.touch&&(side>0||together)?0:.44
  const secondArm=!together && ((side<0)!==m.mirror)
  const cycleTime=m.clock+(secondArm?.5:0)
  // Predict contact in real time. A gallop must not switch target
  // revolutions mid-pull as the fast and slow halves alternate.
  const forecast=m.steadyClock+(secondArm?.5:0)+remaining*m.tempo+m.finishCycles
  const target=stop+Math.round(forecast-stop)
  const strokeTime=m.padReach!=null||together&&!m.legacy?cycleTime:Math.min(target,cycleTime+(target-forecast)*ramp(remaining,1.8,.05))
  const u=strokeTime-Math.floor(strokeTime)
  const early=m.profile?.id==='sprint' || (m.profile?.id==='gallop' && side===m.settings.side)
  const pose=track(u,early||m.charge===1?sprintCycle:strokes[m.stroke])
  if(!early && m.charge>0 && m.charge<1){
    const fast=track(u,sprintCycle)
    for(let i=0;i<pose.length;i++)pose[i]=mix(pose[i],fast[i],m.charge)
  }
  const lastPull=rollIn && side<0 && m.flip>-1.67?track(m.flip,rollPull):null
  const lineUp=!m.legacy
  const drive=m.blockStart&&m.launch>-.04&&m.launch<.38?track(m.launch,blockArms):null
  function direction(i){
    const stroke=vec(...pose.slice(i,i+3))
    const s=m.settings
    const recovery=ramp(u,.48,.62)*(1-ramp(u,.78,.96))
    if(m.stroke==='freestyle'){
      stroke.y*=1+recovery*(s.elbow/100-1)
      stroke.x+=(100-s.reach)*.022*ramp(u,.16,.28)*(1-ramp(u,.32,.44))
    }else if(m.stroke==='backstroke'&&i===3){
      stroke.x-=(100-s.straight)*.013*recovery
    }else if(m.stroke==='breaststroke'){
      if(stroke.z>0)stroke.z*=s.sweep/100
    }else if(m.stroke==='butterfly')stroke.y*=1+recovery*(s.recovery/100-1)
    // Flex the elbow into an earlier catch, keeping both bone lengths
    // and the reach to the wall independent of fatigue.
    if(i===3&&m.effort&&stroke.x>0){
      const flex=m.effort*stroke.x*ramp(remaining,.6,1.35)
      stroke.y-=.36*flex
      stroke.z+=.24*flex
    }
    stroke.z+=Math.cos(2*pi*u)**4*Math.max(0,stroke.x)*Math.sin(s.entry*pi/180)
    stroke.normalize()
    const line=reach.clone()
    if(lineUp){
      // Guide the upper arms past the ears and converge at the wrists.
      // During entry both hands meet the surface together, then stack.
      // In the supine frame positive local Y points down into the pool.
      const dz=i===0?(.154-Math.abs(shoulder.z))/.322:-.45+.055*m.alignment
      line.set(Math.sqrt(1-dz*dz),side*.036*(1-m.alignment),dz).normalize()
      if(m.armBend)line.applyAxisAngle(Z,m.armBend)
    }else if(i===3)line.set(1,-.01,-.36)
    const blend=remaining<.55?1:m.swim
    const v=line.clone().lerp(stroke,blend)
    v.z+=3*blend*(1-blend)*Math.max(0,-stroke.x)
    v.normalize()
    if(!m.index&&!m.backStart){
      const standing=vec(-1,i===0?.086:-.21,i===0?.23:.012)
      if(drive){
        v.set(...drive.slice(i,i+3)).applyAxisAngle(Z,-m.pitch).normalize()
        dir(v,line,ramp(m.launch,.29,.38))
      }else if(m.launch<.32){
        const lift=ramp(m.launch,-.04,.32)
        v.copy(standing).lerp(line,lift)
        v.y-=.91*Math.sin(pi*lift)
        v.normalize()
      }
    }
    if(!m.touch&&m.flip<0){
      if(rollIn){
        const path=lastPull?vec(...lastPull.slice(i,i+3)):trail
        dir(v,path,ramp(m.flip,-1.67,-1.48))
      }else dir(v,trail,ramp(m.flip,-.84,-.67))
      if(m.flip<0&&m.flip>-.67){
        // Sweep out to the sides rather than passing through the chest.
        const f=ramp(m.flip,-.67,-.07)
        const swing=Math.sin(pi*f)
        v.set(-Math.cos(pi*f),-.12*swing,swing).normalize()
        dir(v,trail,1-ramp(f,0,.2))
        dir(v,line,ramp(f,.7,1))
      }
    }else if(m.touch){
      const touch=side>0||together?vec(1,-.012,-.08):trail
      dir(v,touch,m.padReach??ramp(-m.until,-.32,-.21))
    }
    const arms=m.turn?m.pivot:m.since
    if(m.openTurn&&arms<.81){
      const both=m.previous!=='backstroke'
      const held=side>0||both?vec(1,-.012,-.08):trail
      const f=ramp(arms,0,.81)
      v.copy(held).lerp(line,f)
      v.z+=Math.sin(pi*f)*.9
      v.normalize()
    }
    // A circular backswing loads the legs before takeoff. Angles are in
    // pool space, independent of how far the torso leans forward.
    if(m.exchange && m.launch<.34){
      const [a]=track(m.launch,[
        [-4,-1.69],[-1.28,-1.70],[-.83,-.2],[-.56,1.56],[-.31,2.95],[-.12,3.8],[.06,5.45],[.26,6.17],[.34,6.2]
      ])
      const swing=a-m.pitch-(i===0?0:.18)
      const reach=vec(Math.cos(swing),Math.sin(swing),.14+.24*ramp(m.launch,-.7,-.27)*(1-ramp(m.launch,-.04,.22)))
      v.copy(reach.normalize()).lerp(line,ramp(m.launch,.08,.34)).normalize()
    }
    v.z*=side
    return v
  }
  const upper=direction(0),lower=direction(3)
  let elbow=shoulder.clone().addScaledVector(upper,.322)
  let wrist=elbow.clone().addScaledVector(lower,.282)
  // A bent-elbow scoop keeps the hands close to the head through
  // the somersault. Avoid swinging both arms out to a full wingspan.
  if(!m.legacy && m.flip>-.67 && m.flip<-.07){
    const [x,y,z,angle]=track(m.flip,turnStroke)
    const blend=ramp(m.flip,-.67,-.56)*(1-ramp(m.flip,-.18,-.07))
    const [e,w]=bend(shoulder,wrist.lerp(vec(x,y,side*z),blend),vec(-.66,.25,side*.82),.322,.282)
    elbow=e;wrist=w
    dir(lower,polar(1,angle),blend)
  }
  // Separate hands on the pad, then fold the near elbow beneath the
  // chest while the far hand clears the surface. The change from back
  // to breast begins with one arm still at the hip.
  if(m.openTurn && m.pivot>0 && m.pivot<.92){
    const cross=m.previous==='backstroke'
    const t=m.pivot
    const under=side<0
    const [x,y,z]=track(t,under?[
      [0,cross?-.05:1.10,0,.15],[.19,cross?.21:.73,-.23,.29],
      [.36,.58,-.26,.24],[.57,.96,-.13,.14],[.83,1.09,0,.03],
    ]:[
      [0,1.11,0,.15],[.22,.84,-.015,.34],[.39,.47,cross?.33:-.35,.43],
      [.58,.72,cross?.24:-.17,.42],[.79,1.05,-.05,.14],[.92,1.09,0,.03],
    ])
    const weight=ramp(t,0,.16)*(1-ramp(t,.72,.92))
    ;[elbow,wrist]=bend(shoulder,wrist.lerp(vec(x,y,side*z),weight),vec(-.6,.18,side),.322,.282)
    dir(lower,vec(1,-.04,-side*.12),weight)
  }
  // The underwater breaststroke pull ends at the thighs. On recovery
  // the hands return under the torso and the elbows stay near the ribs.
  if(m.pullout>=0 && m.pullout<1.53){
    const [x,y,z,tilt]=track(m.pullout,pullStroke)
    const blend=ramp(m.pullout,0,.19)*(1-ramp(m.pullout,1.29,1.53))
    const path=vec(x,y,side*z)
    const [e,w]=bend(shoulder,wrist.lerp(path,blend),vec(-.25,.04,side),.322,.282)
    elbow=e;wrist=w
    dir(lower,polar(1,tilt),blend)
  }
  let hand=lower.clone()
  const surface=m.swim*(1-ramp(-m.until,-.58,-.32))
  if(m.stroke==='breaststroke' && surface){
    // Close the hands beneath the chin and thread them forward as one
    // narrow arrow, even on avatars with very different shoulder widths.
    const close=(1-ramp(u,.025,.165)+ramp(u,.32,.475))*surface
    const inside=side*wrist.z
    const dest=wrist.clone()
    dest.z=side*mix(Math.max(.05,inside),.052,close)
    const forward=ramp(u,.31,.485)*(1-ramp(u,.72,.92))
    dir(hand,vec(1,.15*forward,-side*.035),close)
    const guide=m.legacy?0:surface*ramp(u,.14,.275)*(1-ramp(u,.64,.76))
    const pole=elbow.clone().sub(shoulder)
    if(guide){
      const [ahead,height,angle]=track(u,breastReach)
      const level=v=>v.applyAxisAngle(Z,-m.pitch)
      const contact=vec(shoulder.x*Math.cos(m.pitch)+ahead,(height-m.y)/size,dest.z)
      dest.lerp(level(contact),guide)
      pole.lerp(level(vec(-.4,.15-.46*forward,side*(1-.63*forward))),guide)
      dir(hand,level(vec(Math.cos(angle),Math.sin(angle),-side*.035)),guide)
    }
    ;[elbow,wrist]=bend(shoulder,dest,pole,.322,.282)
  }
  if(m.stroke==='freestyle')hand.y-=m.swim*.36*Math.sin(pi*ramp(u,.54,.88))
  if(m.stroke==='butterfly')hand.y-=surface*.16*Math.sin(pi*ramp(u,.5,.95))
  if(lineUp){
    const push=m.index?(m.openTurn?ramp(m.turn?m.pivot:m.since,.55,.92):1):ramp(m.launch,.2,.39)
    // On the outbound length flip is negative all the way from the
    // block. Only release the hand stack at the approach to the wall.
    const extension=push*(1-m.swim)*(1-ramp(-m.until,-1.15,-.71))
    const phase=m.pullout
    const hold=phase===undefined?1:1-ramp(phase,0,.2)+ramp(phase,1.29,1.53)
    const fingers=vec(1,0,-side*.12*(1-m.alignment))
    if(m.armBend)fingers.applyAxisAngle(Z,m.armBend)
    dir(hand,fingers,extension*hold)
  }
  hand.normalize()
  const block=(m.exchange||m.backStart?0:m.set)*(m.blockStart?1-ramp(m.launch,-.04,.04):1-ramp(m.launch,.015,.29))
  if(m.backStart&&m.launch<.44){
    const [x,y,z]=track(m.launch,backSweep)
    const target=local(vec(.082,.22,-side*.174))
    target.lerp(vec(x,y,side*z),ramp(m.launch,0,.106))
    target.lerp(wrist,ramp(m.launch,.29,.44))
    ;[elbow,wrist]=bend(shoulder,target,vec(-.9,.35,side),.322,.282)
    const grip=vec(0,-1).applyQuaternion(toWorld.clone().invert())
    dir(grip,vec(.54,.42,side*.72),ramp(m.launch,.01,.19))
    dir(hand,grip,1-ramp(m.launch,.19,.4))
  }
  if(block>0){
    const target=local(m.blockStart?vec(.024,.813,side*.236):vec(.012,.825,side*.245))
    const [e,w]=bend(shoulder,target,vec(-.9,.35,side),.322,.282)
    elbow.lerp(e,block);wrist.lerp(w,block)
    hand.lerp(vec(0,-1).applyQuaternion(toWorld.clone().invert()),block).normalize()
  }
  // Absorb forward momentum at the wall. The lead hand stays in contact
  // as the shoulder moves on and the swimmer comes upright.
  const grip=side>0 ? ramp(m.done,0,.38) : ramp(m.done,.08,.56)
  if(grip){
    const target=local(vec(m.x+m.dir*(m.gap-.166),.047,-m.dir*side*.252))
    const [e,w]=bend(shoulder,target,vec(-.63,0,side),.322,.282)
    elbow.lerp(e,grip);wrist.lerp(w,grip)
    dir(hand,vec(.02,-1,0),grip)
  }
  if(((side>0||together)&&m.done>=0)||grip>.82){
    const towardWall=vec(m.dir).applyQuaternion(toWorld.clone().invert())
    const target=wrist.clone().addScaledVector(towardWall,m.gap-.19*hand.dot(towardWall)-wrist.dot(towardWall))
    const [e,w]=bend(shoulder,target,vec(-.63,0,side),.322,.282)
    const lock=side>0||together?1:ramp(grip,.82,1)
    elbow.lerp(e,lock);wrist.lerp(w,lock)
  }
  // Blending IK into a free stroke must not shorten either bone.
  if(block>0||grip>0){
    ;[elbow,wrist]=bend(shoulder,wrist,elbow.clone().sub(shoulder),.322,.282)
  }
  // Open turns start with a hand touch. Flex the elbow as the hips
  // approach the pad, then let go as the torso pivots above the legs.
  if(m.openTurn&&(m.turn?m.pivot:m.since)<.8||m.done>=0){
    const turning=m.done<0
    const normal=vec(turning?-m.dir:m.dir).applyQuaternion(toWorld.clone().invert())
    const reach=(turning?m.distance:m.gap)-Math.max(0,.19*hand.dot(normal))
    const overlap=wrist.dot(normal)-reach
    if(overlap>0){
      ;[elbow,wrist]=bend(shoulder,wrist.addScaledVector(normal,-overlap),elbow.clone().sub(shoulder),.322,.282)
    }
  }
  // Twist the hand during backstroke recovery. The little-finger edge
  // leads the entry, and the thumb exits beside the thigh.
  // Roll around the middle finger as the hands part. Return to the
  // normal palm before the catch without moving the wrist or fingertips.
  const opening=m.stroke==='breaststroke'?ramp(u,0,.065)*(1-ramp(u,.145,.235)):0
  const twist=-side*surface*pi*(m.stroke==='backstroke'?.48*Math.cos(2*pi*u):.34*opening)
  return {shoulder,elbow,wrist,hand,twist,tip:wrist.clone().addScaledVector(hand,.19)}
}

// Thigh and shin pitch, knee and ankle opening, foot turnout and flex.
// During recovery the heel rises behind the body. The feet open before
// the propulsive sweep and meet again underneath the hips.
const whip=loop([
  [0,.025,.02,-.05,-.06,0,.03],
  [.24,.035,-.065,-.04,-.05,0,.03],
  [.38,.18,-.56,.022,.03,.08,.08],
  [.49,.435,-1.075,.09,.16,.38,.87],
  [.55,.55,-1.18,.13,.34,.80,1.26],
  [.625,.45,-.88,.16,.58,.96,1.18],
  [.705,.21,-.37,.13,.49,.59,.65],
  [.775,.065,-.045,.025,.12,.19,.28],
  [.85,.025,.02,-.05,-.06,0,.03],
])
function breastLeg(knee,ankle,foot,m,hip,side){
  const pull=m.legPull??m.pullout
  const recovery=pull>=0 && pull<1.6?ramp(pull,.78,1.04)*(1-ramp(pull,1.39,1.6)):0
  const blend=Math.max(recovery,m.swim)
  if(!blend)return
  const cycle=recovery>m.swim?.24+(pull-.78)*.73:m.kickClock
  const [upper,lower,kneeOut,shinOut,turn,flex]=track(cycle-Math.floor(cycle),whip)
  const {heels,feet,legs}=m.settings
  // Keep the knees closer to the streamline during the pullout only.
  const compact=recovery>m.swim&&m.underwater?1.12-.24*m.underwater.u:1
  const thigh=polar(-.456,upper*compact).applyAxisAngle(Y,side*kneeOut*compact)
  const bend=lower*(1+(heels-100)*.006)*(recovery>m.swim?1:.87)
  const shin=polar(-.44,bend).applyAxisAngle(Y,side*shinOut*legs/100)
  const toes=polar(-1,bend+flex).applyAxisAngle(Y,side*Math.min(pi/2,turn*feet/25))
  const next=ankle.sub(knee)
  knee.sub(hip).lerp(thigh,blend).setLength(.456).add(hip)
  next.lerp(shin,blend).setLength(.44).add(knee)
  dir(foot,toes,blend)
}

// The planted feet and the bent lower body share the same frame.
function pelvicPitch(m,size){
  if(m.backLevel!=null){
    const t=m.launch
    const bend=(.49+1.35*m.armBend)+(m.settings.backArch*m.backLevel-16)*pi/180*ramp(t,.273,.431)
    let flight=m.pitch*ramp(t,0,.4)+bend*m.arch
    const radius=1.085 // thigh + shin + pointed foot, with a .09 rad ankle angle
    // On shallow starts let the legs clear the surface before completing
    // the arch. The knee and ankle are still constrained at wall release.
    if(t>backRelease&&t<.62){
      const clearance=Math.asin(Math.min(1,(m.y-.045)/radius))+.016
      flight=mix(flight,Math.min(flight,clearance),ramp(t,backRelease,.35)*(1-ramp(t,.5,.62)))
    }
    const follow=ramp(t,.76,1.01)*(1-ramp(t,1.24,1.5))
    if(!follow)return flight
    // Keep the trailing legs straight. As the hips submerge, rotate them
    // towards the entry left by the hands. The toes descend through it
    // before the first kick. Work in body lengths around the water plane.
    const y=m.y*mix(1,1/size,ramp(t,.85,1.24))
    const remaining=m.footTarget-m.distance+Math.sqrt(Math.max(0,radius*radius-y*y))
    const height=.57*Math.tanh(remaining*1.14)
    const pitch=Math.asin(Math.max(-1,Math.min(1,(y-height)/radius)))+.016
    return mix(flight,pitch,follow)
  }
  // The chest starts levelling under water before the feet follow
  // the hands through the surface.
  const entry=m.blockStart?.52*ramp(m.launch,.91,1.16)*(1-ramp(m.launch,1.16,1.51)):
    m.backStart&&!m.legacy?.36*ramp(m.launch,.83,1.14)*(1-ramp(m.launch,1.14,1.48)):0
  return m.pitch*ramp(m.launch,0,.4)+.14*m.curl+.49*m.arch-entry
    +m.armBend*1.35*m.arch
    -.65*m.insweep*m.settings.lift/100-.82*m.flyLift
}

// Rotate each segment about its proximal joint after its own foot has
// left the block. The rear leg leads, then the heel follows the thigh.
// Everything is a function of launch time so seeking works in reverse.
function flightLeg({launch:t,sweep,settings},front,hip,knee,ankle,foot){
  if(!sweep||!settings.legSweep||t<=(front?footRelease:.022)||t>=.55)return
  const u=sweep*settings.legSweep/22
  const gather=settings.legGather*.001*ramp(sweep,.45,1)
  const rear=ramp(t,.03,.203)*(1-ramp(t,.224,.55-gather))
  const late=ramp(t,footRelease,.225)*(1-ramp(t,.233,.45-gather))
  const heel=ramp(t,.058,.232)*(1-ramp(t,.232,.428-gather))
  const thigh=u*(front?.085*late:-22*pi/180*rear)
  const calf=thigh+u*(front?.055*late:-.20*heel)
  ankle.sub(knee).applyAxisAngle(Z,calf)
  knee.sub(hip).applyAxisAngle(Z,thigh).add(hip)
  ankle.add(knee)
  foot.applyAxisAngle(Z,calf)
  const point=Math.min(1,u)*(front?ramp(t,footRelease,.225):ramp(t,.022,.148))*(1-ramp(t,.37,.55-gather))
  const line=ankle.clone().sub(knee).applyAxisAngle(Z,.065)
  const angle=Math.atan2(foot.x*line.y-foot.y*line.x,foot.x*line.x+foot.y*line.y)
  foot.applyAxisAngle(Z,point*angle)
}

function leg(m,side,hip,wave,size){
  const fly=m.stroke==='butterfly',breast=m.stroke==='breaststroke'
  const s=m.settings
  const kicks=fly&&m.legacy?1.32*mix(s.kickOne,s.kickTwo,.5-.5*Math.cos(2*pi*m.clock)):0
  const flutter=m.padReach!=null&&!fly&&!breast
  const beat=(fly?kicks:breast?0:side*s.legs)*(flutter?1:m.swim)/100
  // Three even left/right pairs per cycle, independent of gallop
  // asymmetry but following the final acceleration.
  const a=(fly?4:6)*pi*m.kickClock
  // After the two-hand touch, lead with the knees, heels folded under
  // the seat. Keep the legs compact until the soles swing to the wall.
  const tuck=m.openTurn?ramp(m.pivot,.018,.34)*(1-ramp(m.pivot,.52,.78))*s.tuck/100:0
  const thigh=1.3*m.fold+1.24*tuck+1.12*m.curl+.17*beat*Math.sin(a)+
    (m.legacy?m.dolphin*.24*Math.sin(m.pulse-.82):wave?.thigh??0)
  const calf=-.83*m.fold+.75*tuck+.58*m.curl+beat*Math.sin(a-1)*.186-.035*Math.abs(beat)+
    (m.legacy?m.dolphin*(.39*Math.sin(m.pulse-1.6)-.11):wave?.calf??0)
  const knee=hip.clone().add(polar(-.456,thigh))
  const ankle=knee.clone().add(polar(-.44,calf))
  const foot=polar(-1,calf+.09+.77*m.fold+(wave?.ankle??0))
  if(breast)breastLeg(knee,ankle,foot,m,hip,side)
  if(fly&&!m.legacy){
    const close=m.swim+m.dolphin
    ankle.sub(knee).applyAxisAngle(Y,-side*.092*close).add(knee)
  }
  const plant=m.backStart?1-ramp(m.launch,backRelease,m.backLevel==null?.48:.40):
    m.blockStart?1-ramp(m.launch,side>0?footRelease:.016,side>0?.365:.156):
    1-ramp(m.launch,side>0?footRelease:.016,side>0?.41:.308)
  if(m.backStart&&plant>0){
    const angle=pelvicPitch(m,size)
    const target=vec(.053-m.x,-.32-m.y,-side*.12).applyAxisAngle(Z,-angle).applyAxisAngle(X,pi)
    ankle.lerp(target,plant)
    // Ease through the last centimetre of knee extension after release.
    if(m.backLevel!=null&&plant<1&&m.launch<.3){
      const d=hip.distanceTo(ankle)
      if(d>.886)ankle.sub(hip).setLength(.896-.01*Math.exp(-100*(d-.886))).add(hip)
    }
    // In the supine frame negative Y brings the knees up towards the chest.
    const [k,f]=bend(hip,ankle,vec(.12,m.backLevel==null?1:-1,side*.29),.456,.44)
    knee.copy(k);ankle.copy(f)
    if(m.backLevel==null)dir(foot,vec(.03,-1,0).applyAxisAngle(Z,angle),plant)
    else foot.copy(polar(1,mix(-pi+.09,angle-Math.atan2(1,.03),plant)))
  }else if(plant>0){
    const raised=m.set*(side<0?1:0)
    // Both the block and the foot angle are fixed in pool coordinates
    // even while the pelvis is rotating through the push.
    const pitch=pelvicPitch(m,size)
    // Let the toes clear the front lip before pointing the foot in flight.
    const wedge=m.blockStart&&side<0?rearAnkle(size):null
    const lift=side>0?.11*ramp(m.launch,footRelease,.204)*(1-ramp(m.launch,.204,.33)):
      wedge?.038*ramp(m.launch,.016,.052)*(1-ramp(m.launch,.052,.15)):0
    const step=wedge?.13*Math.sin(pi*raised):0
    // The front heel rests low in the set position. Roll onto the
    // toes as the elbows flex, keeping the toe on the same spot.
    const rock=m.blockStart&&side>0?m.set*(1-ramp(m.launch,-.15,-.082)):0
    const sole=wedge?mix(-.36,rearPitch,raised):-.36+.14*rock
    const dx=rock?.18*(Math.cos(-.36)-Math.cos(sole)):0
    const dy=rock?.18*(Math.sin(-.36)-Math.sin(sole)):0
    const target=vec(mix(-.127+dx,wedge?.x??-.58,raised)-m.distance,
      mix(.809+dy,wedge?.y??.944,raised)+lift+step-m.y,side*.125)
      .applyAxisAngle(Z,-pitch)
    const angle=Math.atan2(-target.y,-target.x)*plant
    let distance=Math.hypot(target.x,target.y)
    // Ease the trailing knee into extension after the rear foot leaves
    // the wedge. A hard reach limit snaps a nearly straight IK chain.
    if(m.blockStart&&plant<1){
      if(side>0)distance=Math.min(.891,distance)
      else distance=Math.min(distance,.894)-.02*Math.max(0,1-Math.abs(distance-.894)/.08)**2
    }
    const length=mix(.896,distance,plant)
    const release=hip.clone().add(polar(-length,angle))
    release.z=target.z*plant+hip.z*(1-plant)
    const [k,f]=bend(hip,release,vec(Math.sin(angle),-Math.cos(angle),side*.1),.456,.44)
    knee.copy(k);ankle.copy(f)
    foot.copy(polar(1,mix(sole-pitch,-pi+calf+.09,1-plant)))
  }
  if(m.blockStart)flightLeg(m,side>0,hip,knee,ankle,foot)
  // The soles of the feet stay on the timing pad until leg extension.
  const contact=ramp(m.flip,-.27,-.015)*(1-ramp(m.flip,.147,.286))
  if(m.flip>-.27&&m.flip<.364&&(!m.turn||m.flip<0)){
    const target=vec(.046-(m.flip<0?m.gap:m.distance),-.043,side*.123)
    const [k,f]=bend(hip,ankle.lerp(target,contact),vec(0,-1,side*.13*contact),.456,.44)
    knee.copy(k);ankle.copy(f)
    const upright=ramp(m.flip,-.25,-.025)*(1-ramp(m.flip,.224,.364))
    dir(foot,vec(.02,-1,0),upright)
  }
  const driving=m.turn&&m.since<m.turn.release+.16
  if(driving&&(!m.openTurn||m.pivot>.43)||!m.turn&&m.openTurn&&m.pivot>.43&&m.since<openTurnRelease){
    const flip=driving&&!m.openTurn
    const u=driving?(flip?1:ramp(m.pivot,.43,.625))*(1-ramp(m.since,m.turn.release,m.turn.release+.16)):
      ramp(m.pivot,.43,.64)*(1-ramp(m.since,.68,openTurnRelease))
    const local=v=>v.applyAxisAngle(Z,-m.pitch).applyAxisAngle(X,-m.roll)
    // Keep each ankle on its side of the pelvis as the body rolls.
    // Once the feet arrive, solve the wall plane for the local reach.
    const normal=local(vec(1))
    const z=side*(flip?.123:.115)
    const y=flip?-.043*(1-ramp(m.since,0,m.turn.release)):0
    const sole=flip?.046:.055
    const target=vec((sole-m.distance-z*normal.z-y*normal.y)/Math.max(.83,normal.x),y,z)
    const [k,f]=bend(hip,target,vec(0,-1,side*(flip?.13:.12)),.456,.44)
    ankle.sub(knee).lerp(f.sub(k),u).setLength(.44)
    knee.lerp(k,u).sub(hip).setLength(.456).add(hip)
    ankle.add(knee)
    dir(foot,local(vec(flip?.02:.015,flip||m.stroke==='backstroke'?1:-1)),u)
    // Dorsiflex early if the toes get to the pad before the heels.
    const clearance=m.distance+ankle.dot(normal)
    const forward=foot.dot(normal)
    if(clearance+.19*forward<0){
      const limit=-clearance/.19
      foot.addScaledVector(normal,-forward).setLength(Math.sqrt(1-limit*limit)).addScaledVector(normal,limit)
    }
  }
  return {hip,knee,ankle,foot}
}

function rotatingHips(m){
  // The pelvis follows the shoulder a little later and through a smaller arc.
  return -(1-m.rollingIn)*m.swim*m.profile.roll*.54*m.settings.rotation*m.settings.hipRoll/10000*Math.cos((m.clock-.17)*2*pi)
}

export function skeleton(p,t){
  const m=motion(p,t)
  const heading=rot(Y,m.returning?pi:0)
  const trunk=heading.clone().multiply(rot(Z,m.pitch-.19*m.curl)).multiply(rot(X,m.roll))
  const baseRoll=m.stroke==='backstroke'?-pi:0
  const hips=m.stroke==='backstroke'&&!m.legacy?
    m.roll-m.backRoll+rotatingHips(m):
    m.roll-(m.roll-baseRoll)*(m.profile?.hipDamping??.63)*m.swim
  const lower=heading.clone().multiply(rot(Z,pelvicPitch(m,p.size))).multiply(rot(X,hips))
  const wave=bodyWave(m)
  const center=vec(m.x,m.y,m.z)
  if(wave)center.addScaledVector(vec(0,1).applyQuaternion(trunk),wave.hip*p.size)
  const inv=trunk.clone().invert()
  const local=v=>v.sub(vec(m.x,m.y,0)).applyQuaternion(inv)
  const sight=m.blockStart?ramp(m.launch,-.123,.091)*(1-ramp(m.launch,.12,.325)):0
  const chin=m.blockStart?mix(.23,.36,ramp(m.launch,-.15,.04)):.36
  const flex=-.19*m.arch+(m.exchange?-.15-.14*m.set:m.backStart?-.27:chin*m.set)*(1-ramp(m.launch,.04,.48))-sight+.59*ramp(m.flip,-.96,-.48)*(1-ramp(m.flip,-.44,-.06))
  const crawl=!m.legacy && m.stroke==='freestyle'
  const breathe=crawl?0:m.breath
  const glance=(1-m.set)*Math.sin(t*1.35+p.lane)
  const lateral=m.stroke==='freestyle'?breathe:0
  // The head is a child of the torso. Counter its shoulder roll to keep
  // the gaze down, following part of the roll on the breathing stroke.
  const headRoll=crawl?.22*glance*(1-ramp(m.launch,-1,0))-m.lateral-m.crawlRoll*(1-.45*m.breath)
    :.22*glance-.53*lateral
  const fly=m.stroke==='butterfly'&&!m.legacy
  const neck=fly?.71:m.stroke==='butterfly'?.36:m.stroke==='breaststroke'?(m.legacy?.81:.22):.72
  const headRotation=rot(X,-m.backRoll).multiply(rot(Y,.41*lateral))
    .multiply(rot(Z,-flex+m.settings.chin*m.swim*pi/180+neck*breathe+.16*ramp(m.done,.05,.71)))
    .multiply(rot(X,headRoll+.24*ramp(m.done,.52,1.18)))
  const head=vec(.631,.004+.012*m.swim).applyAxisAngle(X,-m.backRoll).add(vec(.138,-.012).applyQuaternion(headRotation))
  head.lerp(fly?vec(.74,.055):vec(.762,.034),breathe)
  if(crawl && m.breath){
    // Roll into the trough beside the lead arm without lifting the
    // trunk. A flatter distance stroke needs slightly more clearance.
    const lift=(.055-m.profile.incline)*m.breath
    head.addScaledVector(vec(0,1).applyQuaternion(inv),lift)
  }
  head.y+=spineOffset(wave,.631)
  if(!m.backStart && !m.index)head.x+=.043*(1-m.set)
  const shoulderY=.002*(1-m.alignment)+spineOffset(wave,.514)
  const limbs=[1,-1].map(side=>{
    const shoulder=vec(.514,shoulderY,side*p.shoulder)
    return {side,arm:arm(m,side,shoulder,trunk,local,p.size),leg:leg(m,side,vec(0,0,side*.092),wave,p.size)}
  })
  // Scale around the contact plane, not the hip. The block, soles and
  // reaching hand then stay planted even on XS and XL swimmers.
  const scale=p.size
  let origin=m.distance*(1-ramp(m.distance,1.4,4))
  if((m.blockStart||m.backStart)&&!m.legacy&&m.launch<1.9){
    // Transfer the scaling pivot from the starting edge to the entry
    // point, so tall swimmers do not leave their feet behind.
    const flight=ramp(m.launch,m.backStart?backRelease:.16,.54)
    origin=mix(origin,m.distance-(m.backStart?2.85:3.47),flight*(1-ramp(m.launch,1.22,1.9)))
    center.y+=(scale-1)*(m.y-(m.backStart?0:.74*(1-flight)))*(1-ramp(m.launch,.85,1.24))
  }else center.y+=(scale-1)*(m.y-(m.backStart?0:.74))*(1-ramp(m.launch,m.backStart?backRelease:.16,.78))
  center.x+=(scale-1)*m.dir*(origin-m.gap*(1-ramp(m.gap,1.4,4)))
  return {m,center,trunk,lower,head,headRotation,limbs,scale,wave}
}

// Find both water contacts once per start, including the actual avatar
// size and the coach's entry angle. Replays can seek directly to either.
export function blockContacts(p){
  const wall=p.strokes[0]==='backstroke'
  if(p.exchange||p.legacyMotion)return null
  function crossing(feet){
    let low=p.reaction+(wall?(feet?.42:.15):.35),high=p.reaction+1.5
    let x
    for(let i=0;i<12;i++){
      const time=(low+high)*.5
      const {limbs,trunk,lower,center,scale}=skeleton(p,time)
      const {arm,leg}=limbs[0]
      const point=feet?leg.ankle.clone().addScaledVector(leg.foot,.19):arm.tip.clone()
      point.applyQuaternion(feet?lower:trunk).multiplyScalar(scale).add(center)
      if(point.y>0)low=time
      else {high=time;x=point.x}
    }
    return {time:high,since:high-p.reaction,x}
  }
  return {hands:crossing(false),feet:crossing(true)}
}
