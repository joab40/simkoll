import { fill, gradient, ink, line } from './ink.js'

// Six drawings share the same four knuckles, webs and thumb joint. Positions
// are in wrist space. Each finger has an independent bend and fingertip.
// Rows run from little finger to index. The thumb folds across a closed fist.
const open=[[-48,62,-57,79],[-22,74,-27,101],[9,77,11,113],[36,73,43,103]]
const flat=[[-25,60,-24,80],[-9,71,-8,100],[8,76,8,109],[24,70,25,100]]
const hip=[[-27,66,-16,88],[-7,72,6,97],[11,69,26,91],[29,60,42,76]]
const relaxed=[[-24,59,-36,77],[-7,67,-23,91],[10,67,-7,91],[26,61,11,82]]
const adjust=[[-20,53,-18,63],[-5,55,-5,71],[9,68,10,102],[26,71,26,111]]
const closed=[[-25,54,-25,54],[-9,63,-9,63],[8,66,8,66],[24,63,24,63]]
const mix=(a,b,t)=>a+(b-a)*t

export function handPose({spread,fist,relax,touch,stretch,hipGrip}) {
  const grip=hipGrip*(1-touch)
  const fingers=flat.map((row,i)=>row.map((start,j)=>{
    const extended=mix(start,open[i][j],spread)
    const rest=mix(mix(extended,hip[i][j],grip),relaxed[i][j],relax)
    return mix(mix(rest,adjust[i][j],touch),closed[i][j],fist)
  }))
  const thumb=[
    34+spread*21+fist*4-18*grip-79*relax-18*touch,
    60-spread*9-15*grip-19*touch-22*fist+stretch*7,
  ]
  return {fingers,thumb,width:1-.17*relax-.12*stretch}
}

export function paintHand(c,arm,outline,tones) {
  const {mid,light,rim,shadow,deep}=tones
  const {fist,relax,spread,touch}=arm
  const {fingers,thumb:[tx,ty]}=arm.handPose
  c.scale(arm.handPose.width,1)
  // Trace the outside only, leaving the wrist open to the forearm.
  const path=new Path2D()
  path.moveTo(-23,-4)
  path.bezierCurveTo(-22,12,-32,23,-32,38)
  const webs=[]
  fingers.forEach(([mx,my,x,y],i)=>{
    const left=i*16-32
    const base=38+(i===0?0:7)
    const radius=i===0?6:7
    path.quadraticCurveTo(mx-8,my-8,x-radius,y-8)
    path.bezierCurveTo(x-radius,y+2,x+radius,y+2,x+radius,y-8)
    path.quadraticCurveTo(mx+8,my-8,left+16,base)
    if(i<3)webs.push(`M${left+16} ${base-4} Q${mx+8} ${my-8} ${x+radius} ${y-8}`)
  })
  path.quadraticCurveTo(35,21,23,-4)
  const thumb=new Path2D()
  const side=1-2*relax
  thumb.moveTo(20*side,12)
  thumb.quadraticCurveTo((36+spread*5)*side,23,tx+7*side,ty-7)
  thumb.bezierCurveTo(tx+11*side,ty+5,tx-3*side,ty+8,tx-9*side,ty-2)
  thumb.quadraticCurveTo(26*side,39,13*side,35)
  if(outline){
    line(c,path,ink,8)
    line(c,thumb,ink,8)
    return
  }
  path.quadraticCurveTo(0,-10,-23,-4)
  fill(c,thumb,mid)
  fill(c,path,gradient(c,-33,55,34,17,shadow,mid,mid,tones.tone))
  for(const seam of webs)line(c,seam,deep+'c9',2.4)
  if(fist){
    c.globalAlpha=fist
    fill(c,'M-31 34Q0 24 31 38L29 52L-30 47Z',shadow)
    line(c,'M-31 37L-17 33L-3 36L12 33L27 36',deep,3)
    line(c,'M34 22Q27 35 2 38',deep,21)
    line(c,'M34 22Q27 35 2 38',mid,16)
    line(c,'M31 22L20 30',rim,3)
    c.globalAlpha=1
  }
  if(spread){
    c.globalAlpha=spread
    line(c,'M-20 33Q-6 28 10 34M21 39Q8 31 10 16',deep+'99',2.4)
    c.globalAlpha=1
  }
  if(relax){
    c.globalAlpha=relax
    line(c,'M-32 48L-25 39L-17 36',shadow,3)
    c.globalAlpha=1
  }
  if(relax || touch){
    c.globalAlpha=Math.max(relax,touch)
    line(c,'M-25 34L-18 29M-4 36L-1 33M13 38L17 35',light,3)
    c.globalAlpha=1
  }
  line(c,'M19 11L24 20',rim+'cb',3)
}
