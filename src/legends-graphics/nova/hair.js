import { drawCap } from '../caps.js'
import { salonCut } from './salon.js'

const fronts=[tied,fringe,waves,parting,crop,swept,afro,pony,mohawk,doubleBuns]
function cut(art,id,colors){
  if(fronts[id])return fronts[id](art,colors)
  salonCut(art,id,colors,{crop,tied,coils})
}

// Draw the fixed hairline separately from the tied hair, which has its
// own small follow-through around the tie. Cache both at portrait resolution.
export function hairLayers(texture,model,colors){
  function layer(paint,x,y,w,h){
    const sheet=texture(w*3,h*3,art=>{
      art.ctx.scale(3,3)
      art.ctx.translate(-x,-y)
      paint(art,colors)
    })
    return ctx=>ctx.drawImage(sheet,x,y,w,h)
  }
  if(model.cap)return {front:layer(({ctx})=>{
    ctx.translate(-83,-58)
    ctx.scale(1.48,1.32)
    drawCap(ctx,model.cap,true,model.avatar===1,model.swimClub)
  },-43,-54,86,59)}
  const front=model.hair<4?layer(fronts[model.hair],-51,-60,102,88):
    layer(art=>cut(art,model.hair,colors),-80,-80,146,model.hair>=10||model.hair===7?204:118)
  if(model.hair===0)return {front,back:layer(puff,-46,-57,80,85)}
  if(model.hair===3)return {front,back:layer(braid,-28,-20,51,150)}
  return {front}
}

// The cover and animated rig share the same silhouettes and dye palette.
// Keep the knot and braid separate so they can be positioned behind the ear.
export function drawHair(art,hair,colors,profile=false){
  if(profile && hair===1)return closeCurls(art,colors)
  if(hair===0)art.at(-26,-7,0,()=>{
    art.ctx.scale(.82,.77)
    puff(art,colors)
  })
  if(hair===3)art.at(-26,-13,0,()=>braid(art,colors))
  cut(art,hair,colors)
}

// Nova. Tight curls form larger, overlapping masses. Light catches the
// upper ridge of each cluster and a few fine wisps around the hairline.
function puff({fill,line,gradient},[root,shadow,base,light,rim]){
  fill('M-16 20Q-24 19 -23 12Q-33 10 -30 3Q-40 -1 -36 -10Q-44 -15 -37 -23Q-42 -34 -31 -35Q-32 -44 -23 -43Q-18 -53 -10 -48C-7 -55 3 -54 6 -49Q17 -53 19 -44Q31 -41 26 -31L20 -19L4 10Q-1 25 -11 19Q-17 26 -21 19Z',
    gradient(-15,-48,2,6,[base,shadow,root]),2.2)
  fill('M-35 -19Q-38 -28 -29 -31Q-30 -37 -21 -39Q-18 -45 -10 -42Q-3 -50 2 -44Q10 -49 17 -43Q12 -44 8 -40Q-3 -43 -3 -35Q-11 -41 -16 -33Q-24 -35 -26 -26Q-32 -27 -35 -19Z',light)
  fill('M-34 -7Q-32 -17 -23 -16Q-24 -25 -18 -27Q-22 -34 -14 -35Q-6 -39 -3 -30Q1 -40 8 -38Q15 -43 21 -34Q10 -36 7 -27Q-5 -29 -8 -18Q-19 -21 -19 -10Q-28 -10 -26 1Z',shadow)
  fill('M-30 -10Q-36 -16 -29 -21Q-31 -28 -22 -28Q-20 -36 -11 -32Q-18 -31 -16 -25Q-26 -24 -24 -16Q-29 -17 -30 -10ZM-27 4Q-32 -3 -24 -8Q-15 -12 -15 -3Q-20 -7 -23 -3Q-28 -2 -27 4Z',base)
  fill('M-35 -12Q-36 -20 -30 -20Q-32 -24 -26 -26Q-30 -22 -28 -18Q-34 -17 -35 -12ZM-29 -32Q-22 -40 -16 -35Q-22 -36 -25 -32ZM-5 -28Q-3 -35 5 -34L1 -32Q1 -29 -5 -28Z',light)
  line('M-37 -15Q-40 -22 -34 -24Q-37 -31 -29 -34M-29 -37Q-26 -43 -20 -41Q-20 -48 -12 -47M-7 -49Q-1 -54 5 -48Q11 -51 16 -45M-30 -25Q-28 -30 -24 -28M-18 -39Q-14 -43 -10 -40',rim,1.55)
  fill('M-24 -9C-32 -11 -30 -19 -25 -19Q-20 -19 -22 -15Q-22 -18 -25 -17Q-29 -14 -24 -9ZM-21 -23C-23 -29 -14 -34 -10 -27Q-18 -32 -21 -23ZM-36 -27Q-36 -36 -26 -34Q-33 -32 -36 -27Z',light)
  line('M-17 -44C-19 -41 -23 -40 -23 -44M-9 -44Q-3 -41 -6 -37M-34 -21Q-28 -29 -25 -25M-28 -14C-28 -17 -24 -18 -24 -15M-13 -36Q-8 -35 -10 -31M-29 -6Q-23 -10 -21 -5M-31 -25Q-31 -32 -23 -31',root,1.25)
  line('M-33 -15Q-33 -19 -30 -19M-22 -36Q-22 -39 -16 -39M-23 -20Q-21 -24 -17 -23M-3 -45L0 -47M-14 -28L-11 -27',rim,1)
  line('M-34 -7Q-40 -1 -42 -7Q-43 -12 -39 -11M-35 -26Q-43 -32 -37 -37Q-33 -40 -31 -36M-19 -42Q-28 -49 -20 -52Q-16 -53 -16 -50M-27 6Q-37 14 -37 5M-20 13Q-16 17 -18 22',root,1.6)
  line('M-35 -10Q-38 -2 -31 0M-29 3Q-30 7 -25 9M-21 11Q-21 16 -18 17','#a4cafa',1.25)
}

