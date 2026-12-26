import { davidUpper, davidForearm, davidBicep, davidLower } from './david.js'
import { swimShoulder } from './swim-trunk.js'
import { clubSleeve } from './club-wear.js'
import { paintHand } from './hand.js'
import { wrist } from '../leo/render.js'
import { at, fill, gradient, ink, line } from './ink.js'

// The visible shoulder is a continuous contour from collarbone to elbow
// and back to the armpit. Transform the torso landmarks into arm space:
// an overhead reach exposes the underarm, never a rotating end cap.
function shoulderContour(arm,pose,width,length,b,model) {
  const {suit,avatar}=model
  const fitted=!!model.design?.clubTop
  const swimmer=suit<2 && [1,3].includes(avatar)
  const {side,a,shoulder,reach}=arm
  const u=(shoulder.x-pose.chest.x)*side,v=shoulder.y-pose.chest.y
  const sin=Math.sin(a),cos=Math.cos(a)
  const point=(x,y)=>[(cos*(x-u)-sin*(y-v))/width,(sin*(x-u)+cos*(y-v))/length].join(' ')
  if(avatar===4 && suit<2)return davidUpper(arm,pose,point,u,v)
  const lift=Math.max(0,Math.min(1,(a-1.42)/1.44))
  const tuck=Math.max(0,1-a/.72)
  const armpit=u-15-51*tuck+42*lift
  const y=69-45*lift
  const cap=(fitted?57:suit>=2?65:55)+pose.build.arms*6+(u-120)*.17
  const chest=swimmer?point(24,-32):fitted?point(44,-89):point(32,-83)
  const slope=swimmer?point(...swimShoulder(arm,pose)):point(u-49-lift*17,v-cap-6*lift-(fitted?11:0))
  const crown=point(u-14-lift*42,v-cap-13*lift)
  const limb=fitted && suit===3?`Q${b-3} 110 ${b-9} 125L${b-5} 139L${b-10} 150
    Q${b-4} 194 32 213Q0 232 -39 204L-46 182L-49 157L-42 146L-49 129L-${b} 96`:
    suit===2?`L${b} 109 Q0 96 -${b} 109 L-${b} 96`:
    suit===3?`L62 99L55 120L61 148Q64 188 42 212Q-21 260 -48 198L-58 168L-55 126L-62 121L-61 96`:
    `Q${b+6} 133 36 183 C35 230 -35 226 -35 179 Q-${b+2} 138 -${b} 96`
  const contour=`M${chest} Q${swimmer?point(52,-40):fitted?point(76,-81):point(57,-65)} ${slope}
    C${crown} ${cap+20-21*lift} ${-54+85*lift} ${b} 77
    ${limb}
    C-${b} 65 ${point(armpit+22+reach*8-12*tuck,y-32)} ${point(armpit,y)}
    Q${point(armpit-9,y+19)} ${point(52,104)}`
  return {upper:new Path2D(contour+`L${point(22,0)}Z`),outer:contour}
}

function armPaths(arm,pose,width,length,model,frontOnly) {
  const size=pose.build.arms
  const b=49+size*9, f=38+size*5
  const jacket=model.suit===3
  const david=model.avatar===4 && !jacket
  const fitted=!!model.design?.clubTop
  const lower=david?davidForearm(size):model.avatar===3&&model.suit<2?davidForearm(size-.6):jacket && fitted?
    new Path2D('M-42 -10Q0 -62 43 -10L47 20L43 38L46 50Q47 75 37 108L39 119L34 137L34 164H-33L-35 142L-39 130L-36 115Q-49 72 -47 57L-42 39L-46 24Z'):
    jacket?new Path2D('M-47 -14Q1 -68 50 -11L54 32L49 48L52 76L47 100L48 132L38 155L37 166H-36L-40 139L-48 131L-46 103L-56 68L-52 31Z'):
    new Path2D(`M-34 -6 Q-25 -37 6 -34 Q37 -31 36 2
    C${f+6} 52 24 118 26 172 C26 203 -25 203 -25 172 C-23 120 -${f+15} 79 -34 -6Z`)
  if(frontOnly)return {lower}
  if(model.suit!==2)return {...shoulderContour(arm,pose,width,length,jacket?(fitted?54+size*8:61):b,model),lower}
  const sleeve=shoulderContour(arm,pose,width,length,b+(fitted?4:9),model)
  const upper=new Path2D(`M-${b} 80 Q-${b+2} 138 -35 179 C-35 226 35 230 36 183 Q${b+6} 133 ${b} 80Z`)
  return {upper,lower,outer:upper,sleeve}
}

function sleeve(c,{upper:shape,outer},kit,avatar) {
  fill(c,shape,kit.clubTop?'#faf8f3':kit.shirt)
  line(c,outer,ink,5)
  c.save()
  c.clip(shape)
  if(kit.clubTop){
    fill(c,shape,gradient(c,-50,0,50,9,'#35437099','#49599030','#ffffff55','#fff'))
    fill(c,'M-67 0L-6 69L-40 54L-13 81L-30 88L-2 104L-65 116Z','#4a548557')
    line(c,'M-60 93Q0 79 60 93','#8c95b2',3)
    c.restore()
    return
  }
  fill(c,shape,gradient(c,-60,10,66,9,'#020624b3','#01092d05','#466ad228','#d6e8ff40'))
  if(avatar!==1)line(c,'M-49 -70Q32 -54 34 8L34 97',kit.trim,12)
  fill(c,'M-69 1Q-33 42 -26 58L-17 74L-40 61L-6 79L-68 100Z','#0108265c')
  fill(c,'M40 43L68 32L49 51L64 47Q55 56 26 60Z','#0a133944')
  line(c,'M-70 93Q0 80 70 93 M26 53Q59 51 71 42','#02082199',2.4)
  c.restore()
}

