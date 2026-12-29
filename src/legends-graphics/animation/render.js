import { expressiveModel } from '../expression.js'
import { kitFor } from '../../../shared/legends-outfit.js'
import { fitSwimmer, scaleAt, partScales } from '../proportions.js'
import { drawFabricPattern } from '../leo/fabric.js'
import { fittings, poolside } from '../leo/render.js'
import { tools } from '../nova/render.js'
import { materials } from '../nova/materials.js'
import { belt, handKit } from '../nova/gear.js'
import { makeHead } from '../team/head.js'
import { paintArm } from './arm.js'
import { collar, torso } from './body.js'
import { legLayer, trunk } from './swimmers.js'
import { poseAt, reactions, rigs } from './motion.js'

function joints(c,pose,scale) {
  function bone(points) {
    c.beginPath()
    for(const p of points)c.lineTo(p.x,p.y)
    c.lineWidth=5/scale
    c.strokeStyle='#012441b3'
    c.stroke()
    c.lineWidth=2/scale
    c.strokeStyle='#76ffff'
    c.stroke()
    for(const p of points){
      c.beginPath()
      c.arc(p.x,p.y,5/scale,0,Math.PI*2)
      c.fillStyle='#ffdc5d'
      c.fill()
      c.strokeStyle='#00284d'
      c.stroke()
    }
  }
  bone([{x:488,y:705},pose.chest,pose.head])
  for(const a of pose.arms)bone([pose.chest,a.shoulder,a.elbow,a.wrist,a.tip])
}

// Match the printed halftones in the cover illustration without having
// to bake a separate texture for every combination of sleeves and arms.
function screen() {
  const tile=document.createElement('canvas')
  tile.width=tile.height=6
  const p=tile.getContext('2d')
  p.fillStyle='#3805101c'
  p.fillRect(0,0,2,2)
  p.fillRect(3,3,2,2)
  p.fillStyle='#ffffff18'
  p.fillRect(3,0,2,2)
  p.fillRect(0,3,2,2)
  return p.createPattern(tile,'repeat')
}

function shirtPrint(kit,avatar) {
  if(kit.pattern==='plain')return null
  const sheet=document.createElement('canvas')
  sheet.width=400
  sheet.height=442
  const c=sheet.getContext('2d')
  c.translate(-300,-250)
  c.fillStyle=kit.trim
  drawFabricPattern(c,kit.pattern,avatar)
  return sheet
}

// Fit the centre panel between the lower ribs and waistband, including the
// fabric print and belt. Work in native pixels so zoom never opens seams.
// Only a customised waist needs these two reusable buffers.
function waistLayer(model){
  const delta=partScales(model).belly-1
  if(!delta)return null
  const [axis,ribs,waist]=[
    [518,429,686],[496,402,703],[508,400,682],[504,408,730],[514,426,661],
  ][model.avatar]
  const panel=document.createElement('canvas'),band=document.createElement('canvas')
  panel.width=band.width=640
  panel.height=880
  band.height=waist-ribs
  const ctx=panel.getContext('2d'),fit=band.getContext('2d')
  ctx.translate(-192,0)
  const rows=[]
  for(let y=0;y<band.height;y+=2){
    // Fullness sits just below the navel. Blend progressively towards
    // the chest, then return to the same seam as the short or race suit.
    const u=y/band.height
    const scale=1+delta*Math.sin(Math.PI*u**1.36)**1.55
    rows.push({y,scale})
  }
  return {ctx,draw(c,x){
    fit.clearRect(0,0,640,band.height)
    for(const {y,scale} of rows){
      fit.drawImage(panel,0,ribs+y,640,2,(axis-192+x)*(1-scale),y,640*scale,2)
    }
    ctx.clearRect(192,ribs,640,band.height)
    ctx.drawImage(band,192,ribs)
    c.drawImage(panel,192,0)
  }}
}

// A single bead at the temple slides down on the long exhale. Its anchor
// follows the head, while gravity remains vertical in the illustration.
function recoveryBead(c,avatar,tilt,t){
  const {eyes}=rigs[avatar]
  c.translate(eyes[0]+(avatar===1?38:-36),eyes[1]+13)
  c.rotate(-tilt)
  c.translate(0,t*t*48)
  c.globalAlpha*=Math.min(1,t*6,(1-t)*5)
  c.beginPath()
  c.moveTo(0,-19)
  c.bezierCurveTo(-3,-11,-13,-2,-13,5)
  c.bezierCurveTo(-13,23,13,23,13,5)
  c.bezierCurveTo(13,-2,3,-11,0,-19)
  c.closePath()
  c.fillStyle='#57dfff'
  c.strokeStyle='#082a49'
  c.lineWidth=4
  c.fill()
  c.stroke()
  c.beginPath()
  c.arc(0,5,7,Math.PI*.82,Math.PI*1.25)
  c.strokeStyle='white'
  c.stroke()
}