function tied({fill,line,gradient},[root,shadow,base,light,rim]){
  fill('M-34 -4Q-39 -13 -36 -23Q-36 -34 -27 -36Q-25 -43 -17 -42C-12 -49 -3 -48 1 -45Q10 -49 17 -42Q27 -43 30 -35Q39 -30 33 -13L31 -9Q30 -17 24 -17L19 -19Q16 -18 11 -21Q7 -18 0 -19L-5 -16Q-12 -17 -16 -12Q-21 -10 -21 3L-24 0Q-26 -7 -34 -4Z',
    gradient(-13,-45,1,-7,[base,shadow,root]),1.85)
  fill('M-36 -13Q-34 -26 -23 -32L-27 -25Q-18 -37 -4 -39Q-12 -36 -16 -30Q-3 -37 8 -34Q-1 -31 -4 -27Q-12 -29 -24 -21L-21 -25Q-32 -20 -36 -13Z',base)
  fill('M-24 -34Q-18 -42 -9 -41L-12 -39Q-4 -46 4 -41L-4 -39L-1 -42Q-10 -40 -16 -35L-16 -38ZM7 -41Q19 -44 26 -32L16 -37L18 -34Z',light)
  line('M-34 -24Q-30 -33 -25 -33M-21 -36L-16 -39M-12 -40Q-6 -45 -1 -43M6 -44Q12 -45 15 -41M22 -39L26 -35',rim,1.6)
  line('M-22 -9C-24 0 -17 1 -20 7M-19 -11Q-15 -8 -18 -5M-7 -19Q-4 -13 0 -16M30 -17Q37 -12 32 -5M-34 -2Q-30 -8 -25 -3',root,1.45)
  line('M-38 -16Q-45 -21 -39 -25M-28 -34Q-27 -48 -17 -45M2 -45Q8 -52 10 -45',shadow,1.35)
  fill('M-34 8Q-26 14 -22 13Q-26 17 -21 19L-26 18L-25 21Q-35 19 -33 16L-37 15Z',root)
  line('M-33 13Q-36 17 -31 18M-29 16L-27 17',light,1.2)
  fill('M-32 10C-43 11 -39 20 -35 21Q-31 24 -35 26C-27 24 -33 19 -35 18Q-38 14 -32 10Z',shadow,1)
  line('M-37 14Q-38 17 -35 19M-34 20L-33 21',light,1.04)
  fill('M-31 -26Q-28 -33 -14 -35Q-20 -33 -20 -31L-26 -30L-25 -32ZM-14 -24Q-6 -33 11 -30Q-3 -29 -14 -24Z',light)
  line('M-31 -23L-28 -25M-23 -29L-20 -30M-10 -25L-7 -26',rim,.96)
}

