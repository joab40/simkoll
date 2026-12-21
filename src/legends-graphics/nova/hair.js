// Hair is drawn in head space. A cap replaces the complete hairstyle.
import { drawCap } from '../caps.js'

export function braid({at,fill,line,hair,gradient},pose){
  const [dark,base,shine]=hair
  at(-33,15,3+pose.bounce,()=>{
    fill('M-3 -21Q-19 -16 -12 7L4 13Q1 2 15 -7Z',dark,2)
    for(let i=0;i<7;i++){
      at(-6+i*2.7+Math.sin(i)*2,7+11*i,-12+i*2,()=>{
        fill('M-6 -7Q-16 0 -3 10L0 13Q17 5 8 -6Q0 -1 -6 -7Z',gradient(-8,0,8,2,[dark,base,shine,base]),1.8)
        line('M-7 -4Q-4 3 3 5M3 5L1 9',dark,2)
        line('M5 -1L8 -3M-5 3L-2 6',shine,1.4)
      })
    }
    fill('M10 80Q3 90 8 100L11 96L14 103Q22 91 14 79Z',base,2)
    line('M7 80L16 79','#ffbd27',4)
  })
}

export function paintHair({ctx,at,oval,fill,line,hair,gradient,model}){
  const [dark,base,shine]=hair
  const glow=gradient(-9,-47,0,-12,[shine,base,dark])
  if(model.cap){
    at(-83,-55,0,()=>{
      ctx.scale(1.48,1.32)
      drawCap(ctx,model.cap,true)
    })
  }else if(model.hair===1){
    // Ren's windswept fringe.
    fill('M-25 5L-30 -6L-37 -2L-35 -13L-44 -9L-38 -23L-46 -25L-34 -33L-39 -41L-24 -40Q-11 -53 4 -46L15 -53L15 -45Q30 -46 37 -31L32 -33L42 -15L34 -18L33 -1Q20 -13 18 -28Q14 -16 3 -12L7 -27Q-2 -15 -15 -12L-9 -24Q-24 -15 -25 5Z',glow,2.4)
    fill('M-34 -27L-20 -37L-21 -31Q-2 -47 12 -41Q-2 -40 -18 -21L-15 -32Z',shine)
    line('M-35 -33L-26 -34M-24 -39Q-12 -49 -2 -46M14 -43Q27 -43 34 -30','#ffeac1',1.8)
    line('M-27 -12L-15 -27M-5 -23L7 -36M28 -22L20 -35',base,2.3)
    line('M-27 -25L-21 -28M-14 -34L-6 -38M18 -38L25 -33','#f5fbff',1.3)
  }else if(model.hair===2){
    // Leo's tousled curls, with separate locks for the front and crown.
    fill('M-28 4L-39 -14L-43 -13L-36 -30Q-18 -47 3 -44Q31 -48 36 -25L39 -13L32 -4L22 -18Q2 -9 -20 -15Z',dark,2)
    for(const [x,y,a,s] of [[-33,-19,-44,.79],[30,-24,24,.82],[-28,-34,-10,1],[12,-42,27,1],[-10,-44,-16,1.15],[18,-29,36,1],[-16,-24,-25,.89],[1,-28,-10,.97]]){
      at(x,y,a,()=>{
        ctx.scale(s,s)
        fill('M-15 -7Q-5 -16 4 -10Q15 -4 9 2Q7 7 15 3Q13 13 3 10Q-6 10 -9 5Q-13 0 -8 -5Z',gradient(-1,-11,0,11,[shine,base,base,dark]),1.85)
        line('M-8 -8Q0 -11 4 -4M-5 -1Q0 -5 1 4',shine,2.4)
        line('M-7 -9Q-3 -11 0 -9','#ffde9e',1.65)
      })
    }
  }else if(model.hair===3){
    fill('M-27 4Q-46 -16 -28 -37Q-8 -54 8 -42Q31 -44 35 -20L31 -9Q17 -16 9 -30Q2 -13 -14 -15L-11 -20Q-24 -18 -27 4Z',glow,2)
    line('M-34 -18Q-28 -44 3 -41M-24 -21Q-8 -23 2 -36M16 -36L30 -21',shine,2.3)
    line('M-27 -32Q-21 -39 -16 -39M-12 -40L-7 -41M20 -34L25 -31','#ffdf9a',1.7)
    line('M-20 -13Q-26 -3 -20 2M29 -19Q38 -10 32 -2',dark,2.2)
  }else{
    fill('M-35 -4Q-38 -30 -19 -39Q10 -52 27 -32L34 -20L31 -11Q27 -17 23 -16Q18 -21 12 -18Q2 -21 -7 -16Q-21 -18 -21 0L-24 7L-27 -4Z',dark)
    for(let i=0;i<7;i++){
      const x=-29+9*i,y=-22-Math.sin(i*.48)*7
      oval(x,y,7,6,base)
      line('M'+(x-4)+' '+y+'q2 -6 8 -3',shine,1.7)
    }
    line('M-20 -9Q-25 -1 -20 2M29 -15Q36 -11 31 -6',dark,1.8)
  }
}
