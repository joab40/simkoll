import { faceLandmarks } from '../face/rig.js'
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
  const base=layer('head',{...kit,goggles:0})
  const glasses=kit.goggles && (!collarGoggles(model) || model.position) && layer('glasses',kit)
  return (art,{blink,nudge})=>{
    const {ctx}=art
    if(origin)ctx.translate(-origin[0],-origin[1])
    else {
      ctx.scale(scale,scale)
      ctx.translate(-cx,-cy)
    }
    ctx.drawImage(base,x,y,w,h)
    if(blink>0 && !(glasses && model.position))blinkEyes(art,blink,pair)
    if(glasses)ctx.drawImage(glasses,x,y-8*nudge,w,h)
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
