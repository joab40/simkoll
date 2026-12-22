import { fill, gradient, ink, line } from './ink.js'

// Knuckle bend and fingertip in wrist space. Keep the metacarpals long
// when curling the fingers, and stagger the joints along the palm's arch.
const open=[[-44,80,-49,100],[-22,96,-24,126],[8,99,9,137],[35,92,42,125]]
const flat=[[-26,77,-25,102],[-9,86,-8,122],[9,91,9,131],[26,86,26,122]]
const hip=[[-28,77,-18,102],[-8,87,5,116],[11,82,27,110],[30,71,45,91]]
// In the palm plane the fingers retain their spacing. As the hand turns
// edge-on the fingertips overlap, with the index in front of the others.
const relaxed=[[-22,80,-44,104],[-7,84,-31,121],[11,90,-18,130],[29,84,-5,125]]
const curled=[
  [-5,77,-8,94, -15,92,-23,93,-24,101, -17,100,-13,102],
  [-26,99,-31,104, -34,107,-34,110,-31,112, -26,111,-22,112],
  [-35,109,-39,115, -43,123,-36,125,-28,122, -21,119,-18,118],
  [-35,123,-31,130, -28,135,-21,130,-10,127, 5,121,18,109],
]
const adjust=[[-23,63,-21,77],[-7,63,-5,76],[9,75,10,104],[26,76,26,111]]
const closed=[[-29,66,-29,74],[-10,73,-10,83],[11,77,11,87],[31,74,31,83]]
const mix=(a,b,t)=>a+(b-a)*t

export function handPose({spread,fist,relax,touch,stretch,hipGrip,width=1}) {
  const grip=hipGrip*(1-touch)
  const fingers=flat.map((row,i)=>row.map((start,j)=>{
    const extended=mix(start,open[i][j],spread)
    const rest=mix(mix(extended,hip[i][j],grip),relaxed[i][j],relax)
    return mix(mix(rest,adjust[i][j],touch),closed[i][j],fist)
  }))
  const thumb=[
    mix(34+spread*27+fist*4-18*grip-18*touch,-37,relax),
    mix(72-spread*10-21*grip-24*touch-27*fist+stretch*7,87,relax),
  ]
  // A narrower arm still needs room for four fingers. The wrist itself
  // stays the width of the forearm, even on the smallest rig.
  const length=mix(1,1.05+(width-1)*.86,relax)
  return {fingers,thumb,length,width:(1.13-.12*stretch-.11*touch)/Math.sqrt(width)}
}

// Continue the forearm's lighting through the joint. The brighter plane
// of the palm only starts beyond the wrist, even on a raised fist.
function palmSkin(c,path,{shadow,mid,light,tone}){
  fill(c,path,gradient(c,-40,0,40,0,shadow,mid,mid,light))
  fill(c,path,gradient(c,0,0,0,44,tone+'00',tone+'29',light+'55'))
}

function clenched(c,outline,tones,wrist){
  const {mid,light,shadow,deep,rim,tone}=tones
  const shape=`M${-wrist} -5 C-23 23 -41 29 -41 51 L-40 68
    Q-39 79 -22 77 Q-17 88 0 84 Q9 92 22 85 Q38 86 41 74
    L42 58 Q49 45 39 34 L${wrist} -5`
  if(outline)return line(c,shape,ink,8)
  palmSkin(c,new Path2D(shape+'Z'),tones)
  fill(c,'M-40 55L-38 70Q-34 78 -22 76L-14 81L-15 67L14 64L38 71L41 49L9 40L-18 46Z',shadow)
  fill(c,'M-23 0L-14 25L-32 44L-33 33ZM17 5L4 25L21 23L32 32Z',deep+'55')
  line(c,'M-36 45L-27 41L-17 46L-4 42L7 48L19 44L35 53',deep,3)
  // Fingers curl into the palm. The knuckle ridge is highest at the middle finger.
  for(const [x,y] of [[-30,74],[-11,81],[10,85],[30,82]]){
    fill(c,`M${x-9} ${y-4}q4 -15 3 -23l12 3 2 17q-1 6 -17 3`,mid)
    line(c,`M${x-5} ${y-4}l7 1`,light,4)
  }
  line(c,'M-22 76L-20 61L-23 52M0 83L-2 64L0 55M21 84L17 69L18 60',deep,3.8)
  const thumb='M37 33Q50 43 41 59Q36 68 19 65L-6 59Q-17 52 -7 44L11 44L22 32'
  line(c,thumb,deep,5)
  fill(c,thumb,gradient(c,16,39,12,65,tone,light,mid))
  line(c,'M-5 48L5 49M25 42Q37 43 37 51',rim,3)
  line(c,'M13 46L11 54M-21 25L-8 22L5 25',shadow,3)
}

// At rest the thumb faces the thigh. Leave a gap between the thumb pad
// and the curled index. The three shorter visible arcs sit behind it.
function restingPlanes(c,{tone,shadow,deep,shade,light,rim},turn){
  c.save()
  c.globalAlpha=turn
  fill(c,'M-23 45L-11 38L-14 55L-4 64L-6 79L-12 77L-21 59L-30 70Z',deep+'80')
  fill(c,'M-45 100L-6 83L-3 100L-20 114L-30 122L-48 123Z',shadow)
  fill(c,'M19 48L24 74L14 105L-8 124L20 115L35 81L31 52L22 17Z',deep+'99')
  fill(c,'M-9 68L2 81L-1 75L-4 97L-15 109L-13 100L-24 98L-15 82Z',deep+'85')
  fill(c,'M-22 115L-12 105L-6 98L-6 92L4 76L3 84L-2 103L-14 114L-16 112Z',light+'67')
  line(c,'M-9 61L-17 55L-12 44M17 56L19 76L10 106L-6 121',deep,2.7)
  line(c,'M-25 101L-15 101L-8 104M-33 111Q-27 109 -18 112L-12 108M-29 122Q-14 112 -6 106L-4 93',shade,2.6)
  line(c,'M21 62L24 75L20 86M-27 126L-21 122M-36 117L-30 115M-29 106L-25 105',tone,3)
  line(c,'M-37 47Q-37 28 -28 23M21 4L24 14',rim+'ad',2.4)
  // Nail on the visible thumb and reflected light along the knuckle.
  const nail='M-42 80L-41 71Q-36 68 -31 73L-32 82Q-38 84 -42 80Z'
  fill(c,nail,tone)
  line(c,nail,deep+'c4',1.7)
  line(c,'M-41 78L-40 72L-37 72M-34 66L-29 67',light,1.9)
  c.restore()
}

