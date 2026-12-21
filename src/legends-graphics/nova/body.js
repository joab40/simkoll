import { fin } from './gear.js'
import { flag, print, top } from './kit.js'
import { wearsJammers } from '../portrait.js'

// Feet are planted on the deck. Weight transfer moves the hips and knees
// independently while the fabric seams follow the same leg contours.
export function paintLegs(art,pose){
  const {at,fill,line,oval,gradient,skin,model}=art
  const [hip,y]=pose.hip
  const calf=pose.build.calves
  for(const near of [false,true]){
    const x=near?-28:23
    const ankle=near?[-46,-38,-31,-35][model.avatar]:[21,39,34,29][model.avatar]
    const knee=x+hip*.57+(near?-4:3)*pose.bend
    const k=345+y*.54
    const d='M'+(knee-20)+' 308L'+(knee+21)+' 308Q'+(knee+17)+' '+k+' '+(knee+13)+' '+(k+11)+
      'C'+(knee+13+5*calf)+' 391 '+(ankle+8+3*calf)+' 402 '+(ankle+10)+' 466L'+(ankle+14)+' 474L'+(ankle-13)+' 474Q'+
      (ankle-9)+' 451 '+(ankle-16-2*calf)+' 412Q'+(ankle-22-5*calf)+' 382 '+(knee-19)+' '+(k+14)+'Z'
    fill(d,gradient(knee-16,342,knee+19,365,[skin.light,skin.mid,skin.shade]),2.4)
    fill('M'+(knee-17)+' 331L'+(knee+16)+' 331L'+(knee+13)+' '+(k+9)+
      'Q'+(knee-2)+' '+(k+23)+' '+(knee-17)+' 340Z',skin.shadow)
    at(knee,k,0,()=>{
      fill('M-16 -13L9 -10L8 4L-1 10L-12 5Z',skin.tone)
      line('M-12 -7Q-5 -2 0 -5',skin.light,2.4)
      line('M-13 9L-8 12',skin.shade,1.3)
    })
    line('M'+(knee-15)+' '+(k+16)+'Q'+(ankle-20-4*calf)+' 385 '+(ankle-12-calf)+' 419L'+(ankle-10)+' 440',skin.rim,2.1)
    line('M'+(knee+8)+' '+(k+18)+'Q'+(ankle+5+3*calf)+' 407 '+(ankle+5)+' 456',skin.shade,3.3)
    at(ankle,466,0,()=>{
      if(model.fins)return fin(art,near)
      if(near && wearsJammers(model))art.ctx.scale(-1,1)
      const foot=near?'M-11 -5Q-11 0 -14 5L-13 17Q-14 28 -5 33L24 34Q37 33 31 25L19 12L10 0':
        'M-11 -4L-14 14Q-15 24 -7 25L4 25L24 32Q46 40 44 29L21 15L10 -1'
      fill(foot,gradient(-8,0,15,32,[skin.shadow,skin.mid,skin.tone]),2.4)
      if(near){
        line('M-12 8L-11 21L-7 26M17 15L23 22',skin.rim,2)
        for(let i=0;i<4;i++){
          const toe=1+i*6.6
          line('M'+toe+' 33l-1 -5l-1 -2',skin.ink,1.5)
          oval(toe+2,29,1.9,1.45,skin.light)
        }
        line('M-8 -3L-6 7L-3 10',skin.tone,1.9)
      }else{
        line('M3 19L22 27L34 30',skin.rim,1.8)
        line('M36 34L34 31M28 32L26 30M19 30L18 28',skin.ink,1.45)
      }
    })
  }
}

