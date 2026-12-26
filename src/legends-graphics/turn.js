import { hairShape } from '../../shared/legends-hair.js'
import { standardTechnique } from '../../shared/legends-technique.js'
import { drawCapPrint } from './caps.js'
import { lensColor } from './materials.js'
import { drawLimb } from './limb.js'

function ease(t,a,b){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}

// Top view in the short timing drill. Project the roll onto the lane
// axis, so the swimmer's legs pass over the head without sweeping across
// the lane. The kick ends at the same wall as the next push-off starts.
export function turnPose(f,settings=standardTechnique){
  const flip=ease(f,.86,.992)
  const angle=Math.PI*flip
  const curl=Math.sin(angle)*settings.tuck/85
  const facing=Math.cos(angle)
  const chest=21*facing
  const head=chest+15*Math.cos(angle+.8*curl)
  const knee=-25*Math.cos(angle+1.49*curl)
  const ankle=knee-26*Math.cos(angle-.75*curl)
  return {flip,curl,facing,chest,head,knee,ankle}
}

export function turnArtist(c,model,look,settings=standardTechnique){
  const {body:[shade,skin,light],palette,onePiece,breadth,parts:{arms,hands,thighs,belly}}=look
  const [,dark,shorts,trim]=palette.shorts
  const back=onePiece?palette.cloth[2]:skin
  const ink='#06132d'
  const crown=document.createElement('canvas')
  crown.width=crown.height=80
  const h=crown.getContext('2d')
  h.translate(40,40)
  h.beginPath()
  h.arc(0,0,37,0,2*Math.PI)
  const shape=hairShape(model.hair)
  h.fillStyle=palette.hair[2]
  h.fill()
  h.strokeStyle=ink
  h.lineWidth=5
  h.stroke()
  h.clip()
  if(model.cap){
    h.save()
    h.rotate(Math.PI/2)
    h.translate(-50,-37)
    drawCapPrint(h,model.cap,false,model.swimClub)
    h.restore()
  }else{
    for(let i=0;i<10;i++){
      h.rotate(Math.PI*.2)
      h.fillStyle=palette.hair[1+i%3]
      h.beginPath()
      h.ellipse(20,0,16,shape.curls?12:6,-.46,0,Math.PI*2)
      h.fill()
    }
  }
  const gleam=h.createRadialGradient(13,-14,2,0,0,38)
  gleam.addColorStop(0,'#ffffffaa')
  gleam.addColorStop(.55,'#ffffff00')
  gleam.addColorStop(1,'#00133788')
  h.fillStyle=gleam
  h.fillRect(-40,-40,80,80)
  if(model.goggles){
    h.strokeStyle=ink
    h.lineWidth=10
    h.beginPath()
    h.moveTo(-8,-40)
    h.quadraticCurveTo(-24,0,-8,40)
    h.stroke()
    h.strokeStyle=lensColor[model.goggles]
    h.lineWidth=4
    h.stroke()
  }
  function oval(color,x,y,w,r){
    c.fillStyle=color
    c.beginPath()
    c.ellipse(x,y,w,r,0,0,2*Math.PI)
    c.fill()
  }
  function line(color,w,x,y,u,v){
    c.lineWidth=w
    c.strokeStyle=color
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.stroke()
  }
  return f=>{
    const {curl,facing,chest,head,knee,ankle}=turnPose(f,settings)
    const swim=ease(f,.05,.17)*(1-ease(f,.73,.855))
    const push=1-ease(f,.05,.17),stack=ease(f,.92,.995)
    const extend=push+stack
    const reach=push-stack-(1-swim-extend)*facing
    const width=13*breadth
    for(const s of [-1,1]){
      const phase=f*Math.PI*6+(s>0?0:Math.PI)
      const ex=chest+16*(reach+swim*Math.cos(phase))
      const wx=ex+16*(reach+swim*Math.cos(phase-.65*settings.elbow/100))
      const ey=s*(width+6+swim*(5+6*Math.sin(phase))+curl*8-extend*12)
      const wy=s*(width+2+swim*(7+settings.entry*.35)-extend*13)
      drawLimb(c,[chest,width*s],[ex,ey],[wx,wy],[5.3*arms,3.8*arms,2.4*arms],look.body)
      oval(skin,wx,wy,5*hands,2.9*hands)
    }
    function legs(){
      for(const s of [-1,1]){
        const ky=s*(7+4*curl)
        const ay=s*8+swim*2.7*settings.legs/100*Math.sin(f*45)
        drawLimb(c,[0,6*s],[knee,ky],[ankle,ay],[6.9*thighs,5.2,3],look.body)
        line(skin,5,ankle,ay,ankle-6*facing,ay)
        line(dark,14*thighs,0,6*s,.87*knee,ky)
        line(shorts,11*thighs,0,6*s,.87*knee,ky)
        line(trim,1.8,0,10*s,.82*knee,ky+3*s)
      }
    }
    if(f<.91)legs()
    line(ink,23*belly,0,0,chest,0)
    line(back,21*belly,0,0,chest,0)
    oval(ink,chest,0,9,width+2)
    oval(back,chest,0,8,width+1)
    for(const s of [-1,1])line(onePiece?trim:light,2,3*facing,6*s,chest,width*s*.76)
    line(shorts,13,-5*facing,-5,-5*facing,5)
    line(trim,2,0,-10,0,10)
    oval(shade,head,0,11,11)
    c.save()
    c.translate(head,0)
    c.rotate(facing<0?Math.PI:0)
    if(!model.cap){
      if(shape.buns===1||shape.length)oval(palette.hair[1],-9,0,shape.length===2?13:7,7)
      if(shape.buns===2)for(const side of [-1,1])oval(palette.hair[1],-7,side*9,5,5)
    }
    c.drawImage(crown,-11,-11,22,22)
    c.restore()
    if(f>=.91)legs()
  }
}