// Ren. Long arcs from one crown, alternating long locks and fine tips.
function fringe({fill,line,gradient},[root,shadow,base,light,rim]){
  fill('M-22 18L-18 21Q-26 23 -31 14L-34 16L-35 6L-38 8Q-38 3 -40 -9L-46 -5Q-46 -18 -39 -28L-45 -28Q-40 -36 -28 -38Q-23 -46 -10 -46L-14 -50Q-6 -51 1 -46Q10 -50 14 -54L13 -47Q30 -47 35 -32L39 -36Q39 -28 37 -26Q44 -17 42 -8L37 -12L36 2Q25 -7 20 -27Q16 -16 5 -12L10 -27Q1 -16 -13 -12L-7 -21Q-20 -12 -20 1L-25 -6L-27 -3Q-42 -6 -32 12L-27 16Z',
    gradient(-6,-47,0,9,[base,shadow,root]),2.1)
  fill('M-43 -13Q-40 -31 -16 -39L-24 -38Q-14 -46 3 -43Q-9 -40 -18 -31L-8 -36L-21 -23L-20 -30L-30 -19L-29 -25ZM13 -43Q28 -40 30 -26L24 -32L26 -23L19 -34L19 -28Z',base)
  fill('M-32 -4Q-31 -24 -10 -34Q-25 -23 -27 -10L-27 -16ZM-18 -13C-15 -27 5 -34 9 -43Q6 -29 -9 -20L-3 -26ZM8 -14Q14 -21 15 -39Q19 -25 8 -14ZM30 -34Q39 -25 36 -11L32 -20L34 -19Z',shadow)
  fill('M-37 -27L-30 -31L-33 -27L-25 -31L-27 -28L-18 -32L-25 -25L-24 -28L-33 -23L-32 -26ZM-16 -35Q-8 -43 1 -42L-5 -39L-7 -36L-9 -38ZM-12 -28L4 -37L-4 -29L-3 -32ZM16 -42Q28 -40 29 -33L23 -37L23 -34ZM30 -30L35 -25L35 -21Z',light)
  line('M-41 -27Q-37 -33 -29 -35M-25 -38Q-22 -43 -11 -44M-6 -46L0 -45M16 -45Q26 -43 30 -38M-31 -27L-27 -29M-16 -32L-12 -34M-6 -33L-3 -35M21 -38L24 -37',rim,1.42)
  line('M-43 -15Q-43 -25 -36 -30M-36 2Q-40 -5 -36 -13M-23 -2Q-21 -20 -2 -27M-11 -13Q6 -18 11 -30M17 -34Q21 -18 29 -11M29 -25Q32 -11 38 -7M-23 -39Q-21 -46 -28 -49Q-16 -49 -10 -43',root,1.32)
  fill('M-37 -18Q-34 -26 -16 -34L-31 -24L-29 -24ZM-13 -23Q-2 -28 6 -35Q1 -29 -13 -23ZM12 -43L9 -37L16 -45ZM22 -30Q25 -26 26 -20L30 -17Z',base)
  line('M-36 -17Q-36 -22 -31 -26M-25 -14Q-21 -24 -13 -27M-4 -18L2 -24M18 -38L21 -33M33 -20L35 -15',light,1)
  line('M-39 -13Q-40 -8 -38 -3M-34 10L-33 13M-29 -19L-26 -24','#92b7ef',1.2)
}

