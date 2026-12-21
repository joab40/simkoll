import { baseBuild } from './build.js'

// The same time determines every joint, so playing, scrubbing and thumbnails agree.
// Angles are measured outwards from vertical on each side of the swimmer.
export const motions = [
  {id:'idle', label:'Grundpose', duration:6, pose:.21},
  {id:'glasses', label:'Justera glasögon', duration:3.6, pose:.48},
  {id:'wave', label:'Vinka', duration:4, pose:.43},
  {id:'line', label:'Streamline', duration:5, pose:.5},
  {id:'win', label:'Fira rekord', duration:3.2, pose:.38},
]
const rad=Math.PI/180
const mix=(from,to,t)=>from+(to-from)*t
function ease(t){
  const u=Math.max(0,Math.min(1,t))
  return u*u*(3-2*u)
}
const span=(t,a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)))
const bone=([x,y],side,angle,len)=>[x+side*len*Math.sin(angle*rad),y+len*Math.cos(angle*rad)]

export function novaPose(id,t,build=baseBuild){
  const cycle=t*Math.PI*2
  const lift=id==='line'?span(t,.06,.42,.67,.95):0
  const wave=id==='wave'?span(t,.06,.3,.72,.95):0
  const reach=id==='glasses'?span(t,.09,.38,.62,.91):0
  const win=id==='win'?span(t,.17,.37,.65,.93):0
  const pump=id==='win'?span(t,.36,.53,.54,.67):0
  const bend=id==='win'?span(t,.035,.13,.16,.29)+.4*span(t,.65,.74,.77,.89):0
  const breath=Math.sin(cycle*(id==='idle'?2:1))
  const sway=Math.sin(cycle)
  const lean=(1-lift)*(sway*3+wave*3+reach*2-4*win)
  const hip=[lean,bend*9-lift*2]
  const top=[lean*1.35,hip[1]-breath*1.65-lift*6-win*3]
  const roll=(1-lift)*(sway*.9-2*wave-3*reach-win*4)
  const head=[top[0]+5-3*lift,top[1]+62+reach*3-2*win]
  const tilt=4+1.6*sway+3*wave+5*reach-5*lift-8*win
  const blink=Math.max(span(t,.31,.327,.331,.35),span(t,.81,.825,.828,.845),pump)
  const smile=Math.min(1,.32+.1*sway+.52*wave+.68*win)
  const nudge=reach*span(t,.39,.45,.51,.6)
  const bounce=1.5*Math.sin(cycle*2-.5)+3.5*(win-pump)-2.5*bend

  // Bind the shoulder sockets to the same transform as the suit. The hips
  // stay over the feet as the ribcage inclines towards the raised arm.
  const shift=top[0]-hip[0], up=top[1]-hip[1]
  const torso=[1+build.shoulders*.045,roll*.009,-shift/212,1-up/212,shift,up]
  function joint(x,y){
    return [top[0]+x*torso[0]+y*torso[2],top[1]+x*torso[1]+y*torso[3]]
  }

  function arm(side){
    const near=side<0
    const hello=near?wave:0
    const adjust=near?reach:0
    const cheer=near?0:win
    const raised=hello+adjust+cheer+lift
    const restX=near?-39:32
    const socket=joint(restX+side*build.shoulders*4,near?126:128)
    const shoulder=[mix(socket[0],top[0]+side*30,lift),socket[1]-7*raised-5*cheer]
    const swing=hello*Math.sin((t-.3)*Math.PI*10)
    const upper=(near?49:12)*(1-raised)+99*hello+121*adjust+181*lift+cheer*(153-26*pump)
    // The elbows lead the hands. The forearm swings out past the elbow
    // instead of folding through it on the way to an overhead pose.
    const lower=(near?-49:9)*(1-raised)+172*hello+12*swing+206*lift+
      cheer*(170+9*pump)+32*Math.sin(cheer*Math.PI)
    const forward=Math.sin(raised*Math.PI)
    const elbow=bone(shoulder,side,upper,near?66-17*Math.sin(adjust*Math.PI):68)
    const wrist=bone(elbow,side,lower,(near?63:64)-(22-10*cheer)*forward)
    // In streamline the palms overlap and the fingertips point straight up.
    let turn=side*(180-lower+26*lift)+hello*11*Math.sin((t-.3)*Math.PI*10)
    if(adjust){
      // The wrist arcs inside the elbow before the fingertips follow the lens.
      const hipWrist=bone(bone(shoulder,side,49,66),side,-49,63)
      wrist[0]=mix(hipWrist[0],head[0]-39,adjust)+11*forward
      wrist[1]=mix(hipWrist[1],head[1]-10-3*nudge,adjust)
      turn=90-46*adjust-43*forward
    }
    if(near&&!adjust)turn+=360-41*(1-ease(raised/.34))
    return {shoulder,elbow,wrist,turn,side,raised}
  }
  return {build,torso,hip,top,roll,head,tilt,blink,smile,nudge,bounce,lift,wave,reach,win,bend,
    left:arm(-1),right:arm(1)}
}