function paintPose(c,actor,pose,id,restTime) {
  const {texture,head,model,kit,dots,print,palette}=actor
  const art={...tools(c),...palette,model,mesh:dots}
  const armArt=actor.sleeves?{...art,model:actor.sleeves}:art
  const leo=!kit.clubTop && model.avatar===1 && model.suit===2
  if(texture){
    c.save()
    if(model.fins)c.clip(new Path2D('M0 -450H1024V1400H0Z'))
    if(actor.thighs!==pose.build.thighs || actor.calves!==pose.build.calves){
      actor.legs=legLayer(texture,pose.build,model,art.skin,kit)
      actor.thighs=pose.build.thighs
      actor.calves=pose.build.calves
    }
    c.drawImage(actor.legs,0,0)
    c.restore()
  }
  // Keep the upper arm behind the rib cage. Only the forearm and hand
  // can come forward over the suit, belt and face.
  for(const arm of pose.arms)paintArm(c,arm,pose,kit,armArt)
  const body=actor.waist?.ctx??c
  const panel=actor.waist?{...art,...tools(body)}:art
  if(actor.waist)body.clearRect(192,0,640,880)
  if(leo)torso(body,pose,kit,print)
  else trunk(body,texture,pose,panel,kit,print)
  if(model.resistance){
    body.save()
    body.translate(512,-20)
    body.scale(3,3)
    belt(panel,{hip:[0,0]})
    body.restore()
  }
  actor.waist?.draw(c,pose.offset.x)
  for(const arm of pose.arms)paintArm(c,arm,pose,kit,armArt,true)
  if(leo)collar(c,texture,pose,kit,art.skin)
  c.save()
  c.globalCompositeOperation='source-atop'
  if(model.suit<2 && !kit.clubTop)c.globalAlpha=[1,3].includes(model.avatar) ? .08 : .22
  else if(model.avatar===4)c.globalAlpha=.22
  c.fillStyle=dots
  c.fillRect(-120,-300,1260,1040)
  c.restore()
  c.save()
  c.translate(pose.head.x,pose.head.y)
  c.rotate(pose.head.tilt)
  head(art,pose)
  if(restTime)recoveryBead(c,model.avatar,pose.head.tilt,restTime)
  c.restore()
  for(const arm of pose.arms){
    if(id==='glasses' && arm.wrist.y<pose.head.y+185)paintArm(c,arm,pose,kit,armArt,true)
    if(model.paddles){
      c.save()
      c.translate(arm.wrist.x,arm.wrist.y)
      c.scale(3*arm.handScale,3*arm.handScale)
      handKit({...art,model:{paddles:true}},{wrist:[0,0],turn:180-arm.hand*arm.side*180/Math.PI,elbow:[0,0]})
      c.restore()
    }
  }
  if(model.fins || model.board || model.buoy || model.resistance)poolside(c,{...model,paddles:0},fittings[model.avatar])
}

// Leo is the rightmost swimmer in the four-person cover. Register the
// hairline and pool deck with the studio cameras, leaving Lia out of frame.
function coverLeo(c,cover) {
  c.translate(510,4)
  c.scale(2.72,2.72)
  c.translate(-963,-145)
  c.clip(new Path2D(
    `M914 197L904 187L907 177L903 165L912 166L914 154L925 156L934 145L947 149L963 146L976 157L985 155L984 165
      L992 178L987 186L993 195L984 199L982 210L977 211L981 231L1017 242Q1033 247 1043 274L1055 295L1071 324
      Q1076 335 1060 348L1027 390Q1018 404 1001 401L1008 420Q1019 471 1011 510L1011 552Q1031 601 1019 655
      L1037 682Q1043 700 997 693L994 672L998 658Q997 615 984 588L969 540L963 507L955 447L945 508
      Q946 544 934 555Q950 591 932 621L933 658L943 676L887 687L876 678L911 657Q914 625 905 590
      Q903 573 910 551L904 510Q894 466 904 419L908 406Q892 399 886 379L881 361L876 324
      L890 282Q895 252 914 250L938 241L937 226L915 209Z
      M1008 312L1033 328Q1023 357 1006 375L995 371L994 356L1006 316Z
      M902 333L910 326L916 362L915 370L912 370L908 344Z`),'evenodd')
  c.drawImage(cover,0,0)
}