// Leo. A raised forelock, breaks in the contour at each temple and
// smaller swept waves at the crown rather than a row of identical curls.
function waves({fill,line,gradient},[root,shadow,base,light,rim]){
  fill('M-24 13L-20 21Q-30 20 -32 16Q-38 15 -40 11L-35 10L-37 -2Q-45 -3 -46 -11Q-41 -8 -39 -12Q-46 -17 -41 -27Q-39 -21 -34 -25C-42 -38 -28 -42 -20 -40Q-11 -52 5 -46Q13 -48 11 -55Q19 -55 24 -43C35 -43 34 -30 40 -34Q43 -29 38 -25Q38 -19 44 -21Q45 -11 37 -9Q37 -3 32 0Q33 -11 24 -16L18 -23Q11 -15 -3 -17Q-5 -12 -15 -13Q-21 -12 -21 3L-25 -1Q-30 -8 -35 1L-32 11Z',
    gradient(-12,-44,-1,7,[light,base,shadow,root]),2.1)
  fill('M-32 -4Q-38 -6 -37 -15Q-44 -14 -40 -23Q-39 -17 -30 -21Q-23 -26 -16 -22Q-27 -20 -27 -12L-33 -14L-28 -9ZM-16 -23Q-13 -16 4 -26Q15 -30 15 -39Q19 -29 13 -25Q6 -16 -6 -20Q-11 -16 -16 -23ZM26 -32Q31 -23 37 -28L34 -24Q34 -19 40 -16Q34 -14 30 -18Z',shadow)
  fill('M-39 -36Q-33 -28 -19 -39Q-12 -46 1 -44Q11 -42 15 -51Q20 -43 14 -35Q7 -27 -5 -29C-18 -32 -23 -22 -21 -17Q-27 -17 -28 -24Q-39 -22 -39 -36Z',
    gradient(-18,-45,-12,-23,[light,base,shadow]),1.45)
  fill('M-36 -32Q-29 -30 -18 -39Q-10 -45 -3 -42Q6 -41 11 -44Q7 -37 -3 -38Q-17 -41 -23 -30L-22 -35Q-29 -27 -36 -32ZM-21 -28Q-15 -37 -2 -35Q7 -34 13 -39Q11 -32 0 -33L-10 -34L-8 -32Z',light)
  fill('M17 -46Q20 -42 17 -38C28 -45 27 -29 38 -32Q34 -27 27 -31Q23 -36 18 -34L23 -30L19 -27Q16 -31 17 -37Z',base)
  fill('M-38 -16Q-34 -15 -30 -19L-34 -11ZM-31 -26L-25 -28L-27 -25ZM16 -52Q23 -47 20 -41L19 -46ZM23 -39Q28 -42 32 -34L27 -37ZM31 -22Q36 -15 41 -18Q36 -12 31 -22Z',light)
  line('M-36 -34Q-30 -32 -23 -37M-16 -41Q-12 -44 -7 -43M-4 -43Q7 -41 12 -47M15 -53L18 -51M-21 -31Q-18 -36 -14 -36M-11 -36L-7 -36M22 -41Q27 -43 30 -38M31 -37L34 -35M-43 -11Q-41 -8 -37 -10',rim,1.52)
  line('M-39 -6Q-34 -3 -31 -8M-28 -22Q-29 -16 -24 -14M-15 -18Q-12 -24 -2 -23M-3 -17Q10 -15 17 -25Q20 -15 28 -13M25 -18Q36 -9 41 -14M-20 -39Q-29 -41 -30 -47Q-25 -48 -23 -41M5 -46Q9 -50 2 -53',root,1.42)
  fill('M-26 -21C-20 -20 -19 -25 -13 -26Q-22 -24 -17 -19Q-23 -16 -26 -21ZM19 -33Q30 -24 36 -29Q30 -22 19 -33ZM-16 -45Q-5 -51 8 -46Q-11 -42 -16 -45Z',base)
  fill('M-33 -21Q-42 -24 -41 -31Q-43 -27 -36 -27L-30 -26Q-38 -25 -33 -21ZM14 -40Q12 -34 3 -32Q11 -35 14 -40ZM-1 -24Q5 -27 16 -31Q14 -25 6 -23L9 -26ZM25 -25Q29 -21 33 -21Q30 -17 25 -25Z',light)
  line('M-35 8L-33 12M-39 -19Q-36 -18 -34 -20M30 -15L34 -13M-18 -24L-16 -25',light,1.5)
  fill('M-25 -29Q-34 -27 -36 -35Q-31 -29 -23 -35L-17 -38Q-23 -32 -28 -32ZM-12 -20Q-2 -24 7 -23Q3 -20 -12 -20ZM22 -34Q32 -32 34 -28Q27 -29 22 -34Z',light)
  line('M-25 -16C-31 -16 -34 -19 -31 -22C-29 -25 -26 -23 -28 -21M10 -31Q-2 -28 -11 -31M21 -44Q26 -43 26 -41M41 -24Q38 -21 42 -18',shadow,1.22)
  line('M-36 -16L-34 -16M10 -36L12 -38M-30 -34L-28 -35M6 -47Q-2 -50 -7 -47M20 -34L25 -31',rim,1.22)
}

