import { createDyedTexture } from '../leo/fabric.js'
import { randomKit } from '../leo/kit.js'
import { wrist } from '../leo/render.js'

// David's race kit belongs only to the coach preview. The club crest, lens
// reflections and white strap are part of the original 1024 × 1536 pose.
export const raceKit = {
  shorts:'#242735', panels:'#0645d8', trim:'#00bce9', pattern:'plain',
  cap:'#242735', lens:'#05c7bb', watch:0, strap:'#242735', band:0, cuff:'#05c7bb',
}

export function randomRaceKit(random=Math.random) {
  const {shirt,shorts,trim,pattern,watch,strap,band,cuff}=randomKit(random)
  return {shorts,panels:shirt,trim,pattern,cap:shorts,lens:trim,watch,strap,band,cuff}
}

const levels={cap:42,lens:208,shorts:34,panels:144,trim:225}
const fit={watch:[767,773,.04],band:[247,775,.05]}

export function davidZone(x,y,r,g,b) {
  if(y<180) {
    if(x>=530 && x<=623 && y>=132 && y<=168 && Math.max(g,b)>r+35)return 'lens'
    // The hem rises over the temple. Keep the seahorse, lettering and strap.
    if(x>=395 && x<=612 && y<95+.42*(611-x) && b>=r-4 && b<164 && r>9)return 'cap'
  }
  if(y<646 || y>1005 || x<338 || x>680 || r>g+5 || b<10)return
  if(g>92 && g>b*.62 && b>r+55)return 'trim'
  if(b>r+34 && b>g+18)return 'panels'
  if(b<100 && b>=r-3)return 'shorts'
}

export function davidArtist(image) {
  const dye=createDyedTexture(image,raceKit,levels,davidZone)
  return (canvas,kit)=>{
    const ctx=canvas.getContext('2d')
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(dye(kit),0,0)
    ctx.save()
    ctx.lineJoin='round'
    wrist(ctx,kit,fit)
    ctx.restore()
  }
}
