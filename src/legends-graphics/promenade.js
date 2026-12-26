import { athleteLook } from './identity.js'
import { drawLimb } from './limb.js'
import { walkArm,walkPose } from './walk-pose.js'
import { gameFabric } from './materials.js'
import { makeHead } from './team/head.js'
import { tools } from './nova/render.js'
import { flag } from './nova/kit.js'
import { paintSwimmer } from './portrait.js'
import { clubCrest } from './club-crest.js'
import { expressiveModel } from './expression.js'
import { collarGoggles } from '../../shared/legends-outfit.js'
import { drawNeckGoggles } from './team/goggles.js'

const degrees=180/Math.PI

// The map has its own articulated silhouette, with the studio's face and kit.
export function walker(canvas,model,paint,tired){
  const c=canvas.getContext('2d')
  const look=athleteLook(model)
  const {kit,body,parts,onePiece,breadth,dimensions}=look
  const portrait=tired?expressiveModel(model,'rest'):model
  const art={...tools(c),...look.palette,model:portrait}
  const {at,fill,line,oval,gradient,skin}=art
  const face=paint&&makeHead(paint,portrait)
  let fallback
  if(!face){
    fallback=document.createElement('canvas')
    paintSwimmer(fallback,portrait,[29,3,54,49])
  }
  const club=kit.clubTop
  const sleeves=club||model.suit>=2
  const long=club?club!=='tee':model.suit===3
  const top=club==='tee'?['#7c88a5','#f5fbff','#fff']:club==='legend'?['#05102d','#0d428c','#ffd158']:
    club?['#0b1020','#21273b','#676c7a']:sleeves||onePiece?gameFabric(model):body
  const bottom=kit.clubBottom?['#101427','#292d43','#636887']:onePiece&&!sleeves?top:gameFabric(model,'shorts')
  const trim=club?(club==='legend'?'#ffcd42':'#efefff'):kit.trim
  const width=breadth*(.7+.3*dimensions.width)
  const shoulder=(model.avatar===4?28:25)*width
  const waist=19*parts.belly
  const frame=width*parts.arms*(model.avatar===4?1.09:1)
  const skinFill=[skin.shade,skin.shadow,skin.mid,skin.tone,skin.shadow]
  const cloth=[top[0],top[1],top[1],top[0]]
  const fabric=[bottom[0],bottom[1],bottom[1],bottom[0]]
  const bare=!sleeves&&!onePiece
  const short=kit.clubBottom||model.suit===1
  const suit=onePiece&&!sleeves&&!kit.clubBottom
  const outline='#120f23'

  function shoe([x,y],angle,far){
    at(x,y,angle,()=>{
      c.scale(far?.93:1,1)
      fill('M-6 -10H6L7 0H-7Z','#f0f7ff',1.7)
      line('M-5 -7H5',bottom[1],2)
      fill('M-8 -4Q-4 -1 4 -5L7 -5Q10 -1 18 2Q23 3 21 8Q16 12 -9 9Q-11 0-8-4Z',bottom[0],2.2)
      fill('M-8 -3L-2 2L8 -3L13 1L4 6H-8Z',bottom[1])
      fill('M-9 5Q-1 6 6 5Q13 4 21 5L21 8Q14 11-9 9Z','#edf9ff',1.3)
      line('M-6 0L-2 3L6 -1',trim,2)
      line('M7 -3L5 0M11 -1L9 1','#fff',1.4)
    })
  }
  function leg({hip,knee,ankle,angle},side){
    const far=side===1
    const thigh=12*parts.thighs*(far?.96:1)
    drawLimb(c,hip,knee,ankle,[thigh,7.6,4.4],body)
    at(...knee,Math.atan2(knee[0]-ankle[0],ankle[1]-knee[1])*degrees,()=>{
      fill('M-6 -1Q-1 6 5 1L4 4L-1 8L-5 5Z',skin.shadow)
      line('M5 8Q6 13 3 21',skin.tone,1.8)
    })
    if(!onePiece||!short||kit.clubBottom||sleeves){
      at(...hip,Math.atan2(hip[0]-knee[0],knee[1]-hip[1])*degrees,()=>{
        c.scale(thigh/12,(short?(kit.clubBottom==='loose'?26:19):36)/36)
        const loose=kit.clubBottom==='loose'
        fill(loose?'M-12 -4Q0 -11 12 -4L14 34Q0 39 -14 35Z':
          'M-12 -5Q0 -11 12 -5Q14 9 9 34Q0 38 -10 34Q-15 12 -12 -5Z',gradient(-13,0,13,0,fabric),1.9)
        fill('M-10 4L-2 9L8 4L-3 15L-9 20Z','#06102d46')
        line('M-8 1Q-11 10 -5 21L-4 34',kit.clubBottom?bottom[2]:trim,2.4)
        line('M0 10L7 7L5 18','#ffffff30',1.5)
        if(kit.clubBottom&&!far)clubCrest(c,2,24,10,false,model.swimClub)
      })
    }
    shoe(ankle,angle,far)
  }

  function hand(side,open){
    c.scale(parts.hands,parts.hands)
    if(open){
      fill('M-5 -2L-9 11Q-9 14-6 13L-4 7L-5 16Q-4 19-2 17L0 8L0 18Q2 20 3 17L4 8L6 15Q9 17 9 14L7 4L11 7Q15 7 12 3L6 -3Z',skin.mid,1.6)
      fill('M-4 1Q2 0 6 4L4 8L-3 7Z',skin.tone)
      line('M7 3L4 2L2 4',skin.shadow,1.4)
    }else{
      fill('M-5 -2Q-8 6 -4 12Q0 15 5 12L5 8Q10 10 8 5L5 -2Z',skin.mid,1.9)
      fill('M-4 0Q-3 6 1 7L5 9L4 12L-3 11Z',skin.shadow)
      line('M5 8L3 5M1 12L1 10M-2 12L-2 10',skin.shade,1)
      line('M5 2L6 5',skin.light,1.7)
    }
    if(model.watch&&side===1){
      line('M-6 -3H6',kit.strap,6)
      oval(0,-3,5,5,outline)
      oval(0,-3,3,3,'#27d8f6')
    }
    if(kit.band&&side===-1)line('M-5 -3H5',kit.cuff,5)
  }
  function arm(side,swing,stride,wave,seconds){
    const brace=side===-1&&!tired&&model.avatar<4?1-stride:0
    const {root,elbow,wrist,upper,lower}=walkArm(side,shoulder,swing,stride,wave,seconds,brace)
    const radius=frame*(long?10.7:9.5)
    drawLimb(c,root,elbow,wrist,[radius,(long?8:6.7)*frame, long?6:4.7],long?top:body)
    at(...root,-upper*degrees,()=>{
      c.scale(frame,1)
      if(sleeves){
        fill(long?'M-10 18Q-16 -9 -1 -10Q11 -10 11 8L8 24L-1 20L-8 25Z':
          'M-11 18Q-15 -9 -1 -10Q12 -10 11 18Q0 21 -11 18Z',gradient(-11,0,12,0,cloth),1.9)
        if(!club)line('M-5 -7Q-9 0 -7 16',trim,long?5:3)
        if(!long)line('M-10 15Q0 17 10 15',trim,1.7)
        else fill('M-9 11L4 21L-7 18L-9 23Z',top[0])
      }else{
        fill('M-8 11Q-13 -6 -2 -9Q10 -10 9 8L6 14L0 19L-6 16Z',gradient(-10,0,10,0,skinFill))
        line('M-8 11Q-13 -6 -2 -9Q9 -10 9 5',outline,1.6)
        line('M-6 -3Q-3 -8 3 -6',skin.light,2)
        fill('M-7 5L-5 16L2 21L-3 19L-7 16Z',skin.shadow)
      }
    })
    at(...wrist,-lower*degrees-brace*17,()=>{
      hand(side,wave>.65)
      if(long){
        fill('M-6 -10L6 -10L6 -4Q0 -2 -6 -4Z',top[0],1.6)
        line('M-5 -8H5',trim,2)
      }
    })
  }

  const torso=new Path2D(`M-11 97Q-${shoulder+3} 100 -${shoulder+2} 108Q-${shoulder} 124 -${waist} 144L-${waist+2} 162Q0 169 ${waist+2} 162L${waist} 144Q${shoulder+6} 119 ${shoulder+2} 108Q${shoulder+2} 100 11 97Z`)
  function chest(){
    if(club==='hood')fill('M-26 108Q-32 89 -12 90H14Q28 90 23 106Z',top[0],2)
    fill(torso,gradient(-shoulder,0,shoulder,0,bare?skinFill:cloth),2)
    c.save()
    c.clip(torso)
    if(bare){
      fill('M-21 112Q-15 127 4 120Q15 126 23 115Q18 129 5 123Q-13 132 -21 112Z',skin.shade+'bb')
      fill('M-21 122L-8 132L-13 137L-8 145L-5 154L-18 143ZM18 128L11 135L15 137L10 150L19 144Z',skin.deep+'99')
      line('M-15 110L0 113M10 112L18 109',skin.light,1.8)
      line('M4 128L2 138M1 145L1 146',skin.shadow,2)
    }else{
      fill('M-24 118L-4 126L24 118L-9 145L3 144L-21 160Z','#05072c36')
      fill('M-22 146L10 130L-12 149L3 145L-19 156Z','#ffffff21')
      line('M-22 103Q-10 128 -15 135L-20 142L-8 161',trim,long?5:2.6)
      if(sleeves)line('M-20 157Q-2 161 22 157',top[0],1.8)
      else line('M19 107Q25 123 15 140L10 160',trim,1.7)
    }
    c.restore()
    fill('M-10 86Q-8 100 -14 101Q2 119 14 102L10 87',gradient(1,94,0,111,[skin.shade,skin.mid,skin.tone]),bare?0:1.6)
    if(long){
      line('M4 111V164','#171c36',2.4)
      fill('M-19 101L-15 93L4 111L14 95L19 101L5 118Z',top[1],1.7)
      line('M-14 97L4 112L14 99',trim,2)
      if(collarGoggles(model)&&model.goggles&&!model.position)at(2,118,0,()=>{
        c.scale(.18,.18)
        drawNeckGoggles(c,model.goggles,0,0)
      })
    }else if(!bare)line('M-13 102Q2 120 14 102',trim,2)
    if(club)clubCrest(c,12,121,12,club==='tee',model.swimClub)
    else if(!bare)at(8,117,0,()=>{c.scale(.49,.49);flag(art)})
    if(bare){
      line('M-19 159Q0 164 19 159',outline,8)
      line('M-19 159Q0 164 19 159',bottom[1],5)
      line('M0 163L4 160',trim,2)
    }
  }

  return ({phase,stride,direction,seconds,wave=0})=>{
    const {swing,lift,near,far}=walkPose(phase,stride)
    const breath=Math.sin(seconds*(tired?1.7:2.7))*(1-stride)
    c.clearRect(0,0,canvas.width,canvas.height)
    c.save()
    c.translate(canvas.width/2,canvas.height-4)
    c.scale(direction*canvas.height/260,canvas.height/260)
    c.translate(0,-255)
    // Keep the entire back arm behind the hips, even midway through a step.
    function upperBody(){
      c.translate(0,163-lift)
      c.rotate((tired?.09:.055)*stride)
      c.scale(1,.93+.07*dimensions.height+.013*breath)
      c.translate(0,-163)
    }
    c.save()
    upperBody()
    arm(1,swing,stride,wave,seconds)
    c.restore()
    leg(far,1)
    leg(near,-1)
    c.save()
    c.translate(0,-lift)
    fill('M-22 158Q0 151 22 158L21 169Q0 177 -21 169Z',gradient(-22,0,22,0,fabric))
    if(!suit)line('M-20 160Q0 166 20 160',bottom[0],3)
    c.restore()
    upperBody()
    chest()
    arm(-1,swing,stride,0,seconds)
    c.translate(2+stride*3,70+(tired?4:0))
    c.rotate(.027*breath+.031*swing+(tired?.12:0))
    c.scale(model.avatar===1?-.86:.86,.86)
    if(face)face(art,{blink:Math.max(0,1-Math.abs(seconds%4-2)*11),nudge:0})
    else c.drawImage(fallback,-55,-55,110,100)
    c.restore()
  }
}
