import { faceLandmarks,rigs } from '../face/rig.js'
import { irises } from '../leo/fabric.js'
import { collarGoggles, kitFor } from '../../../shared/legends-outfit.js'

// Same coordinate system as the cover. The jaw is the seam between the head
// and animated neck. Leave room above the crown and to the sides for hair.
export const headCrop=[236,-48,524,480]
const heads=[
  {pivot:[512,190],scale:.338, jaw:'M0 283H452L458 237Q477 271 520 289Q539 294 553 278L604 240H1024'},
  {pivot:[480,129],scale:.346, jaw:'M0 206H432L464 224Q491 235 541 169L548 189H1024'},
  {pivot:[509,134],scale:.344, jaw:'M0 191H449L458 170Q468 205 518 232L537 230L601 192H1024'},
  {pivot:[495,128],scale:.36, jaw:'M0 204H444L451 172Q468 209 515 223L536 212L579 160H1024'},
  {pivot:[511,143],scale:.318, jaw:'M0 169H437Q451 182 456 210H480L487 221Q495 236 566 256L592 257L634 224H1024'},
]

// Lia's original plait sits in front of the shoulder all the way to the tie.
const plait='M0 242L355 241L379 270Q395 289 392 296L398 320L414 340L411 372L427 394L442 390L455 337L449 262L460 171Q472 207 518 232L537 230L601 192H1024'
export function headMask(model){
  const braid=model.avatar===2 && !model.cap && model.hair===3
  return new Path2D((braid?plait:heads[model.avatar].jaw)+'V-100H0Z')
}

// Rasterize once per wardrobe edit, never per animation frame. A jacket's
// neck strap is drawn on the rig and does not belong to the head texture.
export function makeHead(paint,model,origin,density=1){
  const [x,y,w,h]=headCrop
  const {pivot:[cx,cy],scale}=heads[model.avatar]
  function layer(view,kit){
    const sheet=document.createElement('canvas')
    sheet.width=w*density
    sheet.height=h*density
    paint(sheet,model,view,kit)
    return sheet
  }
  const kit=kitFor(model)
  const pair=faceLandmarks(model,irises[model.avatar])
  const lips=rigs[model.avatar].mouth
  const [mouth]=faceLandmarks(model,[lips])
  const base=layer('head',{...kit,goggles:0})
  const glasses=kit.goggles && (!collarGoggles(model) || model.position) && layer('glasses',kit)
  return (art,{blink,nudge,snack,chew,laugh,pout})=>{
    const {ctx}=art
    if(origin)ctx.translate(-origin[0],-origin[1])
    else {
      ctx.scale(scale,scale)
      ctx.translate(-cx,-cy)
    }
    ctx.drawImage(base,x,y,w,h)
    if(blink>0 && !(glasses && model.position))blinkEyes(art,blink,pair)
    if(snack!=null||laugh||pout){
      ctx.save()
      ctx.translate(...mouth.slice(0,2))
      ctx.rotate(lips[3])
      react(ctx,lips[2],model.avatar===1?-1:1,art.skin,snack,chew,laugh,pout)
      ctx.restore()
    }
    if(glasses)ctx.drawImage(glasses,x,y-8*nudge,w,h)
  }
}

