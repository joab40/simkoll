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

export function novaPose(id,t,build=baseBuild,model={}){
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
  // Settle over the supporting leg, then centre the weight for streamline.
  const balance=(1-lift)*(1-win)
  const weight=([6,-3.5,-5,3,1.6][model.avatar]??6)*balance
  const hip=[lean-weight,bend*9-lift*2]
  const top=[lean*1.35+weight*.48,hip[1]-breath*1.65-lift*6-win*3]
  const roll=(1-lift)*(sway*.9-2*wave-3*reach-win*4)+weight*.37
  const facing=model.avatar===1?-1:1
  const head=[top[0]+facing*(3-2*lift),top[1]+61+reach*3-2*win]
  const tilt=(1-lift)*([.6,-2.8,3,-1.7,.2][model.avatar]??4)+(1-lift)*1.6*sway+3*wave+5*reach-8*win
  const blink=Math.max(span(t,.31,.327,.331,.35),span(t,.81,.825,.828,.845),pump)
  const smile=.06*(1+sway)+.58*wave+.88*win
  const nudge=reach*span(t,.39,.45,.51,.6)
  const bounce=1.5*Math.sin(cycle*2-.5)+3.5*(win-pump)-2.5*bend

  // Bind the shoulder sockets to the same transform as the suit. The hips
  // stay over the feet as the ribcage inclines towards the raised arm.
  const shift=top[0]-hip[0], up=top[1]-hip[1]
  // Width describes the swimmer's frame. Previewing Gainz adds to it.
  // Use the same frame for clothing and sockets, including raised arms.
  const frame=[1.11,1.22,1.07,1.14][model.build]??1.07
  const torso=[frame+build.shoulders*.064-.07*lift,roll*.009,-shift/212,1-up/212,shift,up]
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
    // Raise the clavicle with the suit. Keep each upper arm anchored to its
    // own shoulder rather than sliding both sockets to a fixed width.
    const shoulder=[socket[0],socket[1]-7*raised-5*(cheer+lift)]
    const crossed=model.avatar===2 && !model.paddles && !model.watch && model.suit<2
    const pocket=model.suit===3 && !model.paddles
    const onHip=model.avatar!==4 && !pocket && !crossed && (near || model.avatar===1)
    const release=ease(raised/.34)
    const restUpper=pocket?16:crossed?12:onHip?(model.avatar===1?41:48):model.avatar===4?18:12
    const restLower=pocket?-46:crossed?(near?-102:-96):onHip?(model.avatar===1?-31:-38):5
    const length=near?66:68
    const forearm=near?63:64
    // Share the reach between shoulder and elbow. Aim both hands at one
    // point above the crown, even with broader shoulders.
    const inward=Math.asin(Math.abs(socket[0]-top[0])/(length+forearm))
    const overhead=180+inward/rad-3.5
    const finish=180+Math.asin((Math.abs(socket[0]-top[0])-length*Math.sin(inward-3.5*rad))/forearm)/rad
    const swing=hello*Math.sin((t-.3)*Math.PI*10)
    const collar=model.suit===3 && model.goggles && !model.position
    const reachAngle=collar?59:model.position?109:126
    const startAngle=mix(restUpper,31,ease(lift/.34))
    const upper=startAngle*(1-raised)+99*hello+reachAngle*adjust+overhead*lift+cheer*(153-26*pump)
    // The elbows lead the hands. The forearm swings out past the elbow
    // instead of folding through it on the way to an overhead pose.
    const ready=mix(restLower,10,release)
    const lower=ready*(1-raised)+172*hello+12*swing+finish*lift+
      cheer*(170+9*pump)+32*Math.sin(cheer*Math.PI)
    const forward=Math.sin(raised*Math.PI)
    const elbow=bone(shoulder,side,upper,length-17*Math.sin(adjust*Math.PI))
    const projected=pocket?47:forearm
    const wrist=bone(elbow,side,lower,mix(projected,forearm,release)-(22-10*cheer)*forward)
    // In streamline the palms overlap and the fingertips point straight up.
    let turn=side*(180-lower+(finish-180)*lift)+hello*11*Math.sin((t-.3)*Math.PI*10)
    if(adjust){
      // The wrist arcs inside the elbow before the fingertips follow the lens.
      const hipWrist=bone(bone(shoulder,side,restUpper,length),side,restLower,projected)
      wrist[0]=mix(hipWrist[0],head[0]-39,adjust)+11*forward
      const height=collar?52:model.position?8:-10
      wrist[1]=mix(hipWrist[1],head[1]+height-3*nudge,adjust)
      // Keep the projected forearm within reach when opening crossed arms.
      const reachLength=Math.hypot(wrist[0]-elbow[0],wrist[1]-elbow[1])
      if(reachLength>67){
        wrist[0]=mix(elbow[0],wrist[0],67/reachLength)
        wrist[1]=mix(elbow[1],wrist[1],67/reachLength)
      }
      turn=mix(180+restLower,44,adjust)-43*forward+(onHip?-41*(1-adjust):0)
    }
    if(near&&!adjust)turn+=360-(onHip?41:0)*(1-release)
    return {shoulder,elbow,wrist,turn,side,raised,onHip,pocket,crossed}
  }
  return {build,torso,hip,top,roll,head,tilt,blink,smile,nudge,bounce,lift,wave,reach,win,bend,
    left:arm(-1),right:arm(1)}
}
