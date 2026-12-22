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
    const ankle=near?[-44,-40,-44,-42,-48][model.avatar]:[23,41,28,25,36][model.avatar]
    const knee=x+hip*.57+(near?-4:3)*pose.bend
    const k=346+y*.54
    // Two calf contours, tapering to a fixed Achilles and planted foot.
    const outer=21+3.8*calf,inner=18+3.7*calf
    const shin=knee+(ankle-knee)*.35
    const l=shin-(near?outer:inner),r=shin+(near?inner:outer)
    const d='M'+(knee-21)+' 308H'+(knee+21)+'Q'+(knee+19)+' '+k+' '+(knee+15)+' '+(k+11)+
      'C'+(r+4)+' 382 '+(r+1)+' 396 '+(ankle+11)+' 432Q'+(ankle+9)+' 451 '+(ankle+11)+' 471L'+(ankle-12)+' 471Q'+
      (ankle-10)+' 451 '+(ankle-12)+' 432C'+(l-2)+' 396 '+(l-4)+' 387 '+(knee-17)+' '+(k+9)+'Z'
    fill(d,gradient(knee-17,340,knee+19,350,[skin.light,skin.mid,skin.shadow]),2.35)
    art.ctx.save()
    art.ctx.clip(new Path2D(d))
    fill('M'+(knee-22)+' 330H'+(knee+22)+'L'+(knee+13)+' '+(k+9)+
      'Q'+(knee-3)+' '+(k+23)+' '+(knee-21)+' 341Z',skin.shadow)
    at(knee,k,0,()=>{
      fill('M-16 -14L11 -11L8 3L-2 10L-12 5Z',skin.tone)
      line('M-12 -7Q-5 -2 0 -5',skin.light,2.4)
      line('M-13 9L-8 12M6 4L11 -3',skin.deep,1.3)
    })
    fill('M'+(knee+9)+' '+(k+11)+'Q'+(r-4)+' 378 '+(shin+4)+' 399L'+(ankle+4)+' 465L'+(ankle+21)+' 477L'+(r+12)+' 354Z',skin.deep+'92')
    fill('M'+(knee-10)+' '+(k+15)+'Q'+(l-4)+' 394 '+(ankle-9)+' 431L'+(shin-4)+' 395Z',skin.tone)
    line('M'+(knee-16)+' '+(k+15)+'Q'+(l-6)+' 388 '+(l+4)+' 415L'+(ankle-11)+' 444',skin.rim,2.1)
    line('M'+(r-3)+' 382L'+(r-3)+' 395M'+(ankle+10)+' 433L'+(ankle+8)+' 444',skin.light,1.4)
    art.ctx.restore()
    at(ankle,466,0,()=>{
      if(model.fins)return fin(art,near)
      if(near && wearsJammers(model))art.ctx.scale(-1,1)
      if(near)art.ctx.scale(.9,1)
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
  const [ink,shade,mid,rim]=art.shorts
  const [x,y]=pose.hip
  const thigh=pose.build.thighs+(model.build===1?.37:.16)
  at(x,y,0,()=>{
    const near=-28-x*.43-4*pose.bend,far=23-x*.43+3*pose.bend
    const short=model.suit===1
    const hem=(short?295:330)-y*.55
    const bottom='M-41 210C'+(-58-7*thigh)+' 237 '+(-63-7*thigh)+' 275 '+(near-22)+' '+(hem-1)+
      'Q'+near+' '+(hem+3)+' '+(near+22)+' '+hem+
      'Q'+(1+3*thigh)+' 298 4 269Q'+(4-3*thigh)+' 298 '+(far-19)+' '+hem+'Q'+(far+3)+' '+(hem+5)+' '+(far+23)+' '+hem+
      'C'+(56+7*thigh)+' 285 '+(57+7*thigh)+' 242 35 210Z'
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
    fill('M-57 232Q-21 245 -19 277Q-28 312 -20 333L-55 328Z',mid+'75')
    fill('M9 269Q30 246 47 240Q31 260 30 277L14 327L7 321Z',mid+'68')
    line('M-52 250Q-57 275 -50 308M49 259Q53 285 46 306',rim+'92',2.4)
    fill(bottom,mesh)
    print(art,false)
    if(model.avatar===4){
      const path='M-47 222Q-40 243 -45 257Q-24 292 -25 337M43 224Q47 251 50 259Q29 293 29 337'
      line(path,cloth[2],12)
      line(path,rim,1.8)
    }else if(!model.design && model.pattern===3){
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
      const [ink,shade,mid,rim]=cloth
      // Let the shoulders tilt while the side seams stay aligned at the hips.
      ctx.transform(...pose.torso)
      // Carry the neck under the jaw even when the head turns or leans.
      fill('M-14 74L9 72Q7 98 13 103L32 114L26 139L-22 146L-32 112L-19 106Q-13 103 -14 74Z',
        gradient(-15,96,10,109,[skin.deep,skin.mid,skin.tone]))
      line('M-29 110L-19 106Q-13 104 -14 74M9 72Q7 99 13 103L24 109','#130f21',2.1)
      fill('M-14 74L8 78L9 97L4 101L-9 94L-13 98Z',skin.shade)
      fill('M-12 94L-4 103L1 114L-6 109Z',skin.shadow)
      line('M-19 108L-10 111M8 111L14 108',skin.light,1.6)
      if(model.suit>=2 || (model.suit===0&&wearsJammers(model)))return top(art,pose)
      // Blend the armpit into the rising arm without a seam across the joint.
      fill('M-45 109L-26 109L-17 127L-26 153L-39 165L-45 134Z',
        gradient(-38,109,-36,143,[skin.shadow+'00',skin.deep]))
      line('M-39 164Q-43 152 -45 134','#130f21',1.8)
      const upper='M-32 109L-23 108Q-8 126 8 126Q25 124 17 107L26 109Q50 132 43 165Q31 189 36 215L5 268Q-10 237 -42 217Q-28 192 -39 170Q-41 166 -38 163Q-16 139 -32 109Z'
      fill(upper,gradient(-45,152,45,158,[shade,shade,ink,shade,ink]),2.3)
      fill('M-43 165Q-22 150 -22 125L-10 160Q-7 178 16 168Q-14 192 7 239L-19 220L-29 182Z',ink)
      fill('M-19 120Q2 134 22 125L36 145Q5 142 -8 151Z',mid+'60')
      fill('M14 177Q28 175 39 164L34 195L35 213L13 247Z',shade)
      fill('M-29 142Q-19 164 -4 160Q9 159 14 152Q30 164 42 150L39 167Q29 171 19 167Q8 163 0 170Q-23 181 -29 142Z',ink+'8a')
      fill('M-33 213Q-21 192 -24 180L-13 212L-7 231Z',mid+'44')
      fill(upper,mesh)
      ctx.save()
      ctx.clip(new Path2D(upper))
      print(art,true)
      ctx.restore()
      if(!model.design && model.pattern===3){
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
