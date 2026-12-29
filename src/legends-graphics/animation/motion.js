import { collarGoggles } from '../../../shared/legends-outfit.js'
import { handPose, indexOffset } from './hand.js'
import { partAmount, partScales, proportions } from '../proportions.js'
import { baseBuild } from '../nova/build.js'

// Author in the cover illustration's coordinates. Angles start at the hanging
// arm and increase outwards on each side. Each clip returns to the swimmer's own stance.
// time, upper arm, forearm, hand, finger spread, fist, torso shift, rise, head tilt
const rest = [0,36,-36,-82,0,0,0,0,0]
const end = [1,...rest.slice(1)]
export const fps = 60
export const clips = {
  idle: {
    title:'Grundpose', detail:'Andning och blinkningar', seconds:4, preview:.38, blinks:[.28,.82],
    keys:[rest,[.42,36,-36,-82,0,0,6,6,2],[.76,36,-36,-82,0,0,1,1,-1],end],
  },
  glasses: {
    title:'Justera', detail:'Glasögon, mössa eller hår', seconds:3, preview:.48, blinks:[.22,.55],
    keys:[rest,[.12,36,-36,-82,0,0,-4,-4,1],[.38,36,-36,-82,0,0,-10,1,3],
      [.49,36,-36,-82,0,0,-8,4,2],[.62,36,-36,-82,0,0,-9,2,3],end],
  },
  wave: {
    title:'Hälsning', detail:'Vinkning med öppen hand', seconds:3, preview:.41, blinks:[.09,.74],
    keys:[rest,[.1,30,-15,-47,.2,0,-6,-5,2],[.2,38,61,38,.44,0,-10,0,4],
      [.32,66,164,172,1,0,-18,6,6],[.42,70,181,194,1,0,-20,8,7],
      [.52,65,161,149,1,0,-16,7,5],[.62,68,181,193,1,0,-18,6,6],
      [.71,61,158,158,.9,0,-14,5,4],[.86,32,31,43,.35,0,3,-4,-1],end],
  },
  cheer: {
    title:'Firande', detail:'Två snabba segergester', seconds:3, preview:.34, blinks:[.14,.47,.86],
    keys:[rest,[.09,26,-14,-44,.12,.6,1,-7,2],[.15,32,65,57,0,1,8,-17,4],
      [.22,79,167,168,0,1,3,-9,3],[.315,161,172,174,0,1,-30,20,-7],
      [.39,153,176,179,0,1,-25,14,-4],[.49,92,181,186,0,1,-6,-8,3],
      [.61,158,176,174,0,1,-26,17,-6],[.71,149,174,177,0,1,-23,10,-4],
      [.81,66,150,149,0,.96,-5,-3,1],[.91,28,21,32,.25,.3,5,-6,2],end],
  },
  streamline: {
    title:'Streamline', detail:'Axlar och raka armar', seconds:5, preview:.5, blinks:[.11,.48,.86],
    keys:[rest,[.09,25,-14,-40,.18,0,1,-6,1],[.17,29,25,11,.3,0,0,-4,2],
      [.26,86,89,80,.12,0,-1,3,4],[.36,161,172,169,0,0,-4,14,7],
      [.43,193,196,192,0,0,-5,19,10],[.61,193,196,192,0,0,-5,17,10],
      [.71,164,170,174,0,0,-3,10,7],[.81,75,81,86,.18,0,0,0,2],
      [.9,24,7,5,.3,0,2,-4,-1],end],
  },
}
// One-shot gestures belong to the avatar card, not the studio's loop menu.
export const reactions={
  flex:{seconds:2.4,preview:.5,blinks:[.12,.78],span:960,mood:'win',
    keys:[rest,[.1,29,-18,-50,0,.7,0,-8,0],[.22,47,146,153,0,1,-2,0,1],
      [.35,78,192,202,0,1,1,9,-3],[.48,86,203,210,0,1,4,14,-6],
      [.58,81,197,208,0,1,1,8,-2],[.68,86,203,210,0,1,-4,14,4],
      [.82,47,146,153,0,.9,1,0,2],[.93,31,-16,-47,.1,.22,0,-5,0],end]},
  tickle:{seconds:1.8,preview:.42,blinks:[.2,.42,.63,.79],span:810,mood:'win',
    keys:[rest,[.11,33,-29,-70,0,0,-17,-12,7],[.2,38,-30,-70,0,0,24,14,-9],
      [.31,34,-34,-76,0,0,-19,-10,7],[.42,35,-27,-69,0,0,19,17,-8],
      [.52,34,-35,-81,0,0,-15,-9,5],[.63,36,-26,-68,0,0,12,16,-7],
      [.71,30,-32,-77,0,0,-17,-7,4],[.79,37,-31,-80,0,0,14,9,-4],end]},
  snack:{seconds:2.6,preview:.62,blinks:[.29,.49,.68,.8],span:766,mood:'win',
    keys:[rest,[.18,36,-36,-82,0,0,10,8,-5],[.28,36,-36,-82,0,0,14,-14,3],
      [.41,36,-36,-82,0,0,3,7,-4],[.69,36,-36,-82,0,0,-7,1,4],
      [.81,36,-36,-82,0,0,-3,15,-6],[.9,36,-36,-82,0,0,0,-4,3],end]},
  grumpy:{seconds:3.6,preview:.5,blinks:[.34,.83],span:766,mood:'grumpy',
    keys:[rest,[.18,36,-36,-82,0,0,-9,-11,6],[.33,36,-36,-82,0,0,12,-7,-7],
      [.45,36,-36,-82,0,0,-10,-14,6],[.64,36,-36,-82,0,0,-10,-16,7],end]},
}
const rad = Math.PI/180
const clamp = x => Math.min(1,Math.max(0,x))
const mix = (a,b,t) => a+(b-a)*t
const ease = t => t*t*(3-2*t)

