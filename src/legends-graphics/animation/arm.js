import { wrist } from '../leo/render.js'
import { at, fill, gradient, ink, line } from './ink.js'

// One outer ink pass around the connected shapes keeps the inside of a
// bending elbow clean. Lighting and the elbow crease are painted separately.
function armPaths(size,jacket) {
  const b=49+size*9, f=38+size*5
  if(jacket)return {
    upper:new Path2D('M-42 -34Q0 -86 55 -32Q70 -13 60 49L62 99L55 120L61 148Q64 188 42 212Q-21 260 -48 198L-58 168L-55 126L-62 121Z'),
    lower:new Path2D('M-47 -14Q1 -68 50 -11L54 32L49 48L52 76L47 100L48 132L38 155L37 166H-36L-40 139L-48 131L-46 103L-56 68L-52 31Z'),
  }
  const outer=`M-49 32 Q-${b+8} 73 -${b} 111 Q-${b-3} 150 -35 179
    C-35 226 35 230 36 183 Q${b+2} 138 ${b} 97 L48 71 Q67 34 56 -5 Q49 -41 6 -51`
  const upper=new Path2D(outer+'Q-59 -65 -49 32Z')
  const lower=new Path2D(`M-34 -6 Q-25 -37 6 -34 Q37 -31 36 2
    C${f+6} 52 24 118 26 172 C26 203 -25 203 -25 172 C-23 120 -${f+15} 79 -34 -6Z`)
  return {upper,lower,outer}
}

function sleeve(c,size,kit) {
  const w=56+size*9
  const shape=new Path2D(`M-${w} 109 Q0 96 ${w} 109 L${w+3} 59
    Q${w+7} 55 ${w+5} 43 C${w+17} -54 33 -71 -5 -69 C-62 -66 -76 -2 -${w+5} 49 Z`)
  fill(c,shape,kit.shirt,6)
  c.save()
  c.clip(shape)
  fill(c,shape,gradient(c,-60,10,66,9,'#020624b3','#01092d05','#466ad228','#d6e8ff40'))
  fill(c,'M-69 1Q-33 42 -26 58L-17 74L-40 61L-6 79L-68 100Z','#0108265c')
  fill(c,'M40 43L68 32L49 51L64 47Q55 56 26 60Z','#0a133944')
  line(c,'M-70 93Q0 80 70 93 M26 53Q59 51 71 42','#02082199',2.4)
  c.restore()
}

function hand(c,arm,outline,tones) {
  const {mid:skin,light,rim,shadow,deep}=tones
  const {fist,spread,hand,stretch,relax}=arm
  c.scale(1-.21*relax,1+.17*relax)
  const grip=Math.max(0,1-Math.abs(hand+1.43))
  const palm=new Path2D('M-24 0 Q-24 8 -34 26 Q-42 44 -30 51 Q1 67 31 52 Q41 36 25 6 C25 -29 -24 -30 -24 0Z')
  const fingers=[.88,1,.95,.75].map((length,i)=>{
    const x=(i-1.5)*(16+grip*3-stretch*2)
    const y=42-Math.abs(i-1)*3
    const dy=((65-6*grip)*length)*(1-fist)+13*fist-9*relax
    const dx=(i-1.5)*(spread*14+grip*4)+grip*17+fist*5-relax*(28+i*3)
    const stroke=new Path2D()
    stroke.moveTo(x,y)
    stroke.quadraticCurveTo(x+(dx-grip*15)*.6+relax*29,y+dy*.57+relax*15,x+dx,y+dy)
    return stroke
  })
  const thumb=new Path2D()
  thumb.moveTo(-21,21)
  thumb.quadraticCurveTo(-46-spread*12,32,-45-spread*17+fist*20+stretch*13-relax*5,48)
  thumb.lineTo(-39-spread*26+fist*41+stretch*12-relax*10,72+grip*4-fist*26)
  if(outline){
    line(c,palm,ink,9)
    fingers.forEach(d=>line(c,d,ink,24))
    line(c,thumb,ink,27)
    return
  }
  fill(c,palm,gradient(c,-34,5,39,30,skin,skin,shadow))
  fingers.forEach((d,i)=>{
    line(c,d,deep,18)
    line(c,d,i===3?shadow:skin,14)
    line(c,d,rim+'55',5)
  })
  fill(c,'M-26 8Q-45 42 -27 52Q-16 40 -9 51Q2 40 8 51Q21 39 27 48Q40 35 22 8Z',skin)
  line(c,thumb,deep,22)
  line(c,thumb,skin,18)
  fill(c,'M-27 4Q-31 16 -36 32Q-23 39 -5 24L-1 14',skin)
  line(c,'M-34 34Q-26 16 -13 14M-23 39L-17 38',rim,4)
  if(fist>.35){
    c.globalAlpha=(fist-.35)/.65
    fill(c,'M-34 40Q-31 31 -21 35L24 36Q35 36 34 47Q31 56 24 55L-23 51Z',shadow,2)
    line(c,'M-17 36L-16 50M0 37L2 52M17 37L19 52',deep,2)
    line(c,'M-29 31Q-20 47 -1 41',deep,22)
    line(c,'M-29 31Q-20 47 -1 41',skin,17)
    c.globalAlpha=1
  }
  if(spread>.35)line(c,'M-20 27Q-7 32 -9 43M-4 22Q4 32 22 31','#cf714b88',2.4)
}

