import { braid, paintHair } from './hair.js'

// Three-quarter portrait, drawn in head space. The curls follow the head
// with their own phase. Eyelids, mouth and lens position remain independent.
const dark='#160f20'

export function paintCurls({at,oval,fill,line}, [root,curl,shine]){
  // Scalloped silhouette with a warm key light and a cool rim from the pool.
  const tufts=[
    [-15,-47,13],[-33,-45,12],[-45,-39,12],[-53,-29,10],[-56,-17,13],
    [-58,-4,10],[-48,4,12],[-39,11,9],[-30,-17,22],[-52,-32,7],[-34,-31,17],
    [-43,-16,11],[-16,-37,14],[-29,-2,11],[-53,8,6],[-60,-21,6],
  ]
  for(const [x,y,r] of tufts) oval(x,y,r+1,r+1,root)
  for(const [i,[x,y,r]] of tufts.entries()){
    at(x,y,i*107,()=>{
      oval(0,0,r,r*.94,root)
      fill('M-'+r+' 0q1 -'+r+' '+r+' -'+r+'q'+r+' 0 '+r+' '+r+'q-6 -9 -'+r+' 0Z',curl)
      line('M-6 0Q-5 -7 2 -6Q6 -4 5 -1',shine,1.8)
      line('M-3 -1Q1 -6 3 -2',curl,1.3)
    })
  }
  line('M-65 -24Q-64 -34 -55 -36M-56 -38Q-52 -50 -42 -49M-42 -52Q-37 -57 -29 -55M-26 -56Q-19 -63 -10 -58','#ffe2ad',2.2)
  line('M-67 -12Q-72 -7 -66 -3M-58 6Q-59 13 -52 14','#86b7fa',1.7)
  line('M-48 -17q-7 -4 -9 3q-1 6 5 5M-31 -38q-8 -8 -12 1M-53 -26q-1 -5 5 -6',shine,1.8)
  for(const [x,y] of [[-60,-23],[-45,-43],[-38,-47],[-26,-51],[-57,-33],[-51,-15]])oval(x,y,1.6,1.2,'#ffd18e')
}

