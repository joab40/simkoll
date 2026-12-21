import { wrist } from '../leo/render.js'
import { at, fill, gradient, ink, line, skin } from './ink.js'

// One outer ink pass around the connected shapes keeps the inside of a
// bending elbow clean. Lighting and the elbow crease are painted separately.
function armPaths(size) {
  const b=49+size*10, f=38+size*5
  const upper=new Path2D(`M-49 32 Q-${b+6} 73 -${b} 111 Q-${b-3} 150 -35 179
    C-35 226 35 230 36 183 Q${b+2} 138 ${b} 97 L53 32Z`)
  const lower=new Path2D(`M-34 -6 Q-25 -37 6 -34 Q37 -31 36 2
    C${f+6} 52 24 118 26 172 C26 203 -25 203 -25 172 C-23 120 -${f+15} 79 -34 -6Z`)
  return {upper,lower}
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

function hand(c,arm,outline) {
  const {fist,spread,hand,stretch}=arm
  const grip=Math.max(0,1-Math.abs(hand+1.43))
  const palm=new Path2D('M-24 0 Q-24 8 -34 26 Q-42 44 -30 51 Q1 67 31 52 Q41 36 25 6 C25 -29 -24 -30 -24 0Z')
  const fingers=[.88,1,.95,.75].map((length,i)=>{
    const x=(i-1.5)*(16+grip*3-stretch*2)
    const y=43-Math.abs(i-1)*3
    const dy=((65-6*grip)*length)*(1-fist)+13*fist
    const dx=(i-1.5)*(spread*14+grip*4)+grip*17+fist*5
    const stroke=new Path2D()
    stroke.moveTo(x,y)
    stroke.quadraticCurveTo(x+(dx-grip*15)*.6,y+dy*.57,x+dx,y+dy)
    return stroke
  })
  const thumb=new Path2D()
  thumb.moveTo(-21,21)
  thumb.quadraticCurveTo(-46-spread*12,32,-45-spread*17+fist*20+stretch*13,48)
  thumb.lineTo(-39-spread*26+fist*41+stretch*12,72+grip*4-fist*26)
  if(outline){
    line(c,palm,ink,9)
    fingers.forEach(d=>line(c,d,ink,24))
    line(c,thumb,ink,27)
    return
  }
  fill(c,palm,gradient(c,-34,5,39,30,skin,'#ffc794','#f19b64'))
  fingers.forEach((d,i)=>{
    line(c,d,'#752d1f',18)
    line(c,d,i===3?'#ffa96e':skin,14)
    line(c,d,'#ffe2b560',5)
  })
  fill(c,'M-29 22Q-42 31 -30 49Q-9 37 29 53Q41 35 24 18Q6 10 -29 22',skin)
  line(c,thumb,'#692515',22)
  line(c,thumb,skin,18)
  fill(c,'M-27 4Q-31 16 -36 32Q-23 39 -5 24L-1 14',skin)
  line(c,'M-34 34Q-26 16 -13 14M-23 39L-17 38','#ffe4ba',4)
  if(fist>.01){
    c.globalAlpha=fist
    fill(c,'M-34 40Q-31 31 -21 35L24 36Q35 36 34 47Q31 56 24 55L-23 51Z','#eb945c',2)
    line(c,'M-17 36L-16 50M0 37L2 52M17 37L19 52','#a24624',2)
    line(c,'M-29 31Q-20 47 -1 41','#8c391c',22)
    line(c,'M-29 31Q-20 47 -1 41',skin,17)
    c.globalAlpha=1
  }
  if(spread>.35)line(c,'M-20 27Q-7 32 -9 43M-4 22Q4 32 22 31','#cf714b88',2.4)
}

export function paintArm(c,arm,build,kit) {
  const {shoulder,elbow,wrist:joint,side,a,b,hand:angle}=arm
  const {upper,lower}=armPaths(build.arms)
  const humerus=draw=>at(c,shoulder,side,a,draw)
  const forearm=draw=>at(c,elbow,side,b,draw)
  const palm=draw=>at(c,joint,side,angle,draw)
  humerus(()=>line(c,upper,ink,10))
  forearm(()=>line(c,lower,ink,10))
  palm(()=>hand(c,arm,true))
  humerus(()=>{
    fill(c,upper,gradient(c,-52,100,51,100,'#e78a59',skin,'#ffcb94'))
    fill(c,'M-51 63L49 71L43 113Q-13 100 -29 148L-23 128L-44 152Z','#ca593363')
    line(c,'M42 97Q43 133 32 162','#ffefd2',4)
  })
  forearm(()=>{
    fill(c,lower,gradient(c,-40,32,38,34,'#f79d65',skin,'#ffca91'))
    fill(c,'M30 2Q43 36 14 95L28 55L20 57Q31 34 30 2M-34 5Q-39 52 -21 85L-28 44Z','#e9784355')
    line(c,'M32 13Q36 24 32 41M31 49L29 54','#fff0d3',4)
    if(Math.abs(a-b)>.28){
      c.globalAlpha=Math.min(1,(Math.abs(a-b)-.28)*1.3)
      c.scale(a>b?1:-1,1)
      fill(c,'M-37 19Q-20 3 -8 0Q-26 1 -37 12M-34 10L-27 1L-30 13','#ac4d30')
    }
  })
  humerus(()=>sleeve(c,build.arms,kit))
  palm(()=>hand(c,arm,false))
  forearm(()=>wrist(c,side>0?{...kit,band:0}:{...kit,watch:0},{watch:[0,137,0],band:[0,137,0]}))
}
