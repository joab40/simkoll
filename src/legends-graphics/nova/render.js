import { initial } from '../../../shared/legends-player.js'
import { paintSwimmer } from '../portrait.js'
import { paintArm } from './arms.js'
import { paintLegs, paintSuit } from './body.js'
import { paintCurls, paintFace } from './face.js'
import { novaPose } from './motion.js'

function tools(ctx){
  function at(x,y,angle,paint){
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle*Math.PI/180)
    paint()
    ctx.restore()
  }
  function gradient(x,y,u,v,colors){
    const value=ctx.createLinearGradient(x,y,u,v)
    colors.forEach((c,i)=>value.addColorStop(i/(colors.length-1),c))
    return value
  }
  function fill(d,color,width){
    const path=new Path2D(d)
    ctx.fillStyle=color;ctx.fill(path)
    if(width){ctx.lineWidth=width;ctx.strokeStyle='#130f21';ctx.stroke(path)}
  }
  function line(d,color,width){
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(new Path2D(d))
  }
  function oval(x,y,w,h,color){
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,2*Math.PI)
    ctx.fillStyle=color;ctx.fill()
  }
  ctx.lineCap=ctx.lineJoin='round'
  return {ctx,at,gradient,fill,line,oval}
}

function texture(width,height,paint){
  const card=document.createElement('canvas')
  card.width=width;card.height=height
  const ctx=card.getContext('2d')
  paint(tools(ctx))
  return card
}

// These resources live only while the coach's prototype is mounted.
export function novaArtist(){
  const original=document.createElement('canvas')
  paintSwimmer(original,initial)
  const curls=texture(312,288,art=>{
    art.ctx.scale(3,3);art.ctx.translate(76,70)
    paintCurls(art)
  })
  const dots=texture(5,5,({oval})=>{
    oval(1,1,.65,.65,'#8bd9ff30');oval(3.5,3.5,.65,.65,'#8bd9ff30')
  })
  const painters=new WeakMap()
  return function draw(canvas,id,time,{legacy=false,thumb=false,build}={}){
    let art=painters.get(canvas)
    if(!art){
      art=tools(canvas.getContext('2d'))
      art.mesh=art.ctx.createPattern(dots,'repeat')
      painters.set(canvas,art)
    }
    const {ctx}=art
    const scale=canvas.height/(thumb?270:600)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.save()
    ctx.translate(canvas.width/2,0);ctx.scale(scale,scale)
    ctx.translate(thumb&&id==='wave'?28:0,thumb?60:72)
    if(legacy){
      ctx.drawImage(original,-152,-69,304,581)
    }else{
      const pose=novaPose(id,time,build)
      // Nova faces slightly to the right. Her far shoulder stays under the
      // suit strap throughout the lift, even as the arm passes horizontal.
      paintArm(art,pose.right,pose)
      paintLegs(art,pose)
      paintSuit(art,pose)
      paintFace(art,pose,curls)
      paintArm(art,pose.left,pose)
    }
    ctx.restore()
  }
}
