import { athleteLook } from './identity.js'
import { drawLimb } from './limb.js'
import { gameFabric } from './materials.js'
import { makeHead } from './team/head.js'
import { tools } from './nova/render.js'
import { paintSwimmer } from './portrait.js'
import { clubCrest } from './club-crest.js'
import { expressiveModel } from './expression.js'

// A small, three-quarter-view rig for the map. The portrait uses exactly the
// studio's face, hair, cap and lenses. Leave training equipment at the pool.
export function walker(canvas,model,paint,tired){
  const c=canvas.getContext('2d')
  const look=athleteLook(model)
  const {kit,body,parts,onePiece,breadth,dimensions}=look
  const portrait=tired?expressiveModel(model,'rest'):model
  const art={...tools(c),...look.palette,model:portrait}
  const {at,fill,line,oval,gradient}=art
  const face=paint&&makeHead(paint,portrait)
  let fallback
  if(!face){
    fallback=document.createElement('canvas')
    paintSwimmer(fallback,portrait,[29,3,54,49])
  }
  const club=kit.clubTop
  const covered=club||model.suit>=2||onePiece
  const sleeves=club||model.suit>=2
  const long=club?club!=='tee':model.suit===3
  const top=club==='tee'?['#7c88a5','#f5fbff','#fff']:club==='legend'?['#05102d','#0d428c','#ffd158']:
    club?['#0b1020','#21273b','#676c7a']:covered?gameFabric(model):body
  const bottom=kit.clubBottom?['#101427','#292d43','#636887']:onePiece&&!sleeves?top:gameFabric(model,'shorts')
  const trim=club?(club==='legend'?'#ffcd42':'#efefff'):kit.trim
  const [shadow,tone,light]=body
  const width=breadth*(.8+.2*dimensions.width)
  const shoulder=27*width,hip=18*parts.belly
  const foot=(x,y,angle)=>at(x,y,angle,()=>{
    fill('M-8 -8L6 -8Q9 -3 19 0Q24 7 17 10H-9Q-12 5-8-8Z','#f4faff',2.4)
    fill('M-9 -5L-2 0L6 -3L11 1L4 5H-9Z',bottom[1])
    line('M-9 6H19','#415478',2)
  })
  // Plant each foot on the ground for half a cycle. On the way forward
  // lift the heel and solve the knee from the hip and the moving ankle.
  function leg(side,phase,stride,rise){
    const t=(phase+(side===1?.5:0))%1
    const swing=t>.5?Math.sin((t-.5)*Math.PI*2):0
    const reach=t<.5?1-t*4:-Math.cos((t-.5)*Math.PI*2)
    const start=[side*10,175-rise],end=[side*(15-stride*8)+reach*28*stride,244-side*2-19*swing*stride]
    const dx=end[0]-start[0],dy=end[1]-start[1],span=Math.hypot(dx,dy)
    const bend=Math.sqrt(Math.max(0,39**2-span**2/4))*stride
    const knee=[(start[0]+end[0])/2+dy*bend/span,(start[1]+end[1])/2-dx*bend/span]
    drawLimb(c,start,knee,end,[11*parts.thighs,7,5],body)
    const shorts=kit.clubBottom||!onePiece||model.suit!==1
    if(shorts){
      const angle=Math.atan2(start[0]-knee[0],knee[1]-start[1])*180/Math.PI
      at(...start,angle,()=>{
        const h=kit.clubBottom||model.suit===1?22:34
        c.scale(parts.thighs,h/34)
        fill('M-12 -6H12L10 34Q0 37-11 34Z',gradient(-11,0,10,0,[bottom[0],bottom[1],bottom[0]]),2)
        line('M-8 0L-7 32',trim,2.4)
      })
    }
    foot(...end,swing*stride*26)
  }
  function arm(side,swing,wave=0,seconds=0){
    const armX=side*shoulder*.9
    const elbow=[armX+side*7-swing*17,146-Math.abs(swing)*5]
    const hand=[armX+side*8+5-swing*33,172-15*Math.max(0,-swing)-6*swing*swing]
    const root=[armX,119]
    // Swing from the shoulder and elbow so the forearm keeps its length.
    const wag=Math.sin(seconds*14)*.37
    if(wave){
      const upper=.26+1.15*wave,lower=.4+(2.43+wag)*wave
      elbow[0]=armX+28*Math.sin(upper)
      elbow[1]=119+28*Math.cos(upper)
      hand[0]=elbow[0]+26*Math.sin(lower)
      hand[1]=elbow[1]+26*Math.cos(lower)
    }
    drawLimb(c,root,elbow,hand,[8*parts.arms,6,5],long?top:body)
    if(sleeves){
      at(...root,Math.atan2(armX-elbow[0],elbow[1]-119)*180/Math.PI,()=>{
        fill('M-10 18L-10 0Q0 -17 10 0V18Z',gradient(-10,0,10,0,[top[0],top[1],top[1]]),2)
        line('M-9 15H9',trim,2.4)
      })
    }
    at(...hand,wave*(-164-wag*57),()=>{
      c.scale(parts.hands,parts.hands)
      if(wave>.25){
        fill('M-6 -2Q-10 5-9 13Q-7 16-5 13L-4 9L-4 17Q-1 20 0 17L1 10L3 17Q6 18 6 15L5 9L8 13Q12 13 10 8L6-2Z',tone,1.8)
        if(model.watch)line('M-6 -4H6','#062341',6)
        return
      }
      fill('M-6 0Q-8 13 3 10Q11 8 6 0L3 -4H-4Z',tone,2)
      line('M2 3L6 5',shadow,1.4)
      if(model.watch&&side===1)line('M-6 -4H6','#062341',6)
    })
  }
  const torso=new Path2D('M-'+shoulder+' 116Q0 98 '+shoulder+' 116Q'+(shoulder+1)+' 136 '+hip+' 164L'+(hip+3)+' 179Q0 188 -'+(hip+3)+' 179L-'+hip+' 164Q-'+(shoulder+2)+' 140 -'+shoulder+' 116Z')
  return ({phase,stride,direction,seconds,wave=0})=>{
    const swing=Math.cos(phase*2*Math.PI)*stride
    const rise=(1-Math.cos(phase*4*Math.PI))*2*stride
    const breath=Math.sin(seconds*2.7)*(1-stride)
    c.clearRect(0,0,canvas.width,canvas.height)
    c.save()
    c.translate(canvas.width/2,canvas.height-4)
    c.scale(direction*canvas.height/260,canvas.height/260)
    c.translate(0,-255)
    leg(-1,phase,stride,rise)
    leg(1,phase,stride,rise)
    c.translate(0,-rise)
    oval(0,177,hip+3,11,bottom[1])
    c.translate(0,177)
    c.rotate((tired?.09:.035)*stride)
    c.scale(1,.95+.05*dimensions.height+.013*breath)
    c.translate(0,-177)
    arm(-1,swing)
    fill(torso,gradient(-shoulder,0,shoulder,0,covered?[top[0],top[1],top[1],top[0]]:top),2.5)
    if(covered){
      line('M-21 117L-13 147L-17 172',trim,3.8)
      line('M-17 173Q3 178 18 174',top[0],2)
      if(long){
        line('M4 115V181','#171d38',2.5)
        fill('M-19 107L-15 98L4 117L16 99L21 110L5 125Z',top[1],2)
      }
      if(club)clubCrest(c,12,131,12,club==='tee')
      else line('M7 131L13 134L18 128',trim,3)
    }else{
      fill('M-19 131Q-9 141 3 134Q13 141 21 132Q14 146 3 139Q-11 146-19 131Z',shadow)
      line('M-15 122L-2 125M8 125L19 121',light,1.6)
      fill('M-18 141L-5 149L-9 151L-6 163L-16 154Z',shadow)
      line('M-17 173Q2 176 18 173',bottom[1],8)
    }
    fill('M-11 91H11V114Q0 126-11 114Z',gradient(0,95,0,116,[shadow,tone]),2)
    arm(1,-swing,wave,seconds)
    c.translate(2+stride*3,74+(tired?4:0))
    c.rotate(.027*breath+.038*swing+(tired?.1:0))
    c.scale(model.avatar===1?-1:1,1)
    if(face)face(art,{blink:Math.max(0,1-Math.abs(seconds%4-2)*11),nudge:0})
    else c.drawImage(fallback,-55,-55,110,100)
    c.restore()
  }
}