// Cubic Hermite with limited slopes. Stop at local extrema, carry velocity
// through the intermediate drawings and don't overshoot a straight elbow.
function sample(keys,t) {
  const i = keys.findIndex(k=>k[0]>=t)
  if (i<=0) return keys[0]
  const a=keys[i-1], b=keys[i], span=b[0]-a[0], u=(t-a[0])/span
  function tangent(j,col) {
    if(j===0 || j===keys.length-1)return 0
    const l=keys[j-1],m=keys[j],r=keys[j+1]
    const before=(m[col]-l[col])/(m[0]-l[0]),after=(r[col]-m[col])/(r[0]-m[0])
    return before*after>0 ? 2*before*after/(before+after) : 0
  }
  return a.map((v,col)=>mix(v,b[col],ease(u))+
    span*u*(1-u)*((1-u)*tangent(i-1,col)-u*tangent(i,col)))
}

function joint(from,side,angle,len) {
  return {x:from.x+side*Math.sin(angle)*len,y:from.y+Math.cos(angle)*len}
}

// Rib cage, left/right shoulder offsets (the artwork is in three-quarter
// view), upper arm and forearm, then two rest targets
// (wrist x/y, optional palm angle). Omit the angle for a free hand.
// The last two anchors are on the upper outer rim, on the eyes and on
// the forehead respectively, in the illustration's 1024 px space.
export const rigs=[
  {neck:[496,268],chest:[488,386],span:[115,145],armWidth:.87,lengths:[184,179],hands:[[380,648,-80],[698,789]],eyes:[483,168],brow:[484,102]},
  {neck:[498,207],chest:[510,332],span:[120,120],armWidth:1,lengths:[183,169],hands:[[337,617,-82],[639,617,-82]],eyes:[516,106],brow:[506,43]},
  {neck:[506,201],chest:[505,340],span:[135,136],armWidth:.86,lengths:[182,178],hands:[[343,726],[642,611,-76]],eyes:[493,104],brow:[504,48]},
  {neck:[492,202],chest:[504,345],span:[139,143],armWidth:.97,lengths:[200,190],hands:[[371,619,-69],[640,615,-72]],eyes:[470,100],brow:[475,38]},
  {neck:[510,220],chest:[501,368],span:[171,172],armWidth:1.14,lengths:[211,206],hands:[[247,778],[769,777]],eyes:[539,133],brow:[539,82]},
]

function solve(shoulder,side,hx,hy,l1,l2) {
  const x=(hx-shoulder.x)*side,y=hy-shoulder.y
  const bend=Math.acos(Math.max(-1,Math.min(1,(x*x+y*y-l1*l1-l2*l2)/(2*l1*l2))))
  const a=Math.atan2(x,y)+Math.atan2(l2*Math.sin(bend),l1+l2*Math.cos(bend))
  return [a,a-bend]
}

