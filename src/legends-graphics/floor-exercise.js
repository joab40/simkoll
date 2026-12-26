import { drawLimb } from './limb.js'
import { scaleAt } from './proportions.js'

// Two fixed-length arm segments. The palm stays planted through the dip.
function elbow([x,y],[a,b]){
  const dx=a-x,dy=b-y
  const side=Math.sqrt(Math.max(0,35**2/(dx*dx+dy*dy)-.25))
  return [(a+x)/2+dy*side,(b+y)/2-dx*side]
}

export function floorExercise(c,mode,look,head,kit,f,i,active,target){
  const {body,parts,dimensions}=look
  const {dark,mid,bright,shorts,hemDark,accent}=kit
  const ink='#07132b',white='#edffff'
  const arm=[9*parts.arms,6*parts.arms,4]
  const t=active?(f<target?f/target:(1-f)/(1-target)):0
  const lift=active?.5-.5*Math.cos(t*Math.PI):.62
  const inverted=mode==='handstand',press=mode==='pushup'
  const line=(color,width,a,b)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
  }
  function shoe([x,y],angle){
    c.save();c.translate(x,y);c.rotate(angle)
    line(ink,14,[-2,0],[11,4]);line(white,10,[-2,0],[11,4])
    line(ink,4,[-7,7],[16,8]);line(accent,2,[-6,6],[15,7]);c.restore()
  }
  function leg(hip,knee,ankle,angle){
    drawLimb(c,hip,knee,ankle,[13*parts.thighs,8,5],body)
    const end=hip.map((x,j)=>.34*x+.66*knee[j])
    line(ink,26*parts.thighs,hip,end);line(hemDark,23*parts.thighs,hip,end)
    line(shorts,11,hip,end);line(bright,2,hip,end)
    shoe(ankle,angle)
  }
  function shirt(a,b,width){
    c.save();c.translate(...a);c.rotate(Math.atan2(a[0]-b[0],b[1]-a[1]))
    const length=Math.hypot(a[0]-b[0],b[1]-a[1])
    const waist=width*.81*parts.belly
    const fabric=c.createLinearGradient(-width,0,width,0)
    fabric.addColorStop(0,dark);fabric.addColorStop(.55,mid);fabric.addColorStop(1,dark)
    c.beginPath();c.moveTo(-width,4);c.quadraticCurveTo(0,-24,width,4)
    c.quadraticCurveTo(waist*.85,length*.64,waist,length)
    c.quadraticCurveTo(0,length+5,-waist,length)
    c.quadraticCurveTo(-waist*.85,length*.64,-width,4)
    c.fillStyle=fabric;c.fill();c.strokeStyle=ink;c.lineWidth=2;c.stroke()
    for(const s of [-1,1])line(bright,3,[s*(width-5),8],[s*(waist-4),length-3])
    line(accent,1.5,[-waist+2,length-6],[waist-2,length-6])
    c.fillStyle=white;c.font='italic 900 13px system-ui';c.textAlign='center';c.fillText('SL',0,24)
    line(body[0],14,[0,-2],[0,-14]);line(body[1],10,[0,-2],[0,-14])
    c.translate(0,-9)
    if(press)c.scale(-1,1)
    c.rotate(press?-.22:inverted?0:.26)
    c.drawImage(head,-28,-43,56,51);c.restore()
  }
  function palm(x,y,s){
    line(ink,11,[x,y-2],[x+s*11,y]);line(body[1],8,[x,y-2],[x+s*11,y])
    line(body[2],2,[x,y-4],[x+s*8,y-2])
  }
  c.save()
  const span=inverted?92:156
  line(ink,38,[300-span,257],[300+span,257])
  line('#123a5c',33,[300-span,256],[300+span,256])
  line(accent,2,[300-span,270],[300+span,270])
  scaleAt(c,300,260,dimensions)
  c.fillStyle='#061227aa';c.beginPath();c.ellipse(300,259,span*.88,8,0,0,Math.PI*2);c.fill()
  if(inverted){
    const sway=active?Math.cos(f*Math.PI)*(i%2?-1:1):.16
    const shoulder=[300-6*sway,190],hip=[300+11*sway,123]
    for(const s of [-1,1]){
      const wrist=[300+s*31,255]
      drawLimb(c,[shoulder[0]+s*23,190],[300+s*29-5*sway,222],wrist,arm,body)
      palm(...wrist,s)
      leg([hip[0]+10*s,123],[300+22*sway+8*s,76],[300+34*sway+7*s,28],-Math.PI/2)
    }
    shirt(shoulder,hip,26)
  }else{
    // Rotate around the toes during a pushup and the hips during a crunch.
    const y=188+42*lift
    const chest=press?[405-Math.sqrt(166**2-(246-y)**2),y]:[304-68*Math.cos(.09+lift*.87),239-68*Math.sin(.09+lift*.87)]
    const hip=press?[chest[0]+(405-chest[0])*.42,y+(246-y)*.42]:[304,239]
    for(const far of [true,false]){
      const dx=far?10:0,dy=far?-5:0
      const knee=press?[(405+hip[0])/2+dx,(246+hip[1])/2+dy]:[344+dx,195+dy]
      const ankle=press?[405+dx,246+dy]:[383+dx,248+dy]
      leg(hip,knee,ankle,press?Math.PI*.35:0)
      if(!far)shirt(chest,hip,18)
      const shoulder=[chest[0]+dx,chest[1]+dy]
      const hand=press?[241+dx,255+dy]:[shoulder[0]+64,shoulder[1]-15+lift*20]
      const joint=press?elbow(shoulder,hand):[shoulder[0]+33,shoulder[1]+3]
      drawLimb(c,shoulder,joint,hand,arm,body)
      line(ink,20,shoulder,shoulder);line(mid,17,shoulder,shoulder)
      palm(...hand,press?-1:1)
    }
  }
  c.restore()
}