export function paintFace(art,pose,bun){
  const {at,oval,fill,line,gradient,ctx,skin,model,hair,iris,lens}=art
  const {head,tilt,blink,smile,nudge,bounce}=pose
  at(...head,tilt,()=>{
    const leo=model.avatar===1, ren=model.avatar===3
    ctx.scale(leo?1.06:1,ren?1.045:1)
    if(!model.cap && model.hair===3)braid(art,pose)
    if(bun)at(0,bounce,-bounce*.8,()=>ctx.drawImage(bun,-76,-70,104,96))
    fill('M-27 14C-41 0 -43 -25 -29 -36Q-12 -54 14 -40Q35 -36 32 -9L23 2Z',hair[0],2)
    fill('M-27 -7 Q-23 -29 9 -26Q31 -24 32 -7L31 7Q33 18 24 26L14 34Q8 38 1 35L-17 26Q-24 23 -26 13Z',
      gradient(0,-20,0,35,[skin.deep,skin.tone,skin.shadow]),2.2)
    fill('M-28 1L-24 -17L-8 -24L28 -20L31 -9Q8 -17 -16 -11L-21 7L-16 20L5 34L-18 25L-26 16Z',skin.shade)
    fill('M-17 25L5 33L14 33L23 26Q10 39 5 35Z',skin.tone)
    line('M30 -8L29 1M29 12L27 17M16 31L22 26',skin.rim,1.45)
    // Ear, temple and baby curls
    fill('M-21 3Q-27 -8 -34 0Q-40 9 -28 16Q-24 18 -21 14',
      gradient(-34,1,-24,14,[skin.tone,skin.shadow]),1.65)
    line('M-32 6Q-30 0 -26 6L-25 10L-28 9',skin.ink,1.75)
    line('M-30 11L-27 13',skin.light,1.25)
    paintHair(art)
    // The eyelid closes over the whole iris rather than shrinking the pupil.
    for(const [x,y,scale] of [[-6,3,1],[21,2,.81]]){
      at(x,y,0,()=>{
        ctx.scale(scale,ren?.83:leo?.91:1)
        fill('M-10 -7Q-5 -13 3 -11L9 -8L8 -6Q-1 -10 -10 -6Z',dark)
        oval(-1,11,8,2.1,'#ff815e69')
        const lid='M-9 '+(1+blink*2)+'Q-4 '+(-9+blink*17)+' 5 '+(-4+blink*8)+'L9 '+(0+blink*2)
        if(blink<.9){
          ctx.save()
          const eye=new Path2D('M-8 1Q-6 -6 2 -5Q8 -5 8 2Q5 7 -2 6Q-6 6 -8 1Z')
          ctx.clip(new Path2D(lid+'V8H-10Z'))
          ctx.fillStyle='#fff9e6';ctx.fill(eye);ctx.clip(eye)
          oval(1,.5,5.6,6.6,dark)
          oval(1,1.2,4.4,5.1,gradient(0,-1,0,6,['#22172c',iris]))
          oval(1,-.3,2.9,4.4,'#140f21')
          oval(-.8,-2,1.9,1.75,'#fff')
          oval(3.1,2.7,.95,.9,'#fff6af')
          ctx.restore()
        }
        line(lid,dark,2.3)
        if(blink<.35)line('M-9 1L-11 -1M-5 5L-2 6','#471927',1)
      })
    }
    fill('M13 5L16 11L10 12L8 10Z',skin.deep)
    line('M11 8L13 9',skin.rim,1.3)
    at(9,18,leo?-8:ren?2:-5,()=>{
      ctx.scale(leo?1.13:ren?.91:1,(ren?.45:.68)+smile*.38)
      fill('M-14 -2Q-4 0 14 -2Q8 10 1 9Q-8 9 -14 -2Z','#591728',1.4)
      fill('M-7 5Q-1 3 6 6L2 8Q-4 8 -7 5Z','#ff8680')
      fill('M-12 -1Q-4 1 12 -1L8 3Q0 5 -8 3Z','#fffbea')
      line('M-1 12L4 11',skin.light,1.2)
    })
    if(leo)for(const [x,y] of [[-12,9],[-8,10],[2,11],[5,10],[19,12],[23,9],[26,14]])oval(x,y,1.18,.95,skin.shade)
    for(const [x,y] of [[-11,13],[-6,14],[-2,11],[24,12],[27,10]])oval(x,y,.76,.64,skin.deep)
    // Mirrored lenses with two reflected fluorescent lights.
    if(!lens)return
    const collar=model.suit===3 && !model.position
    if(collar)line('M-24 33L-10 56L19 56L26 30','#1a2636',5)
    at(0,(collar?55:model.position?3:-25)-3*nudge,collar?3:-3,()=>{
      if(!collar){
        const band=model.position?'M-33 -5L-17 -2L31 0':'M-38 15Q-34 2 -18 1L31 0'
        line(band,dark,7)
        line(band,lens[1],3)
      }
      line('M6 -2Q10 -5 14 -1','#d5f6ff',3.5)
      for(const [x,y,s] of [[-8,0,1],[23,1,.81]]){
        at(x,y,x>0?16:-7,()=>{
          ctx.scale(s,1)
          fill('M-14 -5Q-8 -12 7 -9Q17 -7 13 3Q10 10 -6 9Q-17 9 -14 -5Z','#07204c',2)
          fill('M-12 -4Q-9 -10 6 -8Q14 -6 11 2Q8 7 -4 7Q-15 7 -12 -4Z',
            gradient(-11,-1,11,1,lens))
          line('M-12 -4Q-9 -10 5 -8M-10 5Q-5 9 5 6','#8bffff',1.4)
          fill('M-7 -7L-3 -8L-6 3L-9 5ZM-1 -8L1 -8L-1 -4L-3 -4Z','#d4feff')
          oval(8,-5,1.8,1.2,'#fff')
        })
      }
    })
  })
}