function jacketSleeve(c,path,kit,lower) {
  fill(c,path,kit.shirt)
  c.save()
  c.clip(path)
  fill(c,path,gradient(c,-60,12,56,-20,'#14225b77','#34479a29','#ffffff29','#162c705e'))
  line(c,lower?'M40 -3Q37 58 22 161':'M25 -55Q52 -11 33 192',kit.trim,21)
  fill(c,lower?'M-52 49L27 17L-16 51L6 47L-53 93ZM-42 102L13 85L-19 108L4 105L-34 134Z':
    'M-65 33L-32 64L-49 10L13 115L-14 95L6 137L-53 83ZM44 97L-15 175L35 134L15 174L56 137Z','#141c6944')
  line(c,lower?'M-47 8L-11 0L9 6M-42 73L-20 62':'M-12 -44Q37 -40 39 15M-44 133L-14 152','#fff9',5)
  if(lower){
    line(c,'M-49 137Q0 148 45 136',ink,4)
    line(c,'M-45 153H46',kit.trim,8)
  }
  c.restore()
}

export function paintArm(c,arm,build,kit,art,frontOnly=false) {
  const {skin:tones,model}=art
  const {shadow,mid,light,deep,rim}=tones
  const {shoulder,elbow,wrist:joint,side,a,b,hand:angle}=arm
  const jacket=model.suit===3
  const {upper,lower,outer}=armPaths(build.arms,jacket)
  const width=[.87,1,.86,.97,1.14][model.avatar]
  const l1=Math.hypot(elbow.x-shoulder.x,elbow.y-shoulder.y)
  const l2=Math.hypot(joint.x-elbow.x,joint.y-elbow.y)
  const part=(joint,angle,w,h)=>draw=>at(c,joint,side,angle,()=>{
    c.scale(w,h)
    draw()
  })
  const humerus=part(shoulder,a,width,l1/183)
  const forearm=part(elbow,b,width,l2/169)
  const palm=part(joint,angle,width,1)
  if(!frontOnly)humerus(()=>line(c,jacket || model.suit===2 || arm.reach>.4?upper:outer,ink,9))
  forearm(()=>line(c,lower,ink,10))
  palm(()=>hand(c,arm,true,tones))
  if(!frontOnly)humerus(()=>{
    if(jacket)return jacketSleeve(c,upper,kit,false)
    fill(c,upper,gradient(c,-53,93,55,59,shadow,mid,mid,light))
    c.save()
    c.clip(upper)
    fill(c,'M-66 -12Q-28 -44 21 -34Q-9 -32 -26 -7L-29 17L-14 11Q-46 50 -29 100L-44 78L-45 112L-69 114Z',deep+'67')
    fill(c,'M-53 21Q-19 31 13 70L-16 57L-25 46Q-43 97 -26 144L-18 125L-29 167L-50 183Z',deep+'8a')
    fill(c,'M-45 33Q-9 -6 22 6L14 0L45 8Q42 40 10 66Q-29 47 -45 33',light+'33')
    fill(c,'M-18 140Q24 131 42 98L24 148L8 156L13 144L-17 153Z',deep+'5c')
    fill(c,'M-12 -33Q30 -46 48 -6Q39 -22 27 -21L30 -17Z',rim+'aa')
    line(c,'M42 97Q43 133 32 162',rim,4)
    c.restore()
  })
  forearm(()=>{
    if(jacket)return jacketSleeve(c,lower,kit,true)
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
  if(model.suit===2 && !frontOnly)humerus(()=>sleeve(c,build.arms,kit))
  palm(()=>hand(c,arm,false,tones))
  forearm(()=>wrist(c,side>0?{...kit,band:0}:{...kit,watch:0},{watch:[0,137,0],band:[0,137,0]}))
}
