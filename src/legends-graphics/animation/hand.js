import { fill, gradient, ink, line } from './ink.js'

// Knuckle bend and fingertip in wrist space. Keep the metacarpals long
// when curling the fingers, and stagger the joints along the palm's arch.
const open=[[-35,81,-44,100],[-14,96,-18,124],[8,104,8,138],[29,97,37,126]]
// The outer fingers fan out from the knuckles, with a slight bend in
// the little finger. The pads narrow towards the fingertips.
const wavingArcs=[
  [-36,69,-49,92, -54,101,-42,103,-38,97, -31,89,-20,61],
  [-20,89,-24,115, -26,126,-13,127,-11,118, -6,94,-2,68],
  [-1,96,1,130, 1,140,14,141,15,130, 16,99,18,70],
  [24,96,31,120, 35,130,46,127,44,117, 40,88,36,60],
]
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
// The back of the hand faces us. Three fingers curl behind the index.
// The pads of the thumb and index straddle the outer edge of the eyecup.
const adjust=[[-27,35,-25,41],[-14,52,-13,59],[2,64,3,75],[19,96,35,108]]
const brush=[[-28,70,-25,89],[-11,83,-8,108],[7,88,10,117],[25,85,27,110]]
const pinchThumb=[53,90]
const pinchArcs=[
  [-36,36,-32,40, -29,43,-23,43,-21,40, -20,39,-20,38],
  [-22,55,-16,58, -12,61,-5,60,-4,55, -3,53,-3,50],
  [-6,69,-2,73, 4,78,10,75,11,68, 11,66,12,63],
  [9,98,29,106, 39,112,47,102,38,96, 26,86,30,64],
]
// Project the same contact point used by the outline into arm space.
export function indexOffset(angle,width,pinch,handScale=1){
  const [,,x,y]=(pinch?adjust:brush)[3]
  const across=x*Math.sqrt(width)*handScale
  return [Math.sin(angle)*y*handScale+Math.cos(angle)*across,Math.cos(angle)*y*handScale-Math.sin(angle)*across]
}
const closed=[[-29,66,-29,74],[-10,73,-10,83],[11,77,11,87],[31,74,31,83]]
const mix=(a,b,t)=>a+(b-a)*t

export function handPose({spread,fist,relax,touch,pinch,stretch,hipGrip,width=1,handScale=1}) {
  const grip=hipGrip*(1-touch)
  const fingers=flat.map((row,i)=>row.map((start,j)=>{
    const extended=mix(start,open[i][j],spread)
    const rest=mix(mix(extended,hip[i][j],grip),relaxed[i][j],relax)
    return mix(mix(rest,(pinch?adjust:brush)[i][j],touch),closed[i][j],fist)
  }))
  const thumb=[
    mix(mix(34+spread*27+fist*4-18*grip,-37,relax),pinch?pinchThumb[0]:27,touch),
    mix(mix(72-spread*3-21*grip-27*fist+stretch*7,87,relax),pinch?pinchThumb[1]:61,touch),
  ]
  // A narrower arm still needs room for four fingers. The wrist itself
  // stays the width of the forearm, even on the smallest rig.
  const length=handScale*mix(1,1.05+(width-1)*.86,relax)
  return {fingers,thumb,length,width:handScale*(1.13-.12*stretch-.13*touch-.065*spread)/Math.sqrt(width)}
}

// Continue the forearm's lighting through the joint. The brighter plane
// of the palm only starts beyond the wrist, even on a raised fist.
function palmSkin(c,path,{shadow,mid,light,tone}){
  fill(c,path,gradient(c,-40,0,40,0,shadow,mid,mid,light))
  fill(c,path,gradient(c,0,0,0,44,tone+'00',tone+'29',light+'55'))
}