export function paintHand(c,arm,outline,tones) {
  const {mid,light,rim,shadow,deep}=tones
  const {fist,relax:turn,spread,touch}=arm
  const {fingers,thumb:[tx,ty],width,length}=arm.handPose
  c.scale(width,length)
  const wrist=24/width
  if(fist>.94)return clenched(c,outline,tones,wrist)

  // Trace only the outer edge across the wrist, palm and finger webs.
  const path=new Path2D()
  path.moveTo(-wrist,-5)
  const rotate=(a,b)=>mix(a,b,turn)
  path.bezierCurveTo(-wrist,rotate(16,11),-37,rotate(28,19),rotate(-35,-37),rotate(50,36))
  if(turn){
    // The thumb turns behind the palm during the roll, reappearing on
    // the outside as the palm faces the viewer in the wave.
    const x=n=>rotate(-35,n),y=n=>rotate(50,n)
    path.bezierCurveTo(x(-38),y(54),x(-45),y(69),x(-45),y(79))
    path.bezierCurveTo(x(-45),y(92),x(-26),y(89),x(-25),y(73))
    path.quadraticCurveTo(x(-22),y(61),x(-17),y(55))
    path.quadraticCurveTo(x(-15),y(60),x(-9),y(63))
  }
  const webs=[]
  const knuckles=56-fist*11+spread*10
  fingers.forEach(([mx,my,x,y],i)=>{
    const edge=(i-1)*17.5
    const base=knuckles-(i===0?6:0)
    const radius=(i===0?7:8)+spread*.8
    // Each finger has an inner edge, a rounded pad and a return to the web.
    const arc=turn===1?curled[i]:[mx-9,my-6,x-radius,y-9,
      x-radius,y+2,x+radius,y+2,x+radius,y-9,mx+9,my-6,edge,base]
      .map((v,key)=>rotate(v,curled[i][key]))
    path.quadraticCurveTo(...arc.slice(0,4))
    path.bezierCurveTo(...arc.slice(4,10))
    path.quadraticCurveTo(...arc.slice(10))
    if(i<3)webs.push(`M${edge} ${base-6} Q${mx+9} ${my-6} ${x+radius} ${y-9}`)
  })
  if(turn)path.quadraticCurveTo(rotate(35,28),rotate(knuckles,82),rotate(35,30),rotate(knuckles,73))
  path.quadraticCurveTo(rotate(35,25),25,wrist,-5)
  const thumb=new Path2D()
  const side=Math.max(0,1-2*turn)
  if(side){
    thumb.moveTo(wrist*side,7)
    thumb.bezierCurveTo(33*side,25,(32+spread*14)*side,30,tx+8*side,ty-10)
    thumb.bezierCurveTo(tx+11*side,ty+3,tx-3*side,ty+9,tx-10*side,ty-3)
    thumb.quadraticCurveTo(27*side,44,12*side,40)
  }
  if(outline){
    line(c,path,ink,7)
    if(side)line(c,thumb,ink,7)
    return
  }
  path.quadraticCurveTo(0,-10,-wrist,-5)
  if(side)fill(c,thumb,gradient(c,tx,ty,tx-22*side,ty-32,shadow,mid,light))
  palmSkin(c,path,tones)
  c.save()
  c.clip(path)
  fill(c,'M-37 12L-11 38L-27 33L-15 60L-25 55L-33 94L-56 72Z',deep+'54')
  c.globalAlpha=1-turn
  for(const seam of webs)line(c,seam,deep+'ca',2.8)
  for(const [i,[mx,my,x,y]] of fingers.entries()){
    if(i!==0)line(c,`M${mx-5} ${my-7}L${x-5} ${y-10}`,shadow+'82',3)
    line(c,`M${mx+2} ${my-11}l2 5`,light+'c4',2.7)
  }
  if(turn)restingPlanes(c,tones,turn)
  c.restore()
  if(fist){
    c.save()
    c.clip(path)
    c.globalAlpha=fist*(1-turn)
    fill(c,'M-31 34Q0 24 31 38L29 52L-30 47Z',shadow)
    line(c,'M-31 37L-17 33L-3 36L12 33L27 36',deep,3)
    line(c,'M32 34Q30 58 -5 51',deep,22)
    line(c,'M32 34Q30 58 -5 51',mid,17)
    line(c,'M28 37L21 44',rim,3)
    c.restore()
  }
  if(spread){
    c.globalAlpha=spread*(1-turn)
    line(c,'M-24 47Q-9 37 8 41M24 49Q9 40 7 19',deep+'99',2.5)
    c.globalAlpha=1
  }
  if(touch){
    c.globalAlpha=touch
    line(c,'M-29 54L-21 48M-10 53L-5 49M10 51L14 48',light,3)
    c.globalAlpha=1
  }
  line(c,'M18 10L24 25',rim+'cb',3)
}