// The racing suit has a single silhouette through the hips, with inset
// stretch panels, edge light and a halftone print matching the team artwork.
export function paintSuit(art,pose){
  const {ctx,at,fill,line,gradient,mesh,skin,model,cloth}=art
  const [ink,shade,mid,rim]=cloth
  const [x,y]=pose.hip
  const thigh=pose.build.thighs
  at(x,y,0,()=>{
    const near=-28-x*.43-4*pose.bend,far=23-x*.43+3*pose.bend
    const short=model.suit===1
    const hem=(short?295:330)-y*.55
    const bottom='M-37 210Q'+(-63-8*thigh)+' 244 '+(-52-4*thigh)+' 295L'+(near-20)+' '+(hem-3)+
      'Q'+near+' '+(hem+2)+' '+(near+21)+' '+hem+
      'Q'+(1+4*thigh)+' 286 7 267Q'+(6-4*thigh)+' 288 '+(far-18)+' '+hem+'Q'+(far+3)+' '+(hem+4)+' '+(far+21)+' '+hem+
      'Q'+(58+9*thigh)+' 241 33 210Z'
    if(short){
      for(const knee of [near,far]){
        at(knee,hem,0,()=>{
          fill('M-20 -7L-19 35L-17 42Q-3 49 17 42L20 35L20 -6Z',gradient(-20,10,20,10,[skin.light,skin.mid,skin.deep]))
          line('M-20 1L-19 35M20 2L20 35','#130f21',2.4)
        })
      }
    }
    fill(bottom,gradient(-55,245,47,276,[ink,shade,ink,shade,ink]),2.6)
    ctx.save();ctx.clip(new Path2D(bottom))
    fill('M-48 200Q-17 230 7 267L-2 326L-14 313L-24 260Q-31 240 -48 238Z',ink)
    fill('M7 268Q30 245 37 206L46 264L33 316L15 324Z',shade)
    fill('M-52 230Q-20 247 -18 333L-55 328Z',mid+'7a')
    fill(bottom,mesh)
    print(art,false)
    if(model.pattern===3){
      line('M-44 215Q-3 251 '+(near+9)+' 331',mid,7)
      line('M-44 216Q-6 253 '+(near+9)+' 331',rim,3.6)
      line('M-39 221Q-28 231 -23 245','#f1ffff',3)
      line('M41 220Q42 263 14 330',mid,6)
      line('M41 222Q41 265 13 330',rim,2.7)
      line('M'+(-52-4*thigh)+' 241Q'+(-57-6*thigh)+' 277 -47 325',rim+'88',2)
    }
    for(const knee of [near,far]){
      line('M'+(knee-22)+' '+(hem-6)+'q20 3 46 1','#050e2b',3)
      line('M'+(knee-19)+' '+(hem-4)+'l9 1','#598deb',1.4)
    }
    ctx.restore()
    at(0,0,0,()=>{
      // Let the shoulders tilt while the side seams stay aligned at the hips.
      ctx.transform(...pose.torso)
      fill('M-18 83L10 82L12 104L32 114L26 139L-22 146L-32 112L-20 107Z',
        gradient(-4,92,3,121,[skin.ink,skin.mid,skin.tone]))
      line('M-29 110L-20 107L-18 83M10 82L12 104L23 109','#130f21',2.2)
      fill('M-18 86L12 89L11 105L4 113L-17 103Z',skin.ink)
      line('M-27 113L-22 111M9 112L14 110',skin.light,2)
      if(model.suit>=2 || (model.suit===0&&wearsJammers(model)))return top(art,pose)
      // Blend the armpit into the rising arm without a seam across the joint.
      fill('M-45 109L-26 109L-17 127L-26 153L-41 165L-47 129Z',
        gradient(-38,109,-36,143,[skin.shadow+'00',skin.deep]))
      line('M-41 165Q-44 152 -47 134','#130f21',1.8)
      const upper='M-32 109L-23 108Q-8 126 8 126Q25 124 17 107L26 109Q50 132 43 165Q32 191 36 215L8 265Q-10 237 -42 217Q-28 192 -39 170Q-41 166 -38 163Q-16 139 -32 109Z'
      fill(upper,gradient(-45,152,45,158,[shade,shade,ink,shade,ink]),2.3)
      fill('M-43 165Q-22 150 -22 125L-10 160Q-7 178 16 168Q-14 192 7 239L-19 220L-29 182Z',ink)
      fill('M-19 120Q2 134 22 125L36 145Q5 142 -8 151Z',mid+'60')
      fill('M14 177Q28 175 39 164L34 195L35 213L13 247Z',shade)
      fill(upper,mesh)
      ctx.save()
      ctx.clip(new Path2D(upper))
      print(art,true)
      ctx.restore()
      if(model.pattern===3){
        line('M-29 111Q-16 140 -39 163Q-42 166 -39 169Q-15 180 -13 211Q-9 223 -2 239',mid,5)
        line('M-29 111Q-16 140 -39 163Q-42 166 -39 169Q-16 181 -13 209Q-10 225 1 240M38 171Q31 193 35 214L16 245',rim,2.7)
        line('M-24 119L-23 132M-31 174L-25 179M-14 201L-12 211M34 192L34 202','#c0ffff',2.1)
        line('M-19 114Q7 140 21 118',rim+'aa',1.6)
      }
      at(6,137,-3,()=>{
        ctx.transform(1,0,.15,1,0,0)
        flag(art)
      })
    })
  })
}