// Lia. The part is offset to the far side. Sweep the front sections
// into the braid while leaving a loose strand on either side of the face.
function parting({fill,line,gradient},[root,shadow,base,light,rim]){
  fill('M-33 -4Q-43 -8 -38 -22Q-39 -35 -26 -38Q-12 -53 7 -44Q27 -45 32 -32Q41 -23 33 -8Q27 -17 22 -17L11 -27Q6 -20 -4 -18L-3 -21Q-10 -17 -16 -16Q-24 -9 -21 3Q-26 -6 -33 -4Z',
    gradient(3,-46,-6,-3,[light,base,shadow,root]),1.95)
  fill('M-35 -13Q-30 -19 -29 -28L-32 -24Q-28 -38 -8 -42Q-25 -34 -23 -28Q-11 -41 7 -41Q-6 -38 -10 -31Q7 -35 10 -41Q8 -30 -10 -27Q-23 -24 -35 -13Z',base)
  fill('M-33 -27Q-24 -43 -8 -42L-16 -38L-14 -41L-24 -34L-21 -36ZM-20 -29Q-10 -41 6 -40L-3 -38L-2 -37L-9 -34L-7 -37ZM-13 -25Q1 -29 8 -34Q5 -27 -13 -25ZM16 -39Q29 -38 31 -26L27 -32L27 -29Z',light)
  line('M-36 -21Q-34 -32 -27 -34M-24 -37Q-15 -46 -6 -44M-1 -44L6 -42M13 -43Q22 -43 27 -37M-25 -32L-21 -35M-15 -33L-10 -36M-8 -37L-6 -37M23 -34L26 -32',rim,1.55)
  line('M-34 -11Q-30 -23 -18 -30M-36 -7Q-29 -15 -21 -18Q-1 -22 8 -30M11 -38Q16 -25 28 -21M10 -44Q7 -49 1 -48M-32 -33Q-40 -35 -41 -26',shadow,1.42)
  fill('M-12 -17C-28 -9 -12 1 -21 12Q-13 5 -16 -2C-20 -11 -15 -14 -12 -17ZM23 -19Q37 -15 34 -1Q33 10 37 10Q30 8 31 -1Q33 -11 23 -19Z',root)
  fill('M-30 -13Q-28 -20 -17 -22L-22 -19L-20 -21ZM-19 -17Q1 -22 5 -25Q-4 -18 -19 -17ZM15 -32Q20 -25 28 -21Q15 -23 15 -32Z',base)
  line('M-19 -9Q-19 -6 -17 -2M32 -8L33 -4M-29 -16L-23 -20M-22 -20L-20 -21M-8 -21L-5 -22',light,1.2)
  line('M-35 -13Q-37 -4 -32 -3M30 -17Q39 -15 36 -7Q34 1 36 2',shadow,1.2)
}