// The elbow moves towards the camera as the hand approaches the temple.
// Intersect the two bone spheres around the shoulder and wrist, then project
// the preferred elbow direction onto the resulting circle. Keep depth for
// foreshortening the ink and checking true bone lengths.
function reachFace(shoulder,side,wx,wy,l1,l2,t){
  const wrist={x:wx,y:wy,z:t*l1*.82}
  const dx=(wx-shoulder.x)*side,dy=wy-shoulder.y
  const desired=Math.hypot(dx,dy,wrist.z)
  const distance=Math.min(desired,l1+l2)
  const x=dx/desired,y=dy/desired,z=wrist.z/desired
  if(distance<desired){
    wrist.x=shoulder.x+side*x*distance
    wrist.y=shoulder.y+y*distance
    wrist.z=z*distance
  }
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance)
  const radius=Math.sqrt(Math.max(0,l1*l1-along*along))
  const out=1+.2*t, down=t*.85, forward=t*.19
  const dot=x*out+y*down+z*forward
  const ox=out-x*dot,oy=down-y*dot,oz=forward-z*dot
  const r=radius/Math.hypot(ox,oy,oz)
  const elbow={x:shoulder.x+side*(x*along+ox*r),y:shoulder.y+y*along+oy*r,z:z*along+oz*r}
  const angle=(a,b)=>Math.atan2((b.x-a.x)*side,b.y-a.y)
  return {elbow,wrist,a:angle(shoulder,elbow),b:angle(elbow,wrist)}
}

