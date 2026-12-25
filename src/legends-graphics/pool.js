import { clamp, flightMs, glideMeters } from '../../shared/legends-academy.js'
import { drawSideSwimmer } from './side-swimmer.js'
import { athleteLook } from './identity.js'
import { sceneScale } from './resolution.js'

const W=800,H=420,surface=222,wall=163,block=surface-76,unit=100
const aqua='#69ffff', sun='#ffda52', white='#f6ffff', ink='#021834'
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const mix=(a,b,t)=>a+(b-a)*t

// Coordinates refer to the tip of the hands at entry, and the hip in the rig.
function diving(f,flight,angle){
  const turn=smooth(f/.5)
  const tilt=mix(10,-16,turn)+(angle+16)*f**2
  const dx=flight*unit-129*Math.cos(angle*Math.PI/180)
  const dy=surface-129*Math.sin(angle*Math.PI/180)
  const lift=4*f*(1-f)
  return {x:wall+mix(-27,dx,f),y:mix(block-78,dy,f)-44*lift,angle:tilt,extension:turn}
}

export function underwaterPose(flight,angle,distance,stroke=0,beat=0){
  const rise=smooth((distance-1.6)/4.3)
  const tilt=angle*(1-smooth(distance/2.5))-10*Math.sin(Math.PI*rise)
  const y=surface+mix(-129*Math.sin(angle*Math.PI/180),38+angle*1.35,smooth(distance/2.7))
  return {x:wall+(flight+distance)*unit-129*Math.cos(tilt*Math.PI/180),
    y:mix(angle?mix(y,surface+34,rise):surface+61,surface+11,stroke),angle:tilt,stroke,beat}
}

function replayPose(run,t) {
  const ms=t-run.entry*1000
  if(ms<0)return diving(clamp(1+ms/flightMs),run.flight,run.angle)
  const glide=glideMeters(run,Math.min(ms,run.hold))
  const swim=run.flight?clamp((ms-run.hold)/(run.swim*1000)):0
  const distance=glide+(15-run.flight-run.glide)*swim
  return underwaterPose(run.flight,run.angle,distance,smooth(swim*6),swim*Math.PI*7)
}