function braid({fill,line,at,ctx,gradient},[root,shadow,base,light,rim]){
  fill('M4 -12Q-24 -10 -17 22L2 37Q8 31 9 2Z',gradient(-18,1,1,6,[base,shadow,root]),1.8)
  line('M-15 13Q-16 20 -7 25M-11 0Q-16 1 -16 8',light,1.25)
  for(let i=0;i<9;i++){
    const t=i/8
    at(-6-4*Math.sin(t*4.1)+t*10,25+i*8.15,-7+12*Math.cos(4*t),()=>{
      const s=1.1-.39*t
      ctx.scale((i%2?-1:1)*s,s)
      fill('M-6 -7C-5 0 7 -4 9 3Q11 10 4 15Q-4 9 -9 5Q-13 -1 -6 -7Z',
        gradient(-9,0,9,8,[shadow,base,shadow,root]),1.45)
      fill('M-7 -4Q-4 2 3 2L0 3L5 6Q-6 4 -7 -4Z',light)
      line('M-8 -2L-6 1M-5 2L-3 3',rim,1.2)
    })
  }
  fill('M-1 96Q-6 105 3 120L4 114Q9 121 16 117Q11 115 11 109Q10 100 5 96Z',base,1.6)
  line('M0 104Q1 110 4 112M3 101L8 111',light,1.65)
  line('M-3 100L6 97',root,5.6)
  line('M-3 100L6 97','#f3a528',3.2)
  line('M-2 99L1 98','#fffabc',1.8)
}

// A soft transition through the temple keeps the colour on the crown.
// Never scatter independent dots across the forehead or the skin.
function crop({ctx,fill,line,gradient},[root,shadow,base,light,rim]){
  const dome='M-32 4C-39 -18 -27 -39 -9 -41C13 -44 32 -33 31 -15L27 -18Q16 -22 3 -19L-5 -18L-6 -15Q-18 -14 -20 -1Q-28 -7 -32 4Z'
  fill(dome,gradient(0,-41,-3,3,[base,shadow,shadow+'bf',root+'52']))
  line('M-32 4C-39 -18 -27 -39 -9 -41C13 -44 32 -33 31 -15',root,1.3)
  ctx.save()
  ctx.clip(new Path2D(dome))
  for(let i=0;i<320;i++){
    const x=(i*17.113)%76-39+Math.cos(i*11),y=-43+(i*13.643)%43+Math.sin(i*37)
    const len=1.1+.5*Math.sin(i)
    line('M'+x+' '+y+'l'+len+' '+(.035*x-.42),i%4?root+'44':light+'70',.43)
  }
  ctx.restore()
  line('M-33 -23Q-23 -40 -4 -40',light,.85)
  line('M-20 -36L-16 -38M-13 -39L-10 -40',rim,.78)
}

function swept(art,colors){
  crop(art,colors)
  const {fill,line,gradient}=art
  const [root,shadow,base,light,rim]=colors
  // The short side tucks into the fade. A deeper forelock sweeps away
  // from that part and tapers back over the forehead.
  fill('M-34 -11Q-35 -27 -29 -32Q-31 -32 -35 -29Q-31 -40 -12 -39Q-8 -38 -6 -37Q-15 -25 -28 -23Z',
    gradient(-23,-39,-18,-20,[light,base,shadow,root]),1.25)
  fill('M-33 -19Q-32 -33 -14 -35Q-20 -34 -24 -30Q-18 -32 -14 -31Q-27 -29 -33 -19',base)
  line('M-31 -28Q-27 -33 -22 -34M-25 -37L-20 -38',rim,.78)
  fill('M-10 -36Q-5 -43 4 -45L-2 -46Q19 -56 32 -39Q36 -34 39 -36Q39 -31 36 -29Q38 -21 29 -15Q31 -19 25 -20C11 -17 -1 -26 -7 -32L-11 -29Z',
    gradient(17,-48,13,-18,[light,base,shadow,root]),1.5)
  fill('M-6 -36C5 -47 24 -41 30 -35L23 -37Q30 -31 36 -32C21 -25 17 -44 -6 -36M-4 -34Q6 -37 18 -29Q10 -32 8 -31L15 -26Q5 -27 -4 -34',light)
  fill('M-8 -34Q-3 -38 5 -36Q-1 -36 -3 -34C9 -24 22 -21 32 -27Q25 -19 8 -25L12 -22Q0 -24 -8 -34ZM7 -46Q23 -50 31 -38Q21 -47 7 -46',base)
  line('M-7 -32Q-21 -23 -25 -24M0 -33C17 -34 20 -21 35 -29M6 -44Q13 -46 23 -43',root+'a8',.8)
  line('M0 -40Q5 -42 10 -41M14 -40L17 -39M20 -45L24 -43M9 -29L6 -31',rim,1)
  line('M-28 -19Q-19 -22 -15 -25',light,.65)
}

