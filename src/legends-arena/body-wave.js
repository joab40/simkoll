import { mix, ramp } from './race.js'

const cycle=2*Math.PI

// All displacements are in the swimmer's frame (positive towards the back).
// The same wave travels down the spine whether swimming prone or supine.
// Analytic phase delays also work when seeking backwards in a replay.
export function bodyWave(m){
  if(m.legacy)return null
  // Round the back over the raised hips on the mark. Release the spine
  // as the arms leave the block, before the front leg finishes driving.
  if(m.blockStart&&m.launch<.04&&m.set){
    const fold=m.set*(1-ramp(m.launch,-.15,.04))
    return {hip:0,abdomen:.038*fold,chest:.022*fold,neck:-.02*fold,thigh:0,calf:0,ankle:0}
  }
  const {settings:s,clock,pulse,dolphin}=m
  const pullout=m.singleKick
  const fly=m.stroke==='butterfly'?m.swim:0
  const single=pullout>=0 && pullout<.73 ? 1-ramp(pullout,.43,.73) : 0
  if(!dolphin && !fly && !single)return null

  // Two waves per arm cycle. Preserve the coach's independent settings
  // for trunk motion, hip amplitude and the two kicks.
  // Chest press follows entry, while the two downbeats complete near
  // entry and hand exit. Delay only the legs when the timing is edited.
  const beat=2*cycle*(clock-.02)
  const kickTime=clock-s.kickDelay*m.tempo
  const legBeat=2*cycle*(kickTime-.02)
  const power=mix(s.kickOne,s.kickTwo,.5-.5*Math.cos(cycle*(kickTime-.12)))/100
  const phase=single?pullout*11:pulse
  const strength=(single||dolphin)*(m.underwater?.wave??1)
  function displacement(delay,amplitude,control,phaseAngle=beat){
    const onset=ramp(phase,delay,delay+1.15)
    return -amplitude*(strength*onset*Math.sin(phase-delay)+fly*control*Math.sin(phaseAngle-delay))
  }
  const chest=displacement(0,.042,s.wave/100)
  const abdomen=displacement(1,.052,(s.wave+s.hipWave)*s.abdomenWave/20000)
  const hip=displacement(2,.066,s.hipWave/100)
  const drive=(single||dolphin)*ramp(phase,3.1,4.25)
  const knee=displacement(3.1,.105,power,legBeat)-.046*(drive+fly*power)
  // The heel trails the thigh on the downbeat. A one-way knee hinge
  // avoids bending the joint backwards when both legs straighten.
  // The surface kick stays shallower so the feet still push against
  // water. Keep the deeper underwater kick after starts and turns.
  const bend=.26*drive*(m.underwater?.bend??1)*(1-Math.sin(phase-5.15))+.18*fly*power*(1-Math.sin(legBeat-5.15))
  const thigh=Math.asin((hip-knee)/.456)
  const ankle=displacement(5.8,.115,power,legBeat)
  return {hip,abdomen,chest,neck:chest*.24,thigh,calf:thigh-bend,ankle}
}

// Cubic Hermite segments with common tangents at the abdomen and ribs.
// Upper arms, neck, skin and suit all sample this same centreline.
const step=.21
export function spineOffset(wave,x,slope=false){
  if(!wave || x<=0)return 0
  const {hip,abdomen,chest,neck}=wave
  if(x>=3*step)return slope?0:neck-hip
  const segment=Math.floor(x/step)
  const u=x/step-segment
  const a=segment===0?hip:segment===1?abdomen:chest
  const b=segment===0?abdomen:segment===1?chest:neck
  const ta=segment===0?0:segment===1?(chest-hip)*.5:(neck-abdomen)*.5
  const tb=segment===0?(chest-hip)*.5:segment===1?(neck-abdomen)*.5:0
  const c=3*(b-a)-2*ta-tb, d=2*(a-b)+ta+tb
  return slope ? (ta+u*(2*c+3*u*d))/step : a-hip+u*(ta+u*(c+u*d))
}

// Bind the rest pose once. Each cross-section shares one displacement
// and inverse-transpose normal correction. No new draw calls or textures.
export function bindSpine(meshes){
  const sections=new Map()
  const buffers=[]
  for(const {geometry} of meshes){
    const {position,normal}=geometry.attributes
    buffers.push(position,normal)
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)
      if(x<=0)continue
      if(!sections.has(x))sections.set(x,[])
      sections.get(x).push({position,normal,i,y:position.getY(i),nx:normal.getX(i),ny:normal.getY(i)})
    }
  }
  let bent=false
  return wave=>{
    if(!wave && !bent)return
    for(const [x,points] of sections){
      const offset=spineOffset(wave,x)
      const slope=spineOffset(wave,x,true)
      for(const {position,normal,i,y,nx,ny} of points){
        position.setY(i,y+offset)
        normal.setX(i,nx-slope*ny)
      }
    }
    for(const buffer of buffers)buffer.needsUpdate=true
    bent=!!wave
  }
}