export function poolArtist(canvas,model,head={},technique){
  const look=athleteLook(model)
  const pushLength=240*look.dimensions.height
  const scale=sceneScale(canvas.clientWidth,W,window.devicePixelRatio)
  canvas.width=W*scale;canvas.height=H*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  const sea=document.createElement('canvas')
  sea.width=W*scale;sea.height=(H-surface)*scale
  const s=sea.getContext('2d')
  s.scale(scale,scale)
  const depth=s.createLinearGradient(0,0,0,H-surface)
  ;['#31f3ff','#0c9bd4','#02599b','#022e65','#021936'].forEach((col,i)=>depth.addColorStop(i/4,col))
  s.fillStyle=depth;s.fillRect(0,0,W,H)
  // Painted once per pool. Broken light shafts and a tiled wall behind the lane.
  for(let i=0;i<30;i++){
    const x=(i*163)%1080,w=6+(i*29)%50
    const light=s.createLinearGradient(x,0,x+w*1.6,w)
    light.addColorStop(0,'#a8feff00')
    light.addColorStop(.38,'#9bffff28')
    light.addColorStop(1,'#a8ffff00')
    s.fillStyle=light
    s.beginPath();s.moveTo(x,0);s.lineTo(x+w*2,0)
    s.lineTo(x-110+w*3,H);s.lineTo(x-290,H);s.fill()
  }
  for(let y=27;y<195;y+=29){
    s.fillStyle='#0727492b';s.fillRect(0,y,W,1)
    for(let x=0;x<W;x+=29)s.fillRect(x,y,1,29)
  }
  for(let i=0;i<120;i++){
    const x=i*113%W,y=(i*49%42)+16
    s.beginPath();s.moveTo(x,y)
    s.quadraticCurveTo(x+12,y+6,x+24,y-6)
    s.strokeStyle='#cfffff37';s.lineWidth=i%3+1;s.stroke()
  }
  const shade=s.createLinearGradient(0,0,0,H-surface)
  shade.addColorStop(0,'#003b6700');shade.addColorStop(1,'#031932ba')
  s.fillStyle=shade;s.fillRect(0,0,W,H)
  for(let i=0;i<380;i++){
    s.fillStyle=i%3?'#ebffff70':'#047aa46b'
    s.fillRect(i*73%W,i*i*23%19,5+i%35,1+i%3)
  }
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  function line(color,width,...points){
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function text(str,x,y,size,color){
    c.font='900 '+size+'px system-ui, sans-serif';c.textAlign='center'
    c.fillStyle=color;c.fillText(str,x,y)
  }
  function platform(){
    rect(ink,0,197,wall,H)
    rect('#115a98',0,199,wall-5,H)
    for(let i=0;i<8;i++){
      rect('#72dfff55',0,201+i*32,wall-6,1)
      rect('#72dfff55',i*32,201,1,210)
    }
    rect('#c4faff',0,197,wall,10)
    rect('#54caff',wall-8,207,5,131)
    rect(ink,58,block+1,79,51)
    rect('#79b5e5',61,block+6,73,43)
    rect('#ecfdff',79,block+6,54,43)
    text('4',106,block+45,32,ink)
    rect(ink,36,block-4,wall-32,19)
    rect(white,39,block-1,wall-38,13)
    rect('#2379b5',39,block,wall-40,5)
    line(ink,10,57,block,54,block-13,74,block-1)
    line('#87e6ff',6,57,block,54,block-13,74,block-1)
  }
  function trajectory(){
    c.setLineDash([6,9]);c.beginPath();c.moveTo(wall+46,block-52)
    c.bezierCurveTo(340,22,386,surface+63,553,surface+68)
    c.quadraticCurveTo(638,surface+73,774,surface+22)
    c.strokeStyle='#e3ffffab';c.lineWidth=2.5;c.stroke();c.setLineDash([])
    c.beginPath();c.ellipse(424,surface,45,9,0,0,Math.PI*2)
    c.fillStyle='#44ff936e';c.fill();c.strokeStyle='#67ffb5';c.stroke()
  }
  return function draw({air=0,angle=28,flight=2.61,distance=0,stroke=0,beat=0,ghost,time=0,
    preview=false,push=false,finish=false,reduced=false,drive=0}={}){
    const divingNow=air<1&&!push
    const pose=divingNow?diving(air,flight,angle):underwaterPose(flight,angle,distance,stroke,beat)
    pose.drive=drive
    // Measure the push from the hands with the feet against the wall.
    const offset=push?pushLength:0
    pose.x+=offset
    if(technique){
      // Keep entry and distance targets fixed for the timing drill.
      if(divingNow)pose.angle-=technique.dive*Math.sin(air*Math.PI)*air
      else pose.angle-=(push?technique.push:technique.line)*smooth(distance/.75)*(1-smooth(distance/3.5))
    }
    const pan=Math.max(0,pose.x-435)
    c.clearRect(0,0,W,H)
    const closeup=preview&&!push
    c.save()
    if(closeup){
      c.translate(-30,-15)
      c.scale(1.34,1.34)
    }
    c.drawImage(sea,0,surface,W,H-surface)
    c.translate(-pan,0)
    for(let i=0;i<110;i++){
      const x=wall+i*20, stripe=i<25||i>73?'#ff5257':i%6<3?'#fffcf6':'#3459cc'
      rect(ink,x,210,20,10);rect(stripe,x,209,18,8);rect('#fff9',x+2,209,14,2)
    }
    if(pan<wall)platform()
    const base=closeup?293:376
    for(let i=0;i<=105;i++){
      const x=wall+offset+i*20
      rect(i%5?'#70def977':white,x,base,2,i%5?7:13)
      if(i%5===0)text(i/5+' m',x,base+(closeup?22:34),closeup?17:21,i===75?sun:'#d3feff')
    }
    if(finish){
      rect(sun,wall+1500,170,4,201)
      rect(sun,wall+1453,135,97,35)
      text('15 M',wall+1501,161,22,ink)
    }
    if(preview&&!push)trajectory()
    if(ghost&&!preview&&!reduced){
      c.save();c.globalAlpha=.35;c.translate(offset,27)
      drawSideSwimmer(c,model,replayPose(ghost,time),head.current,look,technique);c.restore()
    }
    if(!divingNow&&!reduced){
      for(let i=0;i<62;i++){
        const d=(i*41+time*.15)%240
        const x=pose.x-80-d
        if(x<wall)continue
        const y=pose.y-Math.sin(i*9)*(8+d*.13)-d*.12
        if(y<surface)continue
        c.fillStyle=i%2?'#b9ffffaf':'#eaffff73'
        c.beginPath();c.arc(x,y,1+i%4,0,Math.PI*2);c.fill()
      }
    }
    c.save()
    if(preview){c.shadowColor=divingNow?'#e7ffff80':'#52fcff80';c.shadowBlur=5}
    drawSideSwimmer(c,model,pose,head.current,look,technique)
    c.restore()
    if(!divingNow&&!push&&distance<2.8&&!reduced){
      const size=Math.sin(distance/2.8*Math.PI)
      for(let i=0;i<27;i++){
        const x=wall+flight*unit+Math.cos(i*13)*size*(20+i)
        line('#f5ffffb0',3,x,surface+5,x+size*(i-13),surface-(i*17%43)*size)
      }
    }
    rect('#c8ffffae',wall,surface-1,2200,3)
    const mark=wall+offset+(flight*air+distance)*unit
    if(!preview&&mark>wall){
      line(sun,4,wall+offset,370,mark,370)
      rect(sun,mark-3,361,6,14)
    }
    c.restore()
  }
}
