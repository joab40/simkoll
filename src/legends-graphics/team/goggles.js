import { clipOutsideCap } from './cap.js'
import { drawDavidEmerald } from '../david/headgear.js'
import { goggles } from '../goggle-styles.js'
import { faceLandmarks } from '../face/rig.js'
import { irises } from '../leo/fabric.js'

const ink='#070e21'
// Local coordinates are measured from the bridge. The outer corner is
// the attachment point, not the centre of a flat, symmetrical lens.
const shells={
  sweep:[
    'M8 -5Q9 -16 28 -16Q45 -16 62 -22L65 -8Q62 8 42 17C26 24 11 15 8 -5Z',
    'M10 -5Q11 -13 27 -12Q47 -13 61 -18Q61 2 43 12C26 21 13 13 10 -5Z',
  ],
  wing:[
    'M8 -6C11 -26 46 -14 66 -16L65 -5Q54 0 46 12C30 31 5 13 8 -6Z',
    'M10 -6C13 -20 36 -15 58 -10C51 -4 42 11 23 10Q9 9 10 -6Z',
  ],
  edge:[
    'M8 -7Q13 -21 38 -17L65 -13L64 -5L46 14L32 20L17 14Q6 10 8 -7Z',
    'M11 -6Q16 -18 36 -14L58 -10L44 6L29 14L16 10Q9 6 11 -6Z',
  ],
  blade:[
    'M8 -10Q15 -16 30 -16L65 -20L65 -7L43 12Q18 32 8 -10Z',
    'M10 -8Q16 -13 30 -12L63 -17L62 -7L40 11Q18 26 10 -8Z',
  ],
  cup:[
    'M10 -3C11 -16 25 -22 45 -17Q63 -14 62 2C58 19 34 22 21 13Q10 7 10 -3Z',
    'M12 -3C13 -14 26 -18 39 -13C55 -6 51 9 38 13C27 16 11 10 12 -3Z',
  ],
}
function fill(c,path,paint,width=0){
  const p=new Path2D(path)
  c.fillStyle=paint
  c.fill(p)
  if(width){c.strokeStyle=ink;c.lineWidth=width;c.stroke(p)}
}
function line(c,path,color,width){
  c.strokeStyle=color
  c.lineWidth=width
  c.stroke(new Path2D(path))
}
function gradient(c,colors,x1,y1,x2,y2){
  const g=c.createLinearGradient(x1,y1,x2,y2)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
}
function lens(c,style,side){
  const {compact,shape,frame,colors,alpha}=style
  const [shell,window]=shells[shape]
  const clear=colors[0].length===9
  c.save()
  c.translate(0,2.4)
  fill(c,shell,'#110f2944')
  c.restore()
  fill(c,shell,gradient(c,clear?['#acc8fb7a','#111c371a','#101c3375']:[frame,frame,ink,frame,ink],30,-16,35,23),2.3)
  if(compact){
    fill(c,'M28 -17Q60 -17 61 2Q57 16 35 17C55 10 51 -13 28 -17',clear?'#6c8cbe55':gradient(c,[frame,'#172541',frame],50,-17,50,18))
    line(c,'M45 -15L52 -12M45 14Q55 11 58 6','#fff9',1.4)
    line(c,'M48 1L58 0',ink,2.1)
    fill(c,'M56 -4L60 -4L60 3H56Z',style.band,1)
  }else{
    if(shape==='wing'||shape==='edge'){
      fill(c,'M15 7Q23 15 34 12L55 -6Q45 13 32 17Q21 15 15 7',
        gradient(c,shape==='edge'?['#ff9b0a','#fff793','#953110','#71c5ff']:['#8266fc','#ffbdea','#91fff4','#08aecc'],18,8,50,6))
    }
    line(c,'M14 -12Q21 -18 40 -15','#fff9',1.6)
  }
  c.save()
  c.globalAlpha*=alpha
  fill(c,window,gradient(c,colors,side===1?10:59,-5,side===1?59:10,4),1.25)
  c.restore()
  c.save()
  c.clip(new Path2D(window))
  fill(c,'M8 3Q36 -8 63 0V-22H8Z','#07133628')
  fill(c,'M8 -6Q24 -10 55 -7Q29 -14 8 -9Z','#fff8')
  fill(c,side===1?'M38 -21H47L31 14H27ZM49 -21H52L37 14H35Z':'M33 -20H41L30 15H27ZM26 -20H30L21 11H19Z','#ffffff46')
  fill(c,'M17 -8Q20 -13 32 -10L22 -8ZM21 9Q32 17 42 9Q30 19 21 9','#fff9')
  c.restore()
}

