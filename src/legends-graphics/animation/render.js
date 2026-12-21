import { drawFabricPattern } from '../leo/fabric.js'
import { leoArtist } from '../leo/render.js'
import { paintArm } from './arm.js'
import { collar, face, legs, torso } from './body.js'
import { poseAt } from './motion.js'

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
function screen(c) {
  const tile=document.createElement('canvas')
  tile.width=tile.height=6
  const p=tile.getContext('2d')
  p.fillStyle='#3805101c'
  p.fillRect(0,0,2,2)
  p.fillRect(3,3,2,2)
  p.fillStyle='#ffffff18'
  p.fillRect(3,0,2,2)
  p.fillRect(0,3,2,2)
  return c.createPattern(tile,'repeat')
}

function shirtPrint(kit) {
  if(kit.pattern==='plain')return null
  const sheet=document.createElement('canvas')
  sheet.width=400
  sheet.height=442
  const c=sheet.getContext('2d')
  c.translate(-300,-250)
  c.fillStyle=kit.trim
  drawFabricPattern(c,kit.pattern)
  return sheet
}

function paintPose(c,art,pose,kit,dots,print) {
  legs(c,art,pose.build,kit)
  torso(c,pose,kit,print)
  for(const arm of pose.arms)paintArm(c,arm,pose.build,kit)
  collar(c,art,pose,kit)
  c.save()
  c.globalCompositeOperation='source-atop'
  c.fillStyle=dots
  c.fillRect(-120,-220,1260,920)
  c.restore()
  face(c,art,pose,kit)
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

// One wardrobe texture per studio, shared by the playback and all thumbnails.
// Never recolour the illustration in the frame loop.
export function animationArtist(image) {
  const texture=document.createElement('canvas')
  texture.width=1024
  texture.height=1540
  const paint=leoArtist(image)
  let current,dots,print
  return (canvas,{id,time,kit,build,zoom=0,rig=false,reference=false,cover,thumbnail=false})=>{
    if(!reference && kit!==current){
      paint(texture,{...kit,watch:0,band:0})
      print=shirtPrint(kit)
      current=kit
    }
    const pose=poseAt(id,time,build)
    const c=canvas.getContext('2d')
    const {width,height}=canvas
    const top={idle:-55,wave:-62,cheer:-218,streamline:-240}[id]
    const [cx,cy,w,h]=thumbnail?[504,(top+692)/2,660,692-top]:
      zoom===2?[482,160,368,411]:zoom===1?[505,332,800,807]:
      [502,(top+1556)/2,id==='idle'?716:1232,1556-top]
    const scale=Math.min(width/w,height/h)
    c.clearRect(0,0,width,height)
    c.save()
    c.translate(width/2,height/2)
    c.scale(scale,scale)
    c.translate(-cx,-cy)
    c.lineJoin=c.lineCap='round'
    if(!zoom && !thumbnail){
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
    if(reference && cover)coverLeo(c,cover)
    else if(reference)c.drawImage(image,0,0)
    else {
      paintPose(c,texture,pose,kit,dots??=screen(c),print)
      if(rig)joints(c,pose,scale/(width/(canvas.clientWidth||width)))
    }
    c.restore()
  }
}