function jacketSleeve(c,path,kit,lower) {
  if(kit.clubTop)return clubSleeve(c,path,lower,kit.clubTop==='legend')
  fill(c,path,kit.shirt)
  c.save()
  c.clip(path)
  fill(c,path,gradient(c,-60,12,56,-20,'#14225b77','#34479a29','#ffffff29','#162c705e'))
  line(c,lower?'M40 -3Q37 58 22 161':'M-73 -55Q38 -32 38 60L33 192',kit.trim,21)
  fill(c,lower?'M-52 49L27 17L-16 51L6 47L-53 93ZM-42 102L13 85L-19 108L4 105L-34 134Z':
    'M-65 33L-32 64L-49 10L13 115L-14 95L6 137L-53 83ZM44 97L-15 175L35 134L15 174L56 137Z','#141c6944')
  line(c,lower?'M-47 8L-11 0L9 6M-42 73L-20 62':'M-12 -44Q37 -40 39 15M-44 133L-14 152','#fff9',5)
  if(lower){
    line(c,'M-49 137Q0 148 45 136',ink,4)
    line(c,'M-45 153H46',kit.trim,8)
  }
  c.restore()
}

export function paintArm(c,arm,pose,kit,art,frontOnly=false) {
  const {skin:tones,model}=art
  const {shadow,mid,light,deep,rim}=tones
  const {shoulder,elbow,wrist:joint,side,a,b,hand:angle}=arm
  const jacket=model.suit===3
  const david=model.avatar===4 && !jacket
  const outline=david?tones.ink:ink
  const {width}=arm
  const l1=Math.hypot(elbow.x-shoulder.x,elbow.y-shoulder.y)
  const {upper,lower,outer,sleeve:shirt}=armPaths(arm,pose,width,l1/183,model,frontOnly)
  const l2=Math.hypot(joint.x-elbow.x,joint.y-elbow.y)
  const part=(joint,angle,w,h)=>draw=>at(c,joint,side,angle,()=>{
    c.scale(w,h)
    draw()
  })
  const humerus=part(shoulder,a,width,l1/183)
  const forearm=part(elbow,b,width,l2/169)
  const palm=part(joint,angle,width,1)
  if(!frontOnly)humerus(()=>line(c,outer,outline,david?7:8))
  forearm(()=>{
    if(frontOnly)c.clip(new Path2D('M-80 32H80V210H-80Z'))
    line(c,lower,outline,david?7:10)
  })

  if(!frontOnly)humerus(()=>{
    if(jacket)return jacketSleeve(c,upper,kit,false)
    if(david || (model.suit<2 && [1,3].includes(model.avatar)))return davidBicep(c,upper,arm,tones)
    fill(c,upper,gradient(c,-53,93,55,59,shadow,mid,mid,light))
    c.save()
    c.clip(upper)
    fill(c,'M-66 -12Q-28 -44 21 -34Q-9 -32 -26 -7L-29 17L-14 11Q-46 50 -29 100L-44 78L-45 112L-69 114Z',deep+'67')
    fill(c,'M-53 21Q-19 31 13 70L-16 57L-25 46Q-43 97 -26 144L-18 125L-29 167L-50 183Z',deep+'8a')
    fill(c,'M-45 33Q-9 -6 22 6L14 0L45 8Q42 40 10 66Q-29 47 -45 33',light+'33')
    fill(c,'M-18 140Q24 131 42 98L24 148L8 156L13 144L-17 153Z',deep+'5c')
    fill(c,'M-12 -33Q30 -46 48 -6Q39 -22 27 -21L30 -17Z',rim+'aa')
    line(c,'M42 97Q43 133 32 162',rim,4)
    if(arm.reach>0){
      c.globalAlpha=arm.reach
      fill(c,'M-49 -102Q-3 -32 -26 76L-16 46Q-14 102 23 125Q-7 32 15 -52Z',deep+'55')
      line(c,'M-44 -61Q-5 -12 -23 62',shadow,4)
    }
    c.restore()
  })
  if(!frontOnly){
    if(model.suit===2)humerus(()=>sleeve(c,shirt,kit,model.avatar))
    return
  }
  palm(()=>paintHand(c,arm,true,tones,outline))
  forearm(()=>{
    if(jacket)return jacketSleeve(c,lower,kit,true)
    if(david || (model.suit<2 && [1,3].includes(model.avatar)))return davidLower(c,lower,arm,tones)
    fill(c,lower,gradient(c,-40,32,40,34,shadow,mid,mid,light))
    fill(c,'M30 2Q43 36 14 95L28 55L20 57Q31 34 30 2M-34 5Q-39 52 -21 85L-28 44Z',deep+'55')
    line(c,'M32 13Q36 24 32 41M31 49L29 54',rim,4)
    fill(c,'M-34 40L-22 60L-30 20L-9 101L-14 80L-23 142Z',deep+'66')
    if(Math.abs(a-b)>.28){
      c.globalAlpha=Math.min(1,(Math.abs(a-b)-.28)*1.3)
      c.scale(a>b?1:-1,1)
      fill(c,'M-37 19Q-20 3 -8 0Q-26 1 -37 12M-34 10L-27 1L-30 13',deep)
    }
  })
  palm(()=>paintHand(c,arm,false,tones,outline))
  forearm(()=>wrist(c,side>0?{...kit,band:0}:{...kit,watch:0},{watch:[0,137,0],band:[0,137,0]}))
}
