import { materials } from '../nova/materials.js'
import { tools } from '../nova/render.js'

// Landmarks on each original drawing, before the head is attached to the
// neck. The inner edge runs below the smile. David is seen in profile.
const faces=[
  {lip:[529,234,7],chin:[532,263,7],
    cheek:'M458 213Q473 256 502 248Q541 279 561 241L569 237L581 218',
    edge:'Q580 250 547 281Q540 290 525 287Q479 272 459 234Z'},
  {lip:[478,170,-13],chin:[476,198,-8],
    cheek:'M411 153L423 172L433 175Q455 209 497 190Q516 186 535 149',
    edge:'Q537 180 504 206L484 222Q467 232 435 208Q415 193 411 153Z'},
  {lip:[526,180,17],chin:[523,209,14],
    cheek:'M458 148Q477 192 499 188Q534 222 554 193L565 188L580 165',
    edge:'Q577 196 541 222Q527 236 509 225Q466 198 458 171Z'},
  {lip:[513,168,10],chin:[515,195,10],
    cheek:'M452 141Q472 180 489 178Q521 210 541 179L554 173L562 158',
    edge:'Q561 185 534 208Q522 223 507 216Q460 196 452 165Z'},
  {lip:[599,209,-12],chin:[594,226,-4],
    cheek:'M478 163Q502 196 544 199Q564 201 575 215Q590 231 612 222',
    edge:'L609 243Q602 259 569 251Q505 231 494 220Q483 209 478 163Z'},
]

export function drawBeard(ctx,model){
  const {lip,chin,cheek,edge}=faces[model.avatar]
  const profile=model.avatar===4
  const {fill,line,oval,at,gradient}=tools(ctx)
  const [root,shadow,base,light]=materials(model).hair
  const full=model.beard===5,stubble=model.beard===2
  if(stubble||model.beard>=4){
    ctx.save()
    if(stubble)ctx.globalAlpha=.38
    const jaw=cheek+edge
    const [x,y]=chin
    fill(jaw,gradient(x,y-48,x-6,y+27,[shadow,base,shadow,root]),stubble?0:2.6)
    ctx.clip(new Path2D(jaw))
    for(let i=0;i<34;i++){
      const u=x-131+4.9*i
      const dir=(x-u)*.13
      if(stubble){
        for(let j=0;j<20;j++)oval(u+(j%2)*2.1,y-73+j*5.2+Math.sin(i*17+j),1.25,1.8,root)
      }else{
        const v=y-4-Math.abs(x-u)*.36+Math.sin(i*9)*5
        line('M'+u+' '+v+'q'+dir+' 5 '+dir+' 16',i%3?shadow:light+'88',2.2)
      }
    }
    ctx.restore()
  }

  if(!stubble){
    at(...lip,()=>{
      if(profile)ctx.scale(.68,.92)
      else if(model.avatar===1)ctx.scale(-1,1)
      fill('M3 -6C-4 -14 -21 -7 -28 -3Q-34 0 -38 -3Q-32 6 -22 3Q-5 -2 3 -1Q10 -2 21 2Q28 4 30 -2Q25 -1 20 -5Q11 -12 3 -6Z',
        gradient(0,-10,0,4,[base,shadow,root]),1.8)
      fill('M-25 -2Q-8 -11 0 -6L-11 -5L-9 -7ZM8 -7Q13 -8 19 -3Z',light+'95')
    })
  }
  if(model.beard===3||full){
    at(...chin,()=>{
      if(profile)ctx.scale(.72,1)
      if(full){
        fill('M-44 -9Q-25 7 -9 2L0 -1Q18 7 28 -12Q28 16 19 26L21 19Q13 33 0 36L2 32Q-9 37 -17 32L-15 35Q-31 31 -42 10L-38 12Z',
          gradient(0,-5,0,33,[shadow,base,shadow,root]),2.2)
        fill('M-35 2L-15 24L-19 14L-9 20L-12 9L-4 11L-9 4Q-25 10 -35 2ZM13 9L23 1L12 21L15 12L4 18Z',root+'a8')
        line('M-24 13L-19 19M-28 11L-25 15M9 10L6 15',light+'b0',2)
      }else{
        fill('M-23 6Q-15 11 -9 0Q-1 4 7 0Q11 9 19 6Q18 24 6 29L7 25L-1 32L-5 28L-7 31Q-25 23 -23 6Z',
          gradient(-6,0,1,29,[root,base,shadow,root]),2.1)
        line('M-17 12L-11 20M-9 10L-5 16M11 12L8 16',light+'b0',2)
      }
    })
  }
}