function coils(art,colors,large){
  const {ctx,gradient,fill,line,at}=art
  const [root,shadow,base,light,rim]=colors
  const silhouette=large?
    'M-39 4C-58 -11 -48 -51 -22 -55C4 -64 40 -51 39 -28Q40 -17 30 -15Q26 -24 13 -21Q-13 -22 -20 -5L-28 -5Z':
    'M-35 -7C-41 -25 -26 -44 -7 -45C11 -49 30 -38 31 -21Q14 -24 -4 -20Q-21 -17 -28 -7Z'
  const path=new Path2D(silhouette)
  fill(silhouette,gradient(0,-54,0,-12,[light,base,shadow,root]),1.7)
  // Jittered clusters, seeded in portrait space to keep the curls still
  // as the head moves. The lower edge fades into the clipped sides.
  let seed=127
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const curls=[]
  ctx.save();ctx.resetTransform()
  for(let i=0;i<650;i++){
    const x=random()*94-51,y=random()*68-60
    if(ctx.isPointInPath(path,x,y))curls.push({x,y,angle:random()*160-80,size:random(),shine:random()})
  }
  ctx.restore()
  const tuft='M-4 0Q-6 -4 -2 -4Q0 -7 2 -4Q6 -4 5 0Q6 2 3 3Q1 6 -2 4Q-6 4 -4 0Z'
  for(const {x,y,angle,size,shine} of curls){
    const s=(large?1:.75)*(.52+.81*size)
    const exposure=(-y-9)/54+.28*shine-.14
    at(x,y,angle,()=>{
      ctx.scale(s,s*.92)
      fill(tuft,gradient(-1,-5,2,4,exposure>.69?[light,base,shadow]:exposure>.44?
        [base,base,shadow,root]:[shadow,shadow,root]))
      line('M-4 1Q-5 -3 -2 -3Q0 -6 3 -3',root+'77',.6)
      if(shine>.52){
        line('M-3 -1Q-2 -3 -.5 -2Q1 -4 3 -1',exposure>.82?rim:exposure>.42?light:base,.72)
        line('M-1 1Q0 -1 1 1Q1 2 0 2',root+'99',.67)
      }
    })
  }
  // A few fine curls connect the outer silhouette to the shaded crown.
  for(const {x,y,angle,shine} of curls){
    if(shine>.25)continue
    at(x,y,angle,()=>line('M-2 0Q-1 -3 1 -2Q3 -1 1 1',root+'7e',.69))
  }
}

function closeCurls(art,colors){
  crop(art,colors)
  coils(art,colors,false)
}
function afro(art,colors){
  crop(art,colors)
  coils(art,colors,true)
}

function pony(art,colors){
  const {fill,line,gradient}=art
  const [root,shadow,base,light,rim]=colors
  fill('M-19 -34C-42 -62 -67 -37 -63 -10C-59 12 -46 25 -63 44Q-67 49 -73 47Q-63 57 -50 46Q-52 57 -65 62C-42 64 -30 40 -35 19C-41 -3 -47 -17 -29 -19Z',
    gradient(-66,-6,-34,-10,[shadow,base,shadow,root]),2)
  fill('M-62 -15Q-63 -47 -36 -41L-42 -38Q-58 -36 -62 -15M-56 -28C-46 -38 -43 -31 -39 -32Q-55 -29 -50 -3L-55 -11Q-48 18 -50 27Q-55 13 -58 -4Q-60 -25 -48 -30Z',light)
  fill('M-58 -6C-61 8 -40 34 -61 46Q-47 32 -58 -6M-42 13Q-31 46 -53 56Q-38 41 -42 13',base)
  line('M-59 -29Q-54 -39 -46 -40M-56 -15L-56 -20',rim,1.5)
  fill('M-36 -38L-31 -40L-27 -20L-34 -21Z','#31e1ef',1.5)
  line('M-64 -18C-70 5 -43 34 -65 44M-46 -14C-54 8 -25 36 -52 55',root,1)
  line('M-55 -29C-60 2 -42 12 -51 31M-38 34Q-38 43 -46 49',light,.76)
  line('M-34 -40Q-31 -35 -32 -28',rim,.79)
  tied(art,colors)
}