function bridge(c,{compact,bridge}){
  if(compact){
    line(c,'M-12 -4Q0 -7 12 -4',ink,5.4)
    line(c,'M-10 -4Q0 -6 10 -4',bridge,3.8)
    line(c,'M-8 -5L8 -6','#fff9',1.1)
    fill(c,'M-12 -7H-9V-2H-12ZM9 -7H12V-2H9Z','#e7effe',.9)
  }else{
    fill(c,'M-10 -10Q0 -5 10 -10L8 1Q0 -3 -8 1Z',bridge,1.8)
    line(c,'M-8 -8Q0 -5 8 -8','#fff8',1.6)
  }
}
function pair(c,style,left,right,height,profile=false){
  for(const side of [-1,1]){
    c.save()
    const scale=side===1?right:left
    c.translate(8*side,0)
    c.transform(side*scale,profile && side===1?-.10:0,0,height,0,0)
    c.translate(-8,0)
    lens(c,style,side)
    c.restore()
  }
  bridge(c,style)
}

// Each temple is measured on its own portrait. The near band is fixed
// above the ear. The far side disappears behind the projected outer cup.
// [bridge x, y, roll, left scale, right scale, height, temple x, y]
const fits=[
  [[534,128,.08,1.05,.82,.86,405,170],[538,191,.085,1.08,.78,.91,432,185]],
  [[459,66,-.18,.83,1,.87,571,103],[466,131,-.18,.84,1,.93,547,115]],
  [[548,79,.24,1,.74,.87,409,105],[545,137,.29,1.04,.74,.91,451,113]],
  [[522,65,.14,.95,.72,.83,398,95],[522,127,.16,.96,.70,.87,448,111]],
  [[594,96,0,1.08,.32,.88,402,110],[594,150,0,1.08,.32,.92,456,135]],
]
export function goggleFit(model,position){
  const {avatar}=model
  const base=fits[avatar][position]
  if(!position || !model.face)return base
  const eyes=irises[avatar]
  const [[x,y],[u,v]]=faceLandmarks(model,eyes)
  const [[ax,ay],[bx,by]]=eyes
  const [cx,cy,angle,left,right,height,tx,ty]=base
  const scale=Math.min(1.09,Math.max(.91,(u-x)/(bx-ax)))
  return [cx+(x-ax+u-bx)/2,cy+(y-ay+v-by)/2,angle,left*scale,right*scale,height,tx,ty]
}
export function drawGoggles(c,model,kit){
  const style=goggles[kit.goggles]
  if(!style)return
  if(model.avatar===4 && kit.goggles===4)return drawDavidEmerald(c,kit)
  const [x,y,a,l,r,h,temple,ty]=goggleFit(model,kit.position)
  // Anchor the band inside the shell and let the hem trim it. A fixed
  // exposed endpoint would leave the strap floating on a narrow head.
  const hidden=[417,562,421,414,444]
  const tx=kit.cap&&kit.position?hidden[model.avatar]:!kit.cap&&!kit.position&&model.avatar===4?424:temple
  const side=model.avatar===1?1:-1
  const end=side*(8+(style.compact?50:53)*(side===1?r:l))
  const dy=style.compact?0:-9*h
  const px=x+end*Math.cos(a)-dy*Math.sin(a),py=y+end*Math.sin(a)+dy*Math.cos(a)
  c.save()
  c.lineJoin='round'
  c.lineCap='round'
  c.save()
  if(kit.position && kit.cap)clipOutsideCap(c,model.avatar)
  for(const split of [-1,1]){
    const path='M'+tx+' '+(ty+split*4)+'L'+px+' '+(py+split*1.6)
    line(c,path,ink,style.compact?5.2:7.8)
    line(c,path,style.band,style.compact?2.8:5.1)
  }
  if(!style.compact){
    const path='M'+(px*.62+tx*.38)+' '+(py*.62+ty*.38)+'L'+px+' '+py
    line(c,path,style.frame,9)
    line(c,path,'#fff5',2)
  }
  c.restore()
  c.translate(x,y)
  c.rotate(a)
  pair(c,style,l,r,style.compact?h*.92:h,model.avatar===4)
  c.restore()
}

// Catalog and fitting room share the exact same lens, rim and bridge.
export function drawGoggleProduct(c,id){
  const style=goggles[id]
  if(!style)return
  const {width,height}=c.canvas
  c.clearRect(0,0,width,height)
  c.save()
  c.translate(width/2,height*.65)
  const s=Math.min(width/152,height/86)
  c.scale(s,s)
  c.rotate(-.07)
  c.lineJoin='round'
  c.lineCap='round'
  for(const y of [-52,-40]){
    const band='M-58 -3C-93 '+y+' 93 '+y+' 58 -3'
    line(c,band,ink,style.compact?5:9)
    line(c,band,style.band,style.compact?3:6)
    line(c,band,'#a8c3dc77',1.5)
  }
  pair(c,style,1,1,1)
  c.restore()
}

export function drawNeckGoggles(c,id,x,y){
  const style=goggles[id]
  if(!style)return
  c.save()
  c.translate(x,y-29)
  const band='M-58 -55Q-53 -35 -44 -7Q-2 7 47 -8L57 -54'
  line(c,band,ink,11)
  line(c,band,style.band,6)
  line(c,band,'#a8c3dc77',1.8)
  c.scale(.82,.87)
  c.rotate(-.07)
  pair(c,style,1,1,1)
  c.restore()
}
