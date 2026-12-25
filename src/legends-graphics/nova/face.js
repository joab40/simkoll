// Three-quarter portraits. The visible side of the jaw, the eye line and
// the arc of the eyebrows are individual even with identical equipment.
const ink='#1b1020'
const features=[
  {jaw:'Q32 17 26 23L17 31Q12 35 5 34Q-3 33 -21 19',eye:1,span:1,brow:'M-10 -8Q-4 -14 5 -10L8 -8Q-2 -10 -10 -6Z',smirk:1.1},
  {jaw:'L31 16Q30 20 25 25L17 32Q14 35 5 34L-18 23L-22 17',eye:.86,span:1.04,brow:'M-10 -7Q-8 -11 -4 -11L7 -9L8 -6.5L-4 -8Z',smirk:3},
  {jaw:'Q32 19 24 24L16 31Q10 35 4 33Q-9 29 -21 19',eye:.99,span:.92,brow:'M-10 -7Q-4 -14 6 -9L8 -7Q-3 -10 -10 -5Z',smirk:.4},
  {jaw:'Q32 17 27 23L16 34Q12 37 5 35L-17 23L-22 17',eye:.78,span:.97,brow:'M-10 -6Q-6 -12 -3 -11L8 -9L7 -6.5L-4 -8Z',smirk:1.4},
  {jaw:'L32 14Q32 21 24 28L17 35Q13 37 4 35L-17 23L-24 16',eye:.76,span:1,brow:'M-10 -10Q-4 -14 6 -8L8 -6Q-3 -9 -10 -6Z',smirk:.6},
]

export function portraitEye(art,pose,far=false,drawBrow=true){
  const {at,ctx,fill,line,oval,hair,iris,model,gradient,skin}=art
  const {blink,smile}=pose
  const {eye:height,span,brow}=features[model.avatar]
  const lashes=model.avatar===0||model.avatar===2
  at(far?21.5:-5,far?.6:1,far?-2:1,()=>{
    ctx.scale((far?-.78:1)*span,1)
    if(drawBrow)at(0,-1.7*smile+(far?.6:0),0,()=>fill(brow,hair[0]))
    ctx.scale(1,height)
    // The top lid sweeps down over the iris. The glints disappear under
    // the same outline without distorting the pupil during a blink.
    const top='M-7.5 '+(.3+2*blink)+'C-6 '+(-8+8*blink)+' 4 '+(-8+7*blink)+' 7 '+(-.5+3*blink)
    if(blink<.98){
      ctx.save()
      ctx.clip(new Path2D(top+'Q7 6 1 6Q-7 6 -7.5 0Z'))
      fill('M-9 -6H9V7H-9Z',gradient(0,-5,0,2,['#ae97a1','#fff9ec','#fffdf4']))
      at(far?-1.15:1.25,0,0,()=>{
        if(far)ctx.scale(-1,1)
        oval(0,0,5.1,6.1,ink)
        oval(0,.1,4.24,5.3,gradient(0,-3,0,5,[ink,iris]))
        oval(.15,-.9,2.4,4.5,'#150f1e')
        fill('M-3.5 2Q-2 4 .3 4L-1 5Q-3 4.5 -3.5 2','#ffda7d9e')
        oval(-1.85,-2.75,1.4,1.35,'#fff')
        oval(2.45,2.6,.68,.77,'#fff3c8')
      })
      ctx.restore()
    }
    fill(top+'C3 '+(-10+8*blink)+' -5 '+(-10+8*blink)+' -8 '+(-2+blink*3)+
      (lashes?'L-10 '+(-3+blink*3)+'Q-9 0 -7.5 1Z':'Z'),ink)
    line(top,ink,blink>.8?1.95:1.32)
    if(lashes && blink<.45)line('M-7 -1L-9 -1.5M-6 -3L-8 -5',ink,1)
    if(blink<.6)line('M-6 4Q-4 6 -2 6',skin.shade,.75)
    if(blink<.85)line('M-6 -7Q-2 -9 3 -7',skin.deep,.8)
  })
}

function expression({at,ctx,fill,line,skin,model},{smile,lift}){
  // Ren and Lia show a hint of teeth at rest. All four relax in
  // streamline and open their smiles further for the celebration.
  const resting=[0,0,.24,.36,0][model.avatar]*(1-lift)
  const open=resting+(1-resting)*Math.max(0,(smile-.18)/.82)
  const corner=features[model.avatar].smirk
  at(11,19,0,()=>{
    ctx.scale([.93,1.1,.88,.94,.97][model.avatar]+smile*.23,1)
    const start='M-10 '+(-.75-smile*2)
    const seam=start+'Q-1 '+(1.7-3*open)+' 8 '+(-corner-2*smile)
    if(open>0){
      const shape=seam+'Q0 '+(3+14*open)+' -10 '+(-.75-smile*2)+'Z'
      fill(shape,'#792426',.85)
      ctx.save()
      ctx.clip(new Path2D(shape))
      fill(seam+'Q-1 '+(4.4+1.6*open)+' -10 0Z','#fffbea')
      fill('M-7 6Q-2 3 3 6V10H-6Z','#ff8680')
      ctx.restore()
    }
    line(seam,skin.ink,1.42)
    if(model.avatar===1)line('M7 '+(-corner-2*smile-1)+'l2 1',skin.shade,1)
    line('M-3 '+(3.2+6*open)+'l3 -.15',skin.light,1)
  })
}