// Decode and colour the illustration once for the actor. Every view, including
// the game's preview, samples the same pose without owning a second timeline.
export function animationArtist(paint,model) {
  const kit=kitFor(model)
  const profile=rigs[model.avatar]
  // Only these three collars sample the original full-body illustration.
  const needsChest=!kit.clubTop && ((model.avatar===1 && model.suit===2) ||
    (model.avatar===3 && model.suit===3) || (model.avatar===4 && model.suit<2))
  const actor={model,kit,
    sleeves:kit.clubTop?{...model,suit:kit.clubTop==='tee'?2:3}:null,
    palette:materials(model),print:kit.clubTop?null:shirtPrint(kit,model.avatar),dots:screen()}
  let source
  return (canvas,{id,time,build,zoom=0,rig=false,reference=false,cover,thumbnail=false,view,lineup=false,growth,resting=false,mood,onFit})=>{
    // Avoid allocating two full-size body canvases for every roster thumbnail.
    if(!actor.texture && (zoom!==2 || needsChest)){
      const texture=document.createElement('canvas')
      texture.width=1024
      texture.height=1540
      paint(texture,{...model,board:0,fins:0,buoy:0,resistance:0,paddles:0},'source',{...kit,watch:0,band:0})
      actor.texture=texture
      actor.waist=waistLayer(model)
    }
    const pose=poseAt(id,time,build,model,resting)
    const c=canvas.getContext('2d')
    const {width,height}=canvas
    const gesture=reactions[id]
    const top=gesture?-55:{idle:-55,glasses:-55,wave:-90,cheer:-232,streamline:-285}[id]
    const [x,y,size]=fittings[model.avatar].face
    const bottom=model.fins?1572:1556
    // Hold the camera still for the entire clip, including the widest frame.
    const extra=lineup || model.avatar===4?180:0
    const widen=Math.min(1,time*7,(1-time)*7)
    const span=gesture?766+(gesture.span-766+(id==='flex'&&model.avatar===4?110:0))*widen*widen*(3-2*widen):growth?
      {idle:766,glasses:940,wave:1510,cheer:1440,streamline:1650}[id]:
      {idle:716,glasses:805+extra,wave:1200+extra,cheer:1140+extra,streamline:1296+extra}[id]
    const hand=pose.arms[id==='glasses' && model.avatar!==1?0:1]
    const [cx,cy,w,h]=thumbnail?[id==='wave'?653:504,(top+692)/2,id==='wave'?945:742,692-top]:
      zoom===3?[(hand.wrist.x+hand.tip.x)/2,(hand.wrist.y+hand.tip.y)/2,390,400]:
      zoom===2?[x+size/2,y+size/2,size+55,size+85]:zoom===1?[505,332,800,807]:
      [502,(top+bottom)/2,view==='team'?665:span,bottom-top]
    // Both sides of a development comparison keep the same framing at
    // every month. Leave space for the largest silhouette and lifted hands.
    const scale=Math.min(width/w,height/h)/(growth?1.13:1)
    c.clearRect(0,0,width,height)
    c.save()
    const floor=!zoom && !thumbnail && (lineup || view==='stage' || growth)
    c.translate(width/2,floor?height-h*scale/2:height/2)
    c.scale(scale,scale)
    c.translate(-cx,-cy)
    c.lineJoin=c.lineCap='round'
    if(!zoom && !thumbnail){
      if(growth)scaleAt(c,512,1520,growth)
      fitSwimmer(c,model,view==='team')
      if(onFit)onFit(canvas,c.getTransform())
      if(!view){
        c.save()
        c.translate(484,1478)
        c.scale(1,.15)
        const glow=c.createRadialGradient(0,0,20,0,0,399)
        glow.addColorStop(0,'#000922da')
        glow.addColorStop(.64,'#041336aa')
        glow.addColorStop(.76,'#03edff55')
        glow.addColorStop(.78,'#74faffd6')
        glow.addColorStop(.8,'#03edff44')
        glow.addColorStop(1,'#00cbff00')
        c.fillStyle=glow
        c.fillRect(-400,-400,800,800)
        c.restore()
      }
    }
    if(reference && cover && model.avatar===1)coverLeo(c,cover)
    else if(reference){
      if(!source){
        source=document.createElement('canvas')
        source.width=1024
        source.height=model.fins?1570:1540
        paint(source,model,'source')
      }
      c.drawImage(source,0,0)
    }else{
      const expression=mood??gesture?.mood??(resting&&id==='idle'?'rest':id==='cheer'?'win':id==='streamline'?'focus':'idle')
      // Supersample fine hair and brow strokes only for the large portrait.
      const density=zoom===2 && scale>1.15 ? 2 : 1
      if(!actor.head||actor.expression!==expression||actor.density!==density){
        actor.head=makeHead(paint,expressiveModel(model,expression),profile.neck,density)
        actor.density=density
        actor.expression=expression
      }
      paintPose(c,actor,pose,id,resting&&id==='idle'?time:0)
      if(rig)joints(c,pose,scale/(width/(canvas.clientWidth||width)))
    }
    c.restore()
  }
}
