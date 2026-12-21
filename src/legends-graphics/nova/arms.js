import { sleeve } from './kit.js'

const rad=Math.PI/180
function along([x,y],angle,length,width=0){
  return [x+Math.cos(angle)*length-Math.sin(angle)*width,
    y+Math.sin(angle)*length+Math.cos(angle)*width]
}
const angle=([x,y],[a,b])=>Math.atan2(b-y,a-x)

// Draw both sides of a single outline, blending the normal at the bend.
function outline(root,elbow,wrist,size){
  const upper=angle(root,elbow),lower=angle(elbow,wrist)
  const bisect=Math.atan2(Math.sin(upper)+Math.sin(lower),Math.cos(upper)+Math.cos(lower))
  const a=(x,y)=>along(root,upper,x,y),b=(x,y)=>along(elbow,lower,x,y)
  const e=y=>along(elbow,bisect,0,y),w=(x,y)=>along(wrist,lower,x,y)
  const radius=20+3*size
  return 'M'+a(-1,-radius)+'C'+a(19,-25-6*size)+' '+a(43,-14-3*size)+' '+a(58,-13)+
    'Q'+e(-16.5)+' '+b(8,-12.5)+'Q'+b(24,-17-3*size)+' '+w(0,-8)+'L'+w(0,8)+'Q'+b(24,17+3*size)+' '+b(9,12)+'Q'+e(16.5)+' '+a(58,12)+
    'C'+a(44,14+4*size)+' '+a(23,20+5*size)+' '+a(-1,radius)+'C'+a(-25,18)+' '+a(-26,-15)+' '+a(-1,-radius)+'Z'
}
function handOnHip({fill,line,skin}){
  fill('M-7 -5Q-4 -9 3 -12L16 -17Q21 -19 25 -15L35 -10Q38 -5 34 -4L26 -7L34 -1Q37 4 33 4L29 3Q32 8 27 9L24 8Q25 12 21 12L9 8L0 8L-5 5',
    skin.tone,2)
  fill('M-4 5L13 -1L28 9L21 11L7 7Z',skin.shadow)
  line('M9 -10L17 -13L22 -13L31 -9M11 -6L20 -6Q24 -5 29 -1M12 0L19 1L25 5',skin.rim,1.45)
  line('M13 -9Q18 -13 26 -7M13 -4Q20 -5 29 3M13 1Q18 2 24 8',skin.ink,1.75)
}
function waveHand({fill,line,skin}){
  fill('M-7 3L-10 -12L-17 -23Q-18 -29 -13 -26L-8 -19L-13 -33Q-13 -39 -9 -36L-4 -23L-6 -38Q-4 -43 -1 -39L1 -24L3 -36Q6 -40 8 -35L7 -17L13 -23Q20 -25 16 -18L11 -11L6 -6L7 1',
    skin.tone,1.9)
  fill('M-8 -17Q-5 -12 7 -14L4 -9L-4 -7Z',skin.shadow)
  line('M-7 -5L-5 -3M-5 -19L4 -19M8 -14L4 -12L2 -7',skin.rim,1.75)
}
function adjustHand({fill,line,skin}){
  fill('M-8 0L-10 -13L-8 -20Q-11 -28 -6 -30L0 -33Q4 -34 4 -30L-2 -26L7 -29Q11 -29 10 -25L3 -22L8 -21Q11 -20 9 -17L4 -15L8 -12L14 -15Q18 -15 17 -11L7 -4L6 2',
    skin.tone,1.8)
  line('M-6 -23L-2 -26M-4 -19L3 -22M-4 -14L4 -15M8 -12L5 -11',skin.shade,1.5)
  line('M-7 -8L-7 -13M-7 -27L-3 -30',skin.rim,1.8)
}
function fingers({fill,line,skin}){
  fill('M-8 1Q-9 -12 -6 -22L-4 -39Q-2 -43 1 -40L4 -34L7 -17L10 -9L7 -3L7 2',skin.tone,1.8)
  line('M-3 -11L-2 -30M2 -11L1 -33M7 -9L5 -16',skin.shade,1.1)
  line('M-7 -8L-5 -23',skin.rim,1.8)
}
function relaxedHand({fill,line,skin}){
  fill('M-7 1L-10 -10L-8 -21Q-6 -23 -5 -20L-5 -14L-4 -29Q-3 -33 0 -31L1 -34Q4 -36 5 -33L6 -28Q9 -31 10 -27L11 -16L8 -1',
    skin.mid,1.8)
  line('M-5 -14L-2 -10M0 -31L0 -16M6 -28L5 -17',skin.ink,1.3)
  line('M9 -19L8 -12M-7 -10L-6 -6',skin.rim,1.6)
}
function fist({fill,line,skin}){
  fill('M-7 1L-14 -12L-12 -22L-8 -27Q-5 -29 -2 -27Q3 -29 6 -26Q12 -27 13 -21L13 -12L8 -4L8 1',skin.tone,2)
  fill('M-11 -16L3 -16L11 -13L6 -7L-6 -6Z',skin.shadow)
  line('M-12 -20L-6 -20L-2 -16L6 -16M-3 -26L-4 -22M4 -25L3 -19M10 -23L9 -16',skin.ink,1.6)
  line('M-8 -24L-6 -25M-1 -24L1 -24M6 -23L8 -23',skin.rim,2)
}

