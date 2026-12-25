import { standardTechnique } from '../../shared/legends-technique.js'
import { athleteLook } from './identity.js'
import { gameFabric, lensColor, hair } from './materials.js'
import { drawCap } from './caps.js'
import { drawLimb } from './limb.js'
import { scaleAt } from './proportions.js'

const rad=Math.PI/180
const mix=(from,to,t)=>from+(to-from)*t
const end=([x,y],angle,len)=>[x+len*Math.cos(angle*rad),y+len*Math.sin(angle*rad)]
const ink='#06132d'

// Pose is expressed at the hip. Extension straightens the legs first, then
// brings the arms past the head. All segments keep their lengths in flight.
export function drawSideSwimmer(c,model,{x,y,angle,extension=1,stroke=0,beat=0,drive=0},portrait,look=athleteLook(model),settings=standardTechnique) {
  const {body,onePiece}=look
  const suit=onePiece?gameFabric(model):body, shorts=gameFabric(model,'shorts'), locks=hair[model.hairColor]
  const [dark,mid,bright]=suit
  const [shade,tone,light]=body
  const {width,height}=look.dimensions
  const {hands,arms,thighs,belly}=look.parts
  const trim=bright
  function paint(color,d,width=0){
    const path=new Path2D(d)
    c.fillStyle=color;c.fill(path)
    if(width){c.lineWidth=width;c.strokeStyle=ink;c.stroke(path)}
  }
  function oval(color,x,y,a,b){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()
  }
  function at(point,rotation,draw){
    c.save();c.translate(...point);c.rotate(rotation*rad);draw();c.restore()
  }
  function face(){
    const t=extension
    at(end(shoulder,12,23),mix(24,78,t),()=>{
      if(portrait){
        if(model.avatar===1)c.scale(-1,1)
        c.drawImage(portrait,-20,-22,40,40)
        return
      }
      paint(tone,'M-13 3Q-19 -13 -3 -17Q13 -18 15 -7L14 0L17 4L14 5Q13 13 9 14L0 13Q-9 10 -13 3Z',1.8)
      paint(shade,'M-12 -1L1 11L11 12Q9 16 -1 13L-13 6Z')
      paint(light,'M9 4L13 3L12 6Z')
      if(model.cap){
        c.save();c.translate(-18,-20);c.scale(.355,.33);drawCap(c,model.cap);c.restore()
      }else{
        if(model.hair===0||model.hair===3){
          const count=model.hair===3?4:1
          for(let i=0;i<count;i++){
            const size=count===1?10:7-i
            oval(ink,-15-i*7,-12+i*2,size+1,size+1)
            oval(locks[1],-15-i*7,-12+i*2,size,size)
            oval(locks[2],-15-i*7,-16+i*2,size*.6,2)
          }
        }
        paint(locks[0],'M-13 9Q-25 -9 -12 -16Q-3 -24 9 -17L15 -18L14 -15L18 -13L13 -6L11 -11Q2 -9 -1 1L-6 0L-8 9Z',1.6)
        paint(locks[1],'M-16 -7Q-9 -21 8 -16L13 -17Q8 -12 -1 -11L-12 0L-10 -9Z')
        paint(locks[2],'M-13 -10Q-4 -18 4 -15L-3 -14L-9 -9L-8 -13Z')
        if(model.hair===2)for(let i=0;i<6;i++)oval(locks[i%2],i*5-15,-13-Math.sin(i*.65)*4,5,5)
      }
      paint(ink,'M-16 -4L13 -3L13 0L-16 -1Z')
      oval(tone,-5,2,3.8,4.6);oval(shade,-6,2,1.6,2)
      paint(ink,'M3 -5L16 -5L16 0Q15 6 8 4L3 1Z')
      paint(lensColor[model.goggles],'M5 -3L15 -4L14 1L10 3L6 0Z')
      paint('#fff','M6 -3L12 -3L8 0Z')
      paint(ink,'M8 8L13 7L12 9Z')
    })
  }
  function leg(side){
    const back=side===-1
    const kick=stroke*side*settings.legs/100*Math.sin(beat*2)
    const thigh=mix(back?90:31,180-8*kick,extension)
    const shin=mix(back?146:109,180-14*kick,extension)
    const knee=end([0,side*1.7],thigh,46)
    const ankle=end(knee,shin,44)
    const colors=back?[shade,shade,tone]:body
    drawLimb(c,[0,0],knee,ankle,[11*thighs,6.6,3.7],colors)
    at(ankle,mix(back?33:15,168-kick*12,extension),()=>{
      paint(colors[1],'M-4 -3L1 -3L10 0Q21 0 17 5Q7 7 -4 5Z',1.4)
      paint(colors[2],'M1 -2L13 2L5 2Z')
    })
    at([0,0],thigh,()=>{
      c.scale(1,thighs)
      const [dark,mid,bright]=shorts
      paint(dark,'M-7 -11Q12 -16 39 -8L39 7Q11 10 -7 11Q-16 0 -7 -11Z',1.6)
      paint(mid,'M0 -10Q12 -10 36 -7L34 2L12 -1Z')
      paint(trim,'M-3 -8Q14 -4 23 0L38 0L38 3L23 2Z')
      paint(bright,'M35 -7L38 -7L38 6L36 6Z')
    })
  }
  function arm(side){
    // Alternate catch, pull and over-water recovery. The far arm eases
    // out of streamline half a stroke behind the near one.
    const cycle=Math.max(0,beat-(side<0?Math.PI:0))
    const pull=Math.sin(cycle)
    const upper=cycle*180/Math.PI-23*pull*settings.reach/100
    const elbow=end(shoulder,mix(86,side*2,extension)+stroke*upper+drive*19,33)
    const forearm=mix(111,side,extension)+stroke*(upper+Math.abs(pull)*47*settings.elbow/100)+drive*12
    const wrist=end(elbow,forearm,29)
    const colors=side<0?[shade,shade,tone]:body
    drawLimb(c,shoulder,elbow,wrist,[6.7*arms,4.6*arms,2.7*arms],colors)
    at(wrist,forearm,()=>{
      c.scale(hands,hands)
      paint(colors[1],'M-2 -3Q4 -5 14 -2L15 0L5 3L-2 2Z',1.1)
      if(model.design?.band&&side<0)paint(model.design.cuff,'M-7 -4H-3V4H-7Z')
      if(model.watch&&side>0)paint(model.design?.strap??dark,'M-6 -4L-2 -4L-2 4L-6 4Z')
    })
  }
  const shoulder=[53,0]
  c.save();c.translate(x,y);c.rotate(rad*angle)
  // From feet on the block to fingertips on the measured entry line.
  scaleAt(c,129*extension,78*(1-extension),{width:height,height:width})
  c.lineCap=c.lineJoin='round'
  // Load the shoulders and arms while both feet stay on the block.
  leg(-1)
  if(drive)c.rotate(drive*5*rad)
  arm(-1)
  paint(shade,'M49 -7L73 -8L73 8L49 10Z',1)
  paint(dark,`M-8 -10C13 -10 26 -18 48 -14Q63 -14 59 3Q58 13 42 13Q18 ${12+21*(belly-1)} -5 11Q-17 1 -8 -10Z`,1.8)
  paint(mid,'M-9 -7Q27 -10 33 -13L54 -12Q63 0 41 2L13 0Z')
  paint(bright,'M1 -7L27 -12L46 -13L21 -9Z')
  if(onePiece)paint(trim,'M2 -6L26 0L50 -8L28 3Z')
  if(drive)c.rotate(-drive*5*rad)
  leg(1)
  if(drive)c.rotate(drive*5*rad)
  face();arm(1)
  if(onePiece)oval(mid,53,0,7.8,6)
  c.restore()
}