function goggles({at,ctx,fill,line,gradient,lens,model},nudge){
  if(!lens)return
  const collar=model.suit===3&&!model.position
  if(collar)line('M-24 39Q-18 56 1 54H16Q20 51 15 42','#102340',3.3)
  at(0,(collar?54:model.position?1:-26)-3*nudge,collar?6:-1.5,()=>{
    if(!collar){
      const strap=model.position?'M-35 -3Q-24 -1 -16 -2L31 0':'M-36 19Q-35 5 -17 0L30 0'
      line(strap,ink,6.2)
      line(strap,lens[1],3.2)
      line(model.position?'M-34 -4L-24 -3':'M-35 14Q-32 6 -22 3','#ccf5ff',1.1)
    }
    line('M4 0Q10 -5 16 0',ink,5.5)
    line('M4 -1Q10 -6 16 -1','#f2faff',2.2)
    for(const [x,y,s] of [[-6,0,1],[22,1,.84]]){
      at(x,y,x>0?10:-7,()=>{
        ctx.scale(s,1)
        fill('M-14 -4Q-11 -11 4 -9Q15 -8 13 1Q11 10 -4 9Q-14 8 -14 -4Z','#0a1435',1.8)
        line('M-13 0Q-12 8 -5 8Q5 10 11 4','#58617b',1.4)
        fill('M-12 -4Q-9 -9 4 -8Q13 -6 11 1Q9 7 -3 6Q-12 6 -12 -4Z',gradient(-9,-7,8,7,lens))
        fill('M-11 -1Q-6 -4 11 -3Q4 -11 -8 -6Z','#f8ffff59')
        line('M-11 -4Q-8 -9 4 -7M-8 5Q-4 7 3 5','#c1efff',1.1)
        fill('M-7 -6L-3 -7L-8 1L-10 1ZM-2 -7L0 -7L-3 -3L-4 -3Z','#fafbff')
      })
    }
  })
}

export function paintFace(art,pose,haircut,portrait=false){
  const {at,oval,fill,line,gradient,ctx,skin,model}=art
  const {head,tilt,nudge,bounce}=pose
  const {avatar}=model
  at(...head,tilt,()=>{
    if(art.head){
      at(0,0,0,()=>art.head(art,pose))
      if(model.suit===3 && !model.position)goggles(art,nudge)
      return
    }
    const scale=portrait?1:[.96,.965,.948,.93,1][avatar]
    ctx.scale(avatar===1?-scale:scale,scale)
    if(haircut.back)at(-26,-13+bounce*.38,-bounce*.8,()=>haircut.back(ctx))
    // Separate the warm key light on the cheek from the shadow below
    // the temple. The jaw is a single continuous silhouette at every size.
    const contour='M-28 1Q-29 -33 -2 -36Q32 -38 32 -10L31 5'+features[avatar].jaw+'L-27 13Z'
    fill(contour,gradient(-19,18,24,0,[skin.shadow,skin.mid,skin.tone,skin.tone]),2.15)
    ctx.save()
    ctx.clip(new Path2D(contour))
    fill('M-29 12L-14 -14Q1 -20 36 -11V-41H-28Z',skin.deep+'97')
    fill('M-22 -8L-19 9Q-17 26 9 34L-18 31L-30 10Z',skin.deep+'a6')
    line('M29 -13L30 -6M30 10Q30 17 26 21M21 27L15 31',skin.light,1.35)
    for(const x of [-9,25]){
      const cheek=ctx.createRadialGradient(x,11,0,x,11,9)
      cheek.addColorStop(0,'#ff55384a');cheek.addColorStop(1,'#ff584400')
      oval(x,11,9,5,cheek)
    }
    if(avatar===1)for(const [x,y,r] of [[-13,9,.7],[-10,11,1],[-7,9,.7],[-5,12,.76],[-1,10,.88],[3,9,.5],[20,10,.8],[24,12,.6],[27,9,.9]])oval(x,y,r,r,skin.deep)
    ctx.restore()
    fill('M-20 1C-26 -9 -37 -5 -35 5Q-33 14 -26 15Q-22 16 -20 13',
      gradient(-33,-3,-23,14,[skin.light,skin.mid,skin.shadow]),1.8)
    fill('M-32 5Q-32 -2 -27 1Q-23 4 -23 10L-28 9L-26 6Q-28 1 -32 5Z',skin.shade)
    line('M-31 9Q-29 13 -26 13',skin.light,1.4)
    for(const far of [false,true])portraitEye(art,pose,far)
    fill('M12 5Q13 9 15 10L13 12L9 11L13 10Z',skin.deep)
    line('M11 11.6Q14 12 15 10',skin.shade,.9)
    line('M12 8.5L13 9.5',skin.light,1.3)
    expression(art,pose)
    haircut.front(ctx)
    if(!portrait||model.suit!==3||model.position){
      if(avatar===1&&model.suit===3&&!model.position){
        ctx.scale(-1,1)
        ctx.translate(4,0)
      }
      goggles(art,nudge)
    }
  })
}