export function poseAt(id,time,build=baseBuild,model={avatar:1},resting=false) {
  const t=clamp(time)
  const clip=clips[id]||reactions[id]
  const rig=rigs[model.avatar]
  const [,upper,lower,palm,spread,fist,dx,rise,angle]=sample(clip.keys,t)
  const breath=t===1?0:Math.sin(t*Math.PI)**2
  // Recovery is the same rig at a lower resting height. Hold the blink
  // longer on exhale and incline the head towards the swimmer's front.
  const tired=resting && id==='idle'
  const exhale=tired?ease(clamp(1-Math.abs(t-.82)/.17)):0
  const blink=tired ? .55+.45*exhale :
    Math.max(...clip.blinks.map(at=>ease(clamp(1-Math.abs(t-at)*clip.seconds/.095))))
  const shape=proportions(model)
  const parts=partScales(model)
  const armDelta=partAmount(model,'arms')
  const armWidth=rig.armWidth*(1+.075*armDelta)
  const arms=build.arms-baseBuild.arms+shape.muscle+.83*armDelta
  const width=build.shoulders-baseBuild.shoulders+shape.shoulder
  const both=id==='streamline'||id==='flex'||id==='tickle'
  const adjusting=id==='glasses'
  const near=adjusting && model.avatar!==1?-1:1
  const touch=adjusting ? ease(clamp((t-.05)/.33))*ease(clamp((.97-t)/.35)) : 0
  // When the goggles hang on the jacket, brush the hair or cap instead.
  const onHead=model.goggles && (!collarGoggles(model) || model.position)
  const nudge=adjusting && onHead && t>.37 && t<.61 ? ease(clamp((t-.37)/.11))*ease(clamp((.61-t)/.12)) : 0
  const facing=model.avatar===1?-1:1
  const offset=tired?{x:facing*(18-6*breath),y:34-18*breath}:{x:dx*near||0,y:0-rise-4*breath}
  const chest={x:rig.chest[0]+offset.x,y:rig.chest[1]+offset.y}
  const stretch=id==='streamline' ? ease(clamp((upper-140)/53)) : 0
  // Rotate around the top of the neck, not around the centre of the face.
  const head={x:rig.neck[0]+offset.x+stretch*7,y:rig.neck[1]+offset.y-3*breath+stretch*13,tilt:angle*rad*near||0}
  const bite=clamp((t-.26)/.48)
  const chew=id==='snack'&&bite>0&&bite<1?Math.sin(bite*Math.PI*4)**2:0
  if(chew)head.y+=chew*8
  if(tired){
    const bow=model.avatar===4?23:13
    head.tilt=facing*(bow-4*breath+4*exhale)*rad
    head.y+=8+4*exhale
  }
  const [l1,l2]=rig.lengths
  function arm(side) {
    const active=both || side===near
    const reach=active ? ease(clamp((upper-45)/142)) : 0
    const raisedSpan=(l1+l2)*.24+26
    const index=side===1?1:0
    const shoulder={
      x:chest.x+side*mix(rig.span[index]+width*15+3*breath,raisedSpan,reach),
      y:chest.y-67*reach+(side===-1&&!both ? 5*ease(clamp((upper-40)/110)) : 0),
    }
    const [hx,hy,restPalm]=rig.hands[index]
    const relaxed=model.avatar===3 && model.suit<2 && !model.design?.clubTop
    const hanging=tired||relaxed||restPalm===undefined
    // Relaxed wrists move with the rib cage. Hands on hips stay anchored.
    const rx=tired||relaxed?shoulder.x+side*((tired?29:64)+14*width+6*breath)-offset.x*.6:
      hx+(hanging ? offset.x*.7+side*width*14 : side*(parts.belly-1)*70)
    const ry=tired||relaxed?shoulder.y+l1+l2:hy+(hanging ? offset.y : 0)
    const [start,finish]=hanging ?
      [Math.atan2(side*(rx-shoulder.x),ry-shoulder.y)+.055,Math.atan2(side*(rx-shoulder.x),ry-shoulder.y)-.055] :
      solve(shoulder,side,rx,ry,l1,l2)
    const free=active ? ease(clamp((lower+36)/40)) : 0
    let a=mix(start,upper*rad,free), b=mix(finish,lower*rad,free)
    // The resting palm trails the forearm slightly towards the thigh.
    const restAngle=hanging?finish*.24+side*.035:restPalm*rad
    let hand=mix(restAngle,palm*rad,free)
    let elbow=joint(shoulder,side,a,l1)
    let wrist=joint(elbow,side,b,l2)
    if(active && touch){
      // A curved approach gives the elbow room to fold before the index
      // finger contacts the outer lens. Follow the head during the push.
      const [tx,ty]=model.goggles && model.position?rig.eyes:rig.brow
      const x=tx-rig.neck[0],y=ty-rig.neck[1]-nudge*8
      const sin=Math.sin(head.tilt),cos=Math.cos(head.tilt)
      const angle=-144*rad-side*head.tilt
      const [px,py]=indexOffset(angle,armWidth,onHead,parts.hands)
      const wx=mix(wrist.x,head.x+x*cos-y*sin-side*px,touch)+side*105*Math.sin(Math.PI*touch)
      const wy=mix(wrist.y,head.y+x*sin+y*cos-py,touch)
      const contact=reachFace(shoulder,side,wx,wy,l1,l2,touch)
      elbow=contact.elbow
      wrist=contact.wrist
      a=contact.a
      b=contact.b
      hand=mix(restAngle,angle,touch)
    }
    const relax=hanging?(1-free)*(active?1-touch:1):0
    const hipGrip=hanging?0:1-free
    const arm={hipGrip,side,shoulder,elbow,wrist,a,b,reach,hand,stretch,relax,width:armWidth,handScale:parts.hands,
      touch:active?touch:0,pinch:active && onHead?touch:0,spread:active?spread:0,fist:active?fist:0}
    const palmPose=handPose(arm)
    // The guide follows the hand centre, shifting to the index at the lens.
    const [,ring,middle,point]=palmPose.fingers
    const lateral=mix((ring[2]+middle[2])/2,point[2],arm.touch)*palmPose.width*arm.width
    const tip=joint(wrist,side,hand,mix(middle[3],point[3],arm.touch)*palmPose.length)
    tip.x+=side*Math.cos(hand)*lateral
    tip.y-=Math.sin(hand)*lateral
    return {...arm,handPose:palmPose,tip}
  }
  return {head,blink,chest,stretch,nudge,offset,arms:[arm(-1),arm(1)],
    ...(id==='snack'&&{snack:t,chew}),...(id==='tickle'&&{laugh:breath*(.6+.4*Math.sin(16*Math.PI*t))}),
    ...(id==='grumpy'&&{pout:Math.min(1,t*12,(1-t)*6)}),
    build:{arms,width,
    thighs:build.thighs-baseBuild.thighs+shape.muscle+1.6*partAmount(model,'thighs'),calves:build.calves-baseBuild.calves+shape.muscle}}
}
