import { initial } from '../../../shared/legends-player.js'
import { avatarScale } from '../proportions.js'
import { paintSwimmer } from '../portrait.js'
import { paintArm } from './arms.js'
import { paintLegs, paintSuit } from './body.js'
import { paintFace } from './face.js'
import { hairLayers } from './hair.js'
import { materials } from './materials.js'
import { belt, handKit, poolKit } from './gear.js'
import { novaPose } from './motion.js'

export function tools(ctx){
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

// The studio and prototype share the same rig. Hold only the reusable
// textures and the last material selection for each mounted canvas.
export function novaArtist(){
  let original
  const haircuts=new Map()
  const dots=texture(5,5,({oval})=>{
    oval(1,1,.65,.65,'#8bd9ff30');oval(3.5,3.5,.65,.65,'#8bd9ff30')
  })
  const painters=new WeakMap()
  return function draw(canvas,id,time,{legacy=false,thumb=false,build,model=initial,view,head}={}){
    let art=painters.get(canvas)
    if(!art){
      art=tools(canvas.getContext('2d'))
      art.mesh=art.ctx.createPattern(dots,'repeat')
      painters.set(canvas,art)
    }
    if(model!==art.model)Object.assign(art,materials(model),{model})
    art.head=head
    const {ctx}=art
    const scale=canvas.height/({face:119,torso:251,garment:145}[view]??(thumb?270:600))
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.save()
    ctx.translate(canvas.width/2,0);ctx.scale(scale,scale)
    if(legacy){
      if(!original){
        original=document.createElement('canvas')
        paintSwimmer(original,initial)
      }
      ctx.drawImage(original,-152,3,304,581)
    }else{
      const pose=novaPose(id,time,build,model)
      if(view==='face')ctx.translate(!model.cap&&model.hair===0?(model.avatar===1?-12:12):0,8)
      else if(view==='torso')ctx.translate(0,-95)
      else if(view==='garment')ctx.translate(0,-200)
      else if(view==='team'||view==='stage'){
        // Pull the camera back gradually as the hands rise above the crown.
        const framing=avatarScale(model)*(head?1+.09*(1-Math.max(pose.lift,pose.win,pose.wave)):1)
        const height=[.956,1,.91,1][model.build]*framing
        const width=[1.01,1.02,1.025,.99][model.build]*framing
        ctx.translate(0,577-500*height)
        ctx.scale(width,height)
      }else ctx.translate(thumb&&id==='wave'?28:0,thumb?60:72)
      if(view==='garment'){
        paintSuit(art,pose)
        ctx.clearRect(-85,0,170,226)
      }else{
        const key=model.cap?'cap-'+model.cap+'-'+(model.avatar===1):model.hair+'-'+model.hairColor+'-'+(model.hairFinish||0)
        if(!head && !haircuts.has(key)){
          // Keep the team members plus a few wardrobe options in memory.
          if(haircuts.size>=8)haircuts.delete(haircuts.keys().next().value)
          haircuts.set(key,hairLayers(texture,model,art.hair))
        }
        drawSwimmer(art,pose,haircuts.get(key),view)
      }
    }
    ctx.restore()
  }
}

function drawSwimmer(art,pose,haircut,view){
  const {ctx,model}=art
  const {left,right,lift}=pose
  if(view==='face')return paintFace(art,pose,haircut,true)
  paintArm(art,right,pose)
  handKit(art,right)
  if(lift)paintArm(art,left,pose)
  if(view!=='torso')paintLegs(art,pose)
  paintSuit(art,pose)
  if(model.resistance && view!=='torso')belt(art,pose)
  // Only the forearm crosses the chest on the way out of a pocket
  // or a folded pose. Never repaint the far shoulder over the suit.
  if((right.onHip || right.crossed || right.pocket) && right.raised<.12){
    paintArm(art,right,pose,true)
    handKit(art,right)
  }
  if(!lift){
    // The plait falls over the shoulder. The forearm passes in front
    // as it reaches the glasses, without switching the entire hair layer.
    const plait=!model.cap && model.hair===3 && model.avatar!==1
    if(!plait)paintFace(art,pose,haircut)
    paintArm(art,left,pose)
    if(plait){
      paintFace(art,pose,haircut)
      if(pose.reach)paintArm(art,left,pose,true)
    }
  }else{
    // Turn the near arm behind the strap as it rises. Slide the occlusion
    // boundary across the shoulder, leaving the hand in front at the hip.
    if(lift<.48){
      const edge=left.shoulder[0]+37-96*lift/.48
      ctx.save()
      ctx.clip(new Path2D('M-235 -100H'+edge+'V133Q'+edge+' 167 18 174H165V315H-235Z'))
      paintArm(art,left,pose)
      ctx.restore()
    }
    paintFace(art,pose,haircut)
  }
  handKit(art,left)
  if(view!=='torso')poolKit(art)
}