function clenched(c,outline,tones,wrist,edgeInk){
  const {mid,light,shadow,deep,rim,tone}=tones
  const shape=`M${-wrist} -5 C-23 23 -41 29 -41 51 L-40 68
    Q-39 79 -22 77 Q-17 88 0 84 Q9 92 22 85 Q38 86 41 74
    L42 58 Q49 45 39 34 L${wrist} -5`
  if(outline)return line(c,shape,edgeInk,8)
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

// Draw tendon planes on the back of the hand and a separate thumbnail.
// The index bends over the rim, leaving daylight between the two pads.
function adjustingPlanes(c,{tone,shadow,deep,shade,light,rim},path,thumb,touch){
  c.save()
  c.globalAlpha=touch
  c.clip(path)
  fill(c,'M-41 10L-28 41L-17 36L-13 51L1 49L9 61L14 56L20 83L38 102L21 82L7 80L-14 74L-42 64Z',shadow)
  fill(c,'M-25 16L-17 38L-12 47L-13 34ZM-11 9L0 41L7 48L4 32Z',tone)
  fill(c,'M15 68Q22 64 25 39L31 50L26 81L39 99L24 91Z',deep+'98')
  line(c,'M-21 41L-20 33M-4 56L-4 46L-8 40M11 68Q13 53 10 46M20 88L25 86',shade,2.2)
  line(c,'M-30 31L-27 30M-16 43L-13 42M0 56L5 55M14 71L16 82L19 87',light,2.6)
  fill(c,'M28 100L33 94Q44 100 37 105Q33 106 28 100Z',tone)
  line(c,'M30 101L34 103M16 79L17 84',rim,1.8)
  c.restore()
  c.save()
  c.globalAlpha=touch
  c.clip(thumb)
  fill(c,'M20 26Q39 51 41 66L54 89L42 84L25 61Z',shadow)
  line(c,'M30 59L38 66M44 76L47 82M38 71L43 68',deep,2.3)
  fill(c,'M48 79L55 76Q62 83 56 86Q51 88 48 79Z',tone)
  line(c,'M49 80L55 78',light,2)
  c.restore()
}

function wavingPlanes(c,{shadow,deep,tone,light},amount){
  c.save()
  c.globalAlpha=amount
  fill(c,'M-36 47Q-30 55 -29 74L-22 58L-16 67L-6 63L4 72L15 65L21 74L26 63Q17 53 3 58L-13 55Z',shadow+'85')
  fill(c,'M-36 12Q-27 31 -31 50L-23 43L-11 37Q-22 32 -14 11Z',shadow+'8c')
  fill(c,'M2 14Q3 36 23 48L34 44L29 21Z',tone)
  line(c,'M-27 47Q-16 41 -2 48L6 49M-15 31Q-3 32 7 39L23 43M22 48Q6 41 10 18',deep+'93',2)
  line(c,'M-36 83L-31 85M-17 97L-10 98M5 100L13 100M27 94L33 93',deep+'ab',2.3)
  line(c,'M-38 94L-35 88M-15 116L-14 108M10 127L10 115M36 115L33 106',light,2.8)
  c.restore()
}

export function paintHand(c,arm,outline,tones,edgeInk=ink) {
  const {mid,light,rim,shadow,deep}=tones
  const {fist,relax:turn,spread,pinch}=arm
  const {fingers,thumb:[tx,ty],width,length}=arm.handPose
  c.scale(width,length)
  const wrist=24/width
  if(fist>.94)return clenched(c,outline,tones,wrist,edgeInk)

  // Trace only the outer edge across the wrist, palm and finger webs.
  const path=new Path2D()
  path.moveTo(-wrist,-5)
  const rotate=(a,b)=>mix(a,b,turn)
  path.bezierCurveTo(-wrist,rotate(16,11),-37,rotate(28,19),rotate(-35,-37),mix(rotate(50,36),33,pinch))
  if(turn){
    // The thumb turns behind the palm during the roll, reappearing on
    // the outside as the palm faces the viewer in the wave.
    const x=n=>rotate(-35,n),y=n=>rotate(50-17*pinch,n)
    path.bezierCurveTo(x(-38),y(54),x(-45),y(69),x(-45),y(79))
    path.bezierCurveTo(x(-45),y(92),x(-26),y(89),x(-25),y(73))
    path.quadraticCurveTo(x(-22),y(61),x(-17),y(55))
    path.quadraticCurveTo(x(-15),y(60),x(-9),y(63))
  }
  const webs=[]
  const knuckles=56-fist*11+spread*14
  fingers.forEach(([mx,my,x,y],i)=>{
    const edge=(i-1)*17.5
    const base=knuckles-(i===0?6:0)
    const radius=i===0?7:8
    // Each finger has an inner edge, a rounded pad and a return to the web.
    const arc=turn===1?curled[i]:[mx-9,my-6,x-radius,y-9,
      x-radius,y+2,x+radius,y+2,x+radius,y-9,mx+9,my-6,edge,base]
      .map((v,key)=>mix(rotate(mix(v,wavingArcs[i][key],spread),curled[i][key]),pinchArcs[i][key],pinch))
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
    const bend=(a,b)=>mix(a,b,pinch)
    thumb.moveTo(wrist*side,3)
    thumb.bezierCurveTo(bend((33+spread*2)*side,30),bend(25,41),bend((31+spread*25)*side,50),bend(30+spread*6,52),tx+8*side,ty-11)
    thumb.bezierCurveTo(tx+12*side,ty+1,tx-2*side,ty+5,tx-9*side,ty-4)
    thumb.quadraticCurveTo(bend((31+spread)*side,35),bend(47+spread*9,66),bend(12*side,15),bend(40,54))
  }
  if(outline){
    line(c,path,edgeInk,7)
    if(side)line(c,thumb,edgeInk,7)
    return
  }
  path.quadraticCurveTo(0,-10,-wrist,-5)
  if(side)fill(c,thumb,gradient(c,tx,ty,tx-22*side,ty-32,shadow,mid,light))
  palmSkin(c,path,tones)
  c.save()
  c.clip(path)
  fill(c,'M-37 12L-11 38L-27 33L-15 60L-25 55L-33 94L-56 72Z',deep+'54')
  c.globalAlpha=(1-turn)*(1-pinch)
  for(const seam of webs)line(c,seam,deep+'ca',2.8)
  for(const [i,[mx,my,x,y]] of fingers.entries()){
    if(i!==0)line(c,`M${mx-5} ${my-7}L${x-5} ${y-10}`,shadow+'82',3)
    line(c,`M${mx+2} ${my-11}l2 5`,light+'c4',2.7)
  }
  if(turn)restingPlanes(c,tones,turn)
  if(spread)wavingPlanes(c,tones,spread*(1-turn))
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
  if(pinch && side)adjustingPlanes(c,tones,path,thumb,pinch*side)
  if(spread && side){
    c.save()
    c.globalAlpha=spread*side
    c.clip(thumb)
    fill(c,'M19 11Q43 30 55 46L71 67Q59 69 44 54L28 43Z',tones.tone)
    line(c,'M44 47L41 51M55 55L52 58',deep+'92',2)
    line(c,'M47 41L57 49',light,2.8)
    c.restore()
  }
  line(c,'M18 10L24 25',rim+'cb',3)
}