export function paintArm(art,arm,pose,forearmOnly=false){
  const {ctx,fill,line,gradient,at,skin,model}=art
  const {shoulder,elbow,wrist,side,raised,turn}=arm
  const near=side<0
  const light=near?skin.rim:skin.tone
  const upper=angle(shoulder,elbow),lower=angle(elbow,wrist)
  const a=(x,y)=>along(shoulder,upper,x,y),b=(x,y)=>along(elbow,lower,x,y)
  const w=(x,y)=>along(wrist,lower,x,y)
  // While reaching for the goggles the forearm crosses the upper arm in
  // projection. Give it its own contour so the elbow never turns inside out.
  const size=pose.build.arms+(model.build===1?.38:model.build===3?.24:.12)+(model.suit===3?.24:0)
  const radius=20+3*size
  const folded=model.suit!==3 && (near&&pose.reach>0 || (arm.onHip||arm.crossed) && raised<.12)
  if(!forearmOnly){
    const path=folded?
      'M'+a(-1,-radius)+'C'+a(19,-25-7*size)+' '+a(40,-13-3*size)+' '+along(elbow,upper,0,-12)+
      'a12 12 0 0 1 '+along([0,0],upper,0,24)+'C'+a(45,14+3*size)+' '+a(23,20+5*size)+' '+a(-1,radius)+
      'C'+a(-25,18)+' '+a(-26,-15)+' '+a(-1,-radius)+'Z':
      outline(shoulder,elbow,wrist,size)
    const tone=gradient(...a(12,-18),...a(12,18),near?
      [skin.deep,skin.mid,skin.tone,skin.light]:[skin.deep,skin.shadow,skin.tone,skin.deep])
    fill(path,tone,2.35)
    // Let the near deltoid flow into the collarbone in the resting pose.
    if(near&&model.suit<2&&raised<.34){
      at(...shoulder,0,()=>{
        ctx.globalAlpha=1-raised/.34
        const local=(x,y)=>along([0,0],upper,x,y)
        fill('M-8 -14Q-5 -20 11 -18Q18 -8 10 5L-3 7Z',
          gradient(...local(12,-18),...local(12,18),[skin.deep,skin.mid,skin.tone,skin.light]))
        line('M-15 -9Q-9 -20 9 -18','#130f21',2.2)
        line('M-11 -9Q-5 -16 5 -15',skin.rim,1.8)
      })
    }
    ctx.save();ctx.clip(new Path2D(path))
    fill('M'+a(5,-16)+'Q'+a(29,-5)+' '+a(43,-11)+'L'+a(55,-16)+'Z',skin.ink+'8c')
    fill('M'+b(-4,0)+'Q'+b(21,-16)+' '+w(4,-6)+'L'+w(2,8)+'Q'+b(12,14)+' '+b(-4,0),
      gradient(...b(20,-11),...b(20,11),near?[skin.shadow,skin.mid,skin.light]:[skin.shade,skin.shadow,skin.mid]))
    line('M'+a(-10,11)+'Q'+a(-2,20)+' '+a(20,14),light,2.1)
    line('M'+a(23,13)+'L'+a(35,12)+'M'+b(6,10)+'Q'+b(11,13)+' '+b(29,10),light,1.9)
    if(size>0){
      ctx.save()
      ctx.globalAlpha=size
      fill('M'+a(12,-10)+'Q'+a(21,-4)+' '+a(38,-12)+'Q'+a(28,-2)+' '+a(12,-10),skin.shade+'90')
      line('M'+a(25,14)+'Q'+a(37,13)+' '+a(46,8),skin.rim,1.65)
      ctx.restore()
    }
    line('M'+a(44,-7)+'L'+a(52,-7),skin.deep,1.2)
    ctx.restore()
    if(model.suit>=2)sleeve(art,path,a,b,w,side)
    else if(near){
      // A soft crease between the deltoid and triceps follows the humerus.
      line('M'+a(17,-12)+'Q'+a(26,-8)+' '+a(37,-11),skin.deep+'bb',1.45)
      fill('M'+a(12,13)+'Q'+a(34,8)+' '+a(47,12)+'L'+a(31,14)+'Z',skin.light+'b0')
    }
  }
  if(forearmOnly && model.suit===3){
    const cuff='M'+b(-1,-13)+'Q'+b(14,-18)+' '+w(2,-11)+'L'+w(3,10)+'Q'+b(19,21)+' '+b(0,14)+'Q'+b(-13,10)+' '+b(-11,1)+'Q'+b(-9,-12)+' '+b(-1,-13)+'Z'
    sleeve(art,cuff,a,b,w,side)
  }
  if(folded){
    fill('M'+b(-3,-11)+'Q'+b(20,-18-3*size)+' '+w(1,-8)+'L'+w(1,8)+'Q'+b(22,17+3*size)+' '+b(0,11)+
      'Q'+b(-20,4)+' '+b(-3,-11),gradient(...b(20,-11),...b(20,11),[skin.shadow,skin.tone,skin.light]))
    line('M'+b(-3,-11)+'Q'+b(20,-18-3*size)+' '+w(1,-8)+'M'+w(1,8)+'Q'+b(22,17+3*size)+' '+b(5,11),'#130f21',2.2)
    line('M'+b(3,9)+'Q'+b(13,11)+' '+b(29,9),light,2.1)
  }
  if(near&&raised>0&&model.suit<2){
    // Soften the join where the raised shoulder flows into the upper body.
    ctx.save()
    ctx.globalAlpha=Math.min(1,raised*2)
    at(...shoulder,0,()=>{
      fill('M-8 9Q-9 12 -5 19L-2 23Q5 21 9 14L10 6Z',
        gradient(0,8,2,23,[skin.shadow+'00',skin.deep,skin.deep]))
    })
    ctx.restore()
  }
  if(arm.pocket && raised<.09){
    at(...wrist,0,()=>{
      line('M'+(-side*4)+' -9L'+(side*6)+' 11','#313952',3)
      line('M'+(-side*2)+' -10L'+(side*8)+' 10','#f8fbff',1.7)
    })
    return
  }
  if(arm.onHip&&raised<.34){
    at(...wrist,near?turn-90:turn+133,()=>{
      ctx.scale(.94,.97)
      if(!near)ctx.scale(-1,1)
      handOnHip(art)
    })
    return
  }
  at(...wrist,turn,()=>{
    if(!near)ctx.scale(-1,1)
    if((arm.crossed||!near)&&raised<.34)relaxedHand(art)
    else if(pose.win>.34&&!near)fist(art)
    else if(pose.wave>.34&&near)waveHand(art)
    else if(pose.reach>.34&&near)adjustHand(art)
    else fingers(art)
  })
}
