import { clubBackdrop } from './gym-room.js'
import { tiers } from '../../shared/legends-shop.js'
import { athleteLook } from './identity.js'
import { gameFabric } from './materials.js'
import { novaArtist } from './nova/render.js'
import { turnArtist } from './turn.js'
import { drawLimb } from './limb.js'
import { scaleAt } from './proportions.js'
import { sceneScale } from './resolution.js'

// Render scenery and the player's portrait once per station. The moving parts
// use joint coordinates so the feet, hands, bar and rope stay in contact.
export function trainingArtist(canvas,model,mode,tier,accessory,portrait={},technique,kg=25) {
  const look=athleteLook(model)
  const {arms,hands,belly,thighs}=look.parts
  const armRadii=[9*arms,6*arms,4*arms]
  const {dimensions,body}=look
  const w=600,h=296
  const scale=sceneScale(canvas.clientWidth,w,window.devicePixelRatio)
  canvas.width=w*scale
  canvas.height=h*scale
  const back=document.createElement('canvas'),head=document.createElement('canvas')
  back.width=canvas.width;back.height=canvas.height
  if(mode!=='turn'){
    head.width=head.height=224
    novaArtist()(head,'idle',.2,{model:{...model,cap:0,goggles:0},view:'face'})
  }
  let c=back.getContext('2d')
  const ink='#041327',ice='#6fedff',white='#efffff',gold='#ffd65a',light='#90c6eb'
  const [shadow,tone,highlight]=body
  const [dark,mid,bright]=gameFabric(model)
  const [hemDark,shorts]=gameFabric(model,'shorts')
  const accent=tiers[tier].color
  const pool=mode==='turn',gym=['bench','squat','pullup','deadlift'].includes(mode)
  function setup(){ c.scale(scale,scale);c.lineJoin='round';c.lineCap='round' }
  function box(color,x,y,a,b){c.fillStyle=color;c.fillRect(x,y,a,b)}
  function oval(color,x,y,a,b){c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()}
  function line(color,width,...pts){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath()
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
    c.stroke()
  }
  function fill(color,...pts) {
    c.beginPath()
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
    c.closePath();c.fillStyle=color;c.fill()
  }
  function wash(y,end,...colors){
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function text(label,x,y,size,color){
    c.fillStyle=color;c.font='italic 1000 '+size+'px system-ui, sans-serif';c.textAlign='center'
    c.fillText(label,x,y)
  }
  function plate(x,y,r,color) {
    oval(ink,x,y,r+3,r+3);oval(color,x,y,r,r);oval('#153661',x,y,r*.76,r*.76)
    oval(ink,x,y,r*.53,r*.53);oval(light,x,y,r*.22,r*.22)
  }
  function bar(x,y,half) {
    line(ink,10,x-half,y,x+half,y)
    line(light,6,x-half,y,x+half,y)
    line(white,1.8,x-half,y-2,x+half,y-2)
    const plates=Math.ceil((kg-15)/50)
    for(const s of [-1,1]) for(let j=0;j<plates;j++){
      const radius=mode==='deadlift'&&!j?25:16+Math.min(50,kg-15-j*50)*.29,b=x+s*(half-28+j*(plates>3?10:13))
      box(ink,b-8,y-radius,16,radius*2)
      box(j?'#164979':'#225586',b-6,y-radius+2,12,radius*2-4)
      box(j?light:accent,b-6,y-radius+3,4,radius*2-6)
      box(white,b-5,y-radius+5,9,3)
    }
  }
  setup()
  if(pool) {
    box(wash(0,h,'#055694','#0dbad6','#0c68aa'),0,0,w,h)
    for(let x=0;x<w;x+=23) {
      for(let y=0;y<h;y+=23)box('#06266619',x,y,22,22)
      line('#68ffff35',2,x,70,x+33,81,x+23,102,x+40,136)
    }
    for(const y of [0,148,296]){
      line('#002f5988',11,0,y,600,y)
      for(const x of [65,535])line('#002f5988',11,x,y-32,x,y+32)
    }
    for(const y of [54,242]){
      line(ink,7,0,y,600,y)
      for(let x=0;x<600;x+=10){
        box(x<100||x>=500?'#fc674b':x%60<30?white:'#1253b4',x,y-6,9,12)
        box('#ffffff99',x,y-5,8,2);box('#01163855',x,y+3,8,3)
      }
    }
    for(const x of [0,576]){
      box('#13375d',x,0,24,h)
      for(let y=0;y<h;y+=24)box(light,x+1,y,22,22)
      box('#152641',x,74,24,148)
      for(let j=0;j<8;j++)line(accent,4,x+5,84+j*18,x+18,77+j*18)
    }
  } else if(gym){
    clubBackdrop(c,w,h)
    box('#0e264232',0,0,w,h)
    if(mode!=='deadlift')for(const x of [203,386]){
      box(ink,x,mode==='pullup'?62:41,10,210)
      box(light,x+1,mode==='pullup'?62:41,7,210)
      box(mode==='pullup'?'#fcf9eb':'#163b80',x-1,125,12,131)
      box(ink,x-11,251,33,6)
    }
    if(mode==='pullup'){line(ink,10,206,64,395,64);line('#526374',3,206,62,395,62)}
  } else {
    const neon='#33edd6'
    box(wash(0,242,'#04132b','#125776','#112646'),0,0,w,h)
    for(let x=0;x<600;x+=50)box('#070f273f',x,0,2,238)
    for(let y=30;y<234;y+=36)box('#070f273f',0,y,600,2)
    for(const x of [5,426]){
      box(ink,x,16,169,159)
      box(wash(22,166,'#155ba8','#6dd6ff','#ffd09b'),x+5,21,159,148)
      for(let i=0;i<26;i++){
        const b=17+(i*53)%41
        box('#1b507e',x+6+i*6,168-b,7,b)
        box('#1a385c',x+5+i*6,168-b*.56,7,b*.56)
      }
      fill('#ffffff28',x+8,87,x+78,22,x+120,22,x+7,138)
      for(const k of [1,2,3])box('#11315c',x+41*k,20,5,152)
      box(ink,x,85,169,6)
    }
    box(ink,0,0,w,14)
    for(const x of [18,225,434]){
      box('#68d4fa',x,1,145,5); box(white,x,1,145,2)
      fill('#75eafa10',x,6,x+145,6,x+190,224,x-65,224)
    }
    box(ink,0,218,w,12);box(neon,0,220,w,3)
    box(wash(230,296,'#143c60','#051938'),0,230,w,66)
    for(let x=-100;x<720;x+=60)line('#42709a',1,300+(x-300)*.6,230,x,296)
    for(const y of [242,261,288])box('#518fad77',0,y,w,1)
    for(const x of [185,407]){
      box(ink,x,0,10,228);box(neon,x+4,30,3,155)
    }
    for(const x of [12,460]){
      if(gym) {
        for(const y of [172,203]){
          box(ink,x,y,128,8)
          for(let j=0;j<5;j++)plate(x+14+j*25,y-12,9,'#4883bf')
        }
        for(const b of [x+5,x+119])box(ink,b,176,6,61)
        plate(x+49,218,23,'#162135');plate(x+80,221,19,'#195a8a')
      } else {
        for(let j=0;j<3;j++){
          box(ink,x+12,210-j*14,94,12)
          box(j===2?neon:'#3366a3',x+13,211-j*14,92,3)
        }
        oval(ink,x+72,210,29,30)
        oval(wash(183,238,'#3fa6e7','#18356c'),x+72,210,27,28)
        oval('#affbff66',x+65,195,9,5)
      }
    }
    fill('#01112bca',189,246,411,246,468,279,132,279)
    line(neon,2,134,279,466,279)
    text('SL',300,292,12,neon)
  }
  c=canvas.getContext('2d')
  setup()
  function hand(x,y) {
    oval(ink,x,y,8*hands,9*hands)
    oval(tone,x,y,6*hands,7*hands)
    oval(highlight,x-1,y-2,4*hands,2*hands)
  }
  const swimmer=pool && turnArtist(c,model,look,technique)
  function poolFrame(i,f,best) {
    c.save()
    if(i%2){c.translate(w,0);c.scale(-1,1)}
    box('#63ffc855',448,64,128,169)
    line('#92ffcb',3,448,65,448,232)
    const reach=59.5*dimensions.height
    const x=24+reach+(552-2*reach)*Math.min(1,f/.95)
    c.translate(x,148)
    c.scale(dimensions.height,dimensions.width)
    // Tuck, roll into the next length, and push off at the wall.
    const flip=Math.max(0,(f-.88)/.12)
    if(flip>0){
      for(let j=0;j<12;j++){
        const a=j*2.4+flip,r=29+32*flip
        oval('#f5ffffaa',r*Math.cos(a),r*Math.sin(a),j%4+1,j%4+1)
      }
    }
    for(let j=0;j<24;j++)oval('#bcffff99',-45-(f*350+j*34)%120,(j%2?1:-1)*(6+(j*13%25)),j%3+1,j%3+1)
    swimmer(f)
    if(best)line(gold,3,-50,-15,-80,-19,-117,-10)
    c.restore()
  }

  return function draw({i=0,f=0,effort=0,hit=false,age=1,active=false}={}){
    c.drawImage(back,0,0,w,h)
    if(pool){poolFrame(i,f,hit);return}
    const hop=mode==='jump'||mode==='rope',barbell=mode==='squat',pull=mode==='pullup',balance=mode==='core'
    const lift=hop&&age<1 ? 38*4*age*(1-age):0
    const tuck=mode==='jump'?lift*.53:0
    const dead=mode==='deadlift',hinge=dead?1-effort*effort*(3-2*effort):0
    const squat=barbell?effort*54:hinge*61
    const shift=pull?12-effort*51:0
    const lean=balance&&active?(i%2?-1:1)*Math.sin((f-.5)*Math.PI)*.17:0
    const base=balance?245:260
    const top=104+shift+squat-lift,hip=top+64-hinge*29
    const angle=(f-.84)*Math.PI*2
    oval('#000c24bb',300,263,78-lift*.45,9)
    if(mode==='jump'&&active){
      const x=600-f*365
      box(ink,x-16,227,32,34);box(accent,x-15,228,30,8)
      for(let j=0;j<3;j++)line(gold,4,x-12+j*10,249,x-8+j*10,240)
    }
    // Keep the bar, bench, board and floor in contact throughout each rep.
    c.save()
    scaleAt(c,300,pull?64:base,{width:mode==='bench'?dimensions.height:dimensions.width,height:dimensions.height})
    if(mode==='bench'){
      // Side view, bench and rack behind the swimmer.
      box(ink,168,198,201,18);box(wash(199,214,'#607282','#17203b'),170,199,197,15)
      for(const x of [181,346]){
        box('#183875',x,216,12,43);box('#4677b7',x,216,3,43)
        box(ink,x-13,257,39,5)
      }
      const y=77+effort*72,x=249+effort*24
      const leg=(knee,foot,far)=>{
        drawLimb(c,[325,183],[knee,172],[foot,248],[15*thighs,9,5],body)
        fill(ink,310,167,knee-9,159,knee-7,184,333,199,309,197)
        fill(wash(161,197,shorts,hemDark),312,169,knee-11,161,knee-9,182,332,197,311,195)
        line(bright,2,317,178,knee-12,170)
        fill(ink,foot-8,242,foot+5,242,foot+12,249,foot+24,252,foot+26,261,foot-9,261)
        fill(white,foot-6,244,foot+4,244,foot+11,251,foot+22,254,foot+23,258,foot-7,258)
        line(accent,3,foot-4,252,foot+3,254,foot+9,251)
        if(far)fill('#06183155',knee-8,165,knee+8,173,foot+7,245,foot-6,248)
      }
      leg(380,376,true)
      drawLimb(c,[249,174],[265+effort*28,128+effort*52],[x,y],armRadii,body)
      line(tone,17,212,180,243,178)
      const chest=175-22*belly
      c.beginPath()
      c.moveTo(227,175);c.quadraticCurveTo(240,chest-7,268,chest)
      c.bezierCurveTo(291,chest+1,289,168,324,168)
      c.lineTo(326,197);c.quadraticCurveTo(292,185,266,197)
      c.quadraticCurveTo(222,203,227,175)
      c.fillStyle=wash(chest,198,bright,mid,dark);c.fill()
      c.strokeStyle=ink;c.lineWidth=2;c.stroke()
      fill(accent,240,178,277,172,307,184,270,180,242,193)
      leg(392,413,false)
      c.save();c.translate(206,173);c.rotate(-1.38);c.drawImage(portrait.current||head,-32,-33,64,58);c.restore()
      drawLimb(c,[246,175],[265+effort*25,130+effort*59],[x,y],armRadii,body)
      line(ink,24,246,175,253+effort*6,162+effort*18)
      line(mid,20,246,175,253+effort*6,162+effort*18)
      hand(x,y);plate(x,y,kg===10?8:17+Math.min(20,(kg-10)/2),kg>=50?'#187ccc':kg>=30?'#1aab78':'#dddce1')
      c.restore()
      return
    }
    if(balance){
      fill('#66baf1',300,244,282,267,318,267)
      c.save();c.translate(300,245);c.rotate(lean);line(ink,14,-85,0,85,0);line(accent,6,-85,-2,85,-2);c.restore()
    }
    function rope(){
      c.beginPath();c.moveTo(238,158-lift)
      c.bezierCurveTo(150,158-lift+Math.cos(angle)*155,450,158-lift+Math.cos(angle)*155,362,158-lift)
      c.strokeStyle=accent;c.lineWidth=4;c.stroke()
    }
    if(mode==='rope'&& Math.sin(angle)>0)rope()
    for(const s of [-1,1]){
      const footY=pull?base-23+shift:base-8-lift-tuck+(balance?s*lean*30:0)
      const knee=hip+(footY-hip)*.48
      const kx=300+s*(barbell?31+effort*22:dead?22+hinge*10:hop?13+tuck*.5:19)
      const fx=300+s*(barbell?42:hop?13:28)
      const startX=300+s*11
      drawLimb(c,[startX,hip],[kx,knee],[fx,footY],[13*thighs,8,5],body)
      c.save();c.translate(startX,hip);c.rotate(-Math.atan2(kx-startX,knee-hip))
      c.scale(thighs,1)
      const hem=Math.hypot(knee-hip,kx-startX)*.82
      fill(ink,-14,-9,14,-9,10,hem+1,-10,hem+1)
      fill(hemDark,-12,-6,12,-6,9,hem,-9,hem)
      line(shorts,3,10*s,-4,7*s,hem-2)
      line(bright,1,7*s,-4,4*s,hem-2);c.restore()
      const shoe=accessory?.icon==='shoes'||accessory?.icon==='sneakers'
      c.save();c.translate(fx,footY);c.scale(s,1)
      fill(ink,-8,-5,4,-6,10,0,17,1,18,8,-8,8)
      fill(shoe?accessory.color:white,-6,-4,4,-4,8,1,15,2,16,6,-6,6)
      line(shoe?ink:accent,2,-4,-1,3,2,8,1)
      line(white,1.5,-5,6,15,6);c.restore()
    }
    if(dead)bar(300,top+70,119)
    if(barbell)bar(300,top+1,108)
    const cx=300-lean*65
    for(const s of [-1,1]){
      const ex=cx+s*(dead?35:balance?59:pull?45+effort*17:45),ey=pull?top-19+effort*53:barbell?top+33:balance?top+10:top+38
      const ax=cx+s*(dead?39:balance?94:pull?64:62),ay=dead?top+70:pull?64:barbell?top+2:balance?top+lean*90*s:top+54
      drawLimb(c,[cx+23*s,top+8],[ex,ey],[ax,ay],armRadii,body)
      if(mode==='rope')line(ink,7,ax-8*s,ay-2,ax+10*s,ay+3)
      hand(ax,ay)
    }
    // A fitted jersey follows the lean from waist to shoulders.
    const jersey=new Path2D()
    jersey.moveTo(cx-13,top-4)
    jersey.quadraticCurveTo(cx,top+13,cx+13,top-4)
    jersey.quadraticCurveTo(cx+33,top-2,cx+35,top+14)
    jersey.lineTo(cx+25,top+20)
    jersey.quadraticCurveTo(317+44*(belly-1),hip-16,323,hip+2)
    jersey.quadraticCurveTo(300,hip+6,277,hip+2)
    jersey.quadraticCurveTo(283-44*(belly-1),hip-16,cx-25,top+20)
    jersey.lineTo(cx-35,top+14)
    jersey.quadraticCurveTo(cx-33,top-2,cx-13,top-4)
    c.fillStyle=wash(top,hip,mid,dark,ink);c.fill(jersey)
    c.strokeStyle=ink;c.lineWidth=2;c.stroke(jersey)
    for(const s of [-1,1]){
      line(bright,2,cx+14*s,top,cx+23*s,top+3,cx+30*s,top+12)
      line(mid,2,cx+22*s,top+20,300+16*s,hip-17,300+19*s,hip-2)
    }
    line(accent,1.6,cx-19,top+25,300,hip-25,cx+19,top+25)
    text('SL',cx,top+23,14,white)
    if(pull&&kg>0){line(ink,9,276,hip-4,324,hip-4);line(light,3,280,hip,300,hip+34,320,hip);plate(300,hip+37,16,accent)}
    line(shadow,12,cx,top-10,cx,top)
    line(tone,8,cx+1,top-8,cx+1,top+1)
    c.save();c.translate(cx,top-4);c.rotate(lean*.65)
    const headSize=barbell?54:pull?50:58
    c.drawImage(portrait.current||head,-headSize/2,-headSize*.88,headSize,headSize*.91)
    c.restore()
    if(mode==='rope'&&Math.sin(angle)<=0)rope()
    c.restore()
  }
}