// Draw in the personalised face's local frame, so the bite follows the nod.
function react(c,width,side,skin,snack,chew=0,laugh=0,pout=0){
  if(pout){
    c.globalAlpha*=pout
    c.save()
    c.scale(width/30,1)
    const cover=c.createRadialGradient(0,4,10,0,4,49)
    cover.addColorStop(0,skin.tone)
    cover.addColorStop(.63,skin.tone)
    cover.addColorStop(1,skin.tone+'00')
    c.fillStyle=cover
    c.beginPath()
    c.ellipse(0,5,47,21,0,0,Math.PI*2)
    c.fill()
    c.lineWidth=8
    c.lineCap='round'
    c.strokeStyle='#481827'
    c.stroke(new Path2D('M-23 13Q0 -14 23 13'))
    c.restore()
    c.translate(-side*108,-120)
    c.scale(1+pout*.2,1+pout*.2)
    const mark=new Path2D('M-24 -6Q-6 -6 -6 -24M6 -24Q6 -6 24 -6M24 6Q6 6 6 24M-6 24Q-6 6 -24 6')
    c.lineWidth=12
    c.strokeStyle='white'
    c.stroke(mark)
    c.lineWidth=7
    c.strokeStyle='#ef4655'
    c.stroke(mark)
    return
  }
  c.save()
  c.scale(width/30,1)
  c.fillStyle='#ff5a6088'
  for(const x of [-39,39]){
    c.beginPath()
    c.ellipse(x,-4,9+chew*6,5+chew*5,0,0,Math.PI*2)
    c.fill()
  }
  const open=snack==null?.55+1.15*laugh:snack<.26?1.5:1.04-.8*chew
  c.translate(0,chew*4)
  c.scale(1,open)
  const grin=new Path2D('M-32 -6Q0 3 32 -6C23 29 -21 29 -32 -6Z')
  c.fillStyle='#51142c'
  c.fill(grin)
  c.clip(grin)
  c.fillStyle='#ff7e88'
  c.fill(new Path2D('M-22 26Q-1 -2 23 24Z'))
  c.fillStyle='white'
  c.fill(new Path2D('M-32 -5Q0 5 32 -5L22 4Q0 11 -23 4Z'))
  c.restore()
  if(snack==null)return
  if(snack<.32){
    const t=Math.min(1,snack/.26)
    const size=Math.min(1,snack*13,(.32-snack)*15)
    c.translate(side*(144*(1-t)**2+15),14+278*(1-t)**2)
    c.rotate(side*(t-.6))
    c.scale(size,size)
    c.fillStyle='#593729'
    c.fill(new Path2D('M-3 -18Q-1 -48 -14 -55L-5 -59Q10 -42 4 -18Z'))
    c.fillStyle='#a1ea53'
    c.fill(new Path2D('M2 -36Q6 -65 41 -59Q34 -32 2 -36Z'))
    const fruit=new Path2D('M0 -28C-46 -54 -57 5 -29 34Q-18 46 0 39Q16 46 28 34C57 5 46 -54 0 -28Z')
    c.fillStyle='#fa384c'
    c.strokeStyle='#6c1730'
    c.lineWidth=4
    c.fill(fruit)
    c.stroke(fruit)
    c.strokeStyle='#ffd2c6'
    c.lineWidth=7
    c.stroke(new Path2D('M-29 -2Q-30 -16 -18 -19'))
  }else{
    const t=(snack-.32)/.68
    c.globalAlpha*=Math.sin(Math.PI*t)
    c.translate(-side*(102+18*t),-15-111*t)
    c.scale(1+chew*.18,1+chew*.18)
    const heart=new Path2D('M0 24C-60 -14 -18 -46 0 -21C18 -46 60 -14 0 24Z')
    c.strokeStyle='white'
    c.lineWidth=7
    c.stroke(heart)
    c.fillStyle='#ff4874'
    c.fill(heart)
  }
}

// The upper lid closes toward the lower lash line. The farther eye is
// foreshortened, especially in David's side-facing portrait.
function blinkEyes({ctx,at,model,fill,line,gradient,skin},amount,pair){
  const angle=Math.atan2(pair[1][1]-pair[0][1],pair[1][0]-pair[0][0])*180/Math.PI
  pair.forEach(([x,y],i)=>at(x,y,angle,()=>{
    const far=model.avatar===1 ? !i : i
    ctx.scale(model.avatar===4?(far?.36:.86):far?.85:1,model.avatar===4?.62:1)
    if(model.face){
      const {size=0,opening=0}=model.face
      ctx.scale(1+size*.03,1+size*.024+opening*.035)
    }
    const edge=-16+30*amount
    const arc='M-23 -4Q0 '+(edge*2+4)+' 22 -4'
    fill(arc+'Q20 -25 0 -21Q-19 -23 -23 -4Z',gradient(0,-20,0,12,[skin.mid,skin.tone,skin.shadow]))
    line(arc,'#1b1120',4)
  }))
}