function mohawk(art,colors){
  crop(art,colors)
  const {fill,line,gradient}=art
  const [root,shadow,base,light,rim]=colors
  // A single swept crest with a low fade. The tips curve back toward
  // the nape while the front curls up and away from the hairline.
  fill('M-37 -8Q-41 -17 -36 -27L-42 -24Q-40 -35 -29 -40L-36 -41Q-29 -48 -15 -48Q-20 -50 -21 -55Q-14 -52 -5 -54Q7 -58 17 -54L11 -60C27 -58 38 -47 34 -35Q39 -37 39 -42Q42 -32 31 -24L26 -20Q9 -37 -11 -30Q-27 -25 -37 -8Z',
    gradient(4,-57,-1,-21,[light,base,shadow,root]),1.47)
  fill('M-38 -23Q-32 -36 -16 -37L-21 -36Q-12 -40 -4 -37Q-24 -35 -38 -19ZM-29 -42Q-22 -47 -2 -47Q-11 -46 -15 -43L-11 -43Q-16 -40 -29 -42M-12 -53C-1 -49 14 -56 24 -41Q13 -50 6 -48L12 -46Q-4 -46 -12 -53',light)
  fill('M-33 -23Q-23 -37 0 -35L-4 -37Q6 -37 15 -31C11 -39 3 -41 -10 -40Q13 -46 23 -34Q26 -43 21 -49Q32 -42 29 -31L37 -36Q32 -27 26 -23C13 -33 -11 -40 -33 -23Z',shadow)
  fill('M-34 -17Q-20 -36 2 -31L-8 -30Q-24 -27 -34 -13ZM3 -31Q16 -34 26 -22L16 -26Q6 -29 3 -31',root)
  line('M-32 -29Q-29 -33 -21 -36M-22 -44Q-15 -46 -8 -46M-1 -52L5 -52M17 -56Q26 -54 30 -47',rim,.98)
  line('M-15 -42Q8 -49 18 -38M22 -51Q32 -43 30 -35M-34 -35L-31 -37',root+'b0',.87)
  line('M-7 -50Q6 -51 11 -48M15 -43Q22 -39 22 -36M-33 -18Q-22 -32 -11 -32',base,1.08)
  line('M-28 -11Q-21 -20 -10 -21',rim+'bf',.7)
}

function doubleBuns(art,colors){
  const {fill,line,gradient}=art
  const [root,shadow,base,light,rim]=colors
  for(const side of [-1,1])art.at(31*side,-35,side*17,()=>{
    fill('M-14 3Q-17 -4 -12 -9Q-11 -16 -2 -16Q7 -19 13 -11Q20 -5 16 4Q13 15 3 14Q-9 16 -14 3Z',
      gradient(0,-15,3,11,[light,base,shadow,root]),2)
    fill('M-13 3Q-8 -12 7 -13Q-5 -8 -9 5ZM-4 5Q2 -9 13 -7Q4 -6 -4 5M3 9Q13 2 15 -5Q15 6 3 9Z',shadow)
    line('M-10 -8Q-4 -15 5 -14M0 -6L5 -9M9 -3L11 -5',rim,1.4)
    line('M-16 0Q-17 -10 -8 -12M-6 10Q-8 -3 8 -11M0 11Q12 10 16 -1',root,1)
    line('M-6 -1Q-4 -6 2 -8M6 4Q11 2 13 -2',light,.82)
  })
  parting(art,colors)
}
