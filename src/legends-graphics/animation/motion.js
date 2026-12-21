import { baseBuild } from '../nova/build.js'

// Author in the cover illustration's coordinates. Angles start at the hanging
// arm and increase outwards on each side. All tracks loop through the hip pose.
// time, upper arm, forearm, hand, finger spread, fist, torso shift, rise, head tilt
const rest = [0,36,-36,-82,0,0,0,0,0]
const end = [1,...rest.slice(1)]
export const fps = 60
export const clips = {
  idle: {
    title:'Grundpose', detail:'Andning och blinkningar', seconds:4, preview:.38, blinks:[.28,.82],
    keys:[rest,[.42,36,-36,-82,0,0,6,6,2],[.76,36,-36,-82,0,0,1,1,-1],end],
  },
  wave: {
    title:'Hälsning', detail:'Vinkning med öppen hand', seconds:3, preview:.41, blinks:[.09,.74],
    keys:[rest,[.1,30,-15,-47,.2,0,-6,-5,2],[.2,38,61,38,.44,0,-10,0,4],
      [.32,66,164,179,1,0,-18,6,6],[.42,70,181,207,1,0,-20,8,7],
      [.52,65,161,137,1,0,-16,7,5],[.62,68,181,204,1,0,-18,6,6],
      [.71,61,158,158,.9,0,-14,5,4],[.86,32,31,43,.35,0,3,-4,-1],end],
  },
  cheer: {
    title:'Firande', detail:'Två snabba segergester', seconds:3, preview:.34, blinks:[.14,.47,.86],
    keys:[rest,[.09,26,-14,-44,.12,.6,1,-7,2],[.15,32,65,57,0,1,8,-17,4],
      [.21,79,167,168,0,1,3,-9,3],[.315,161,172,174,0,1,-30,20,-7],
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

export function poseAt(id,time,build=baseBuild) {
  const t=clamp(time)
  const clip=clips[id]
  const [,upper,lower,palm,spread,fist,dx,rise,angle]=sample(clip.keys,t)
  const breath=Math.sin(t*Math.PI)**2
  const blink=Math.max(...clip.blinks.map(at=>ease(clamp(1-Math.abs(t-at)*clip.seconds/.095))))
  const arms=build.arms-baseBuild.arms, width=build.shoulders-baseBuild.shoulders
  const chest={x:510+dx,y:332-rise-4*breath}
  const both=id==='streamline'
  const stretch=both ? ease(clamp((upper-140)/53)) : 0
  const head={x:chest.x-12+stretch*7,y:chest.y-125-3*breath+stretch*13,tilt:angle*rad}
  function arm(side) {
    const active=both || side===1
    const reach=active ? ease(clamp((upper-54)/127)) : 0
    const shoulder={
      x:chest.x+side*mix(120+width*16+3*breath,104,reach),
      y:chest.y-48*reach+(side===-1&&!both ? 5*ease(clamp((upper-40)/110)) : 0),
    }
    // Solve the resting arm against a fixed hand target on the hip, regardless
    // of rib cage expansion or the width of the shoulders.
    const hx=488+side*151, hy=617
    const x=(hx-shoulder.x)*side,y=hy-shoulder.y
    const l1=183,l2=169
    const bend=Math.acos(Math.max(-1,Math.min(1,(x*x+y*y-l1*l1-l2*l2)/(2*l1*l2))))
    const start=Math.atan2(x,y)+Math.atan2(l2*Math.sin(bend),l1+l2*Math.cos(bend))
    const free=active ? ease(clamp((lower+36)/40)) : 0
    const a=mix(start,upper*rad,free),b=mix(start-bend,lower*rad,free)
    const elbow=joint(shoulder,side,a,l1)
    const wrist=joint(elbow,side,b,l2)
    const hand=(active?palm:-82)*rad
    return {side,shoulder,elbow,wrist,a,b,reach,hand,stretch,spread:active?spread:0,
      fist:active?fist:0,tip:joint(wrist,side,hand,111-54*(active?fist:0))}
  }
  return {head,blink,chest,stretch,arms:[arm(-1),arm(1)],build:{arms,width,
    thighs:build.thighs-baseBuild.thighs,calves:build.calves-baseBuild.calves}}
}
