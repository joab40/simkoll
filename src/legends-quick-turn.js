import { earliestTap,exitMs,turnAngle } from '../shared/legends-turn.js'

export const angleLabel=angle=>angle?Math.abs(angle)+'° '+(angle>0?'ned':'upp'):'0°'
export const tapLabel=ms=>ms?Math.abs(ms)+' ms '+(ms<0?'tidigt':'sent'):'Mitt i!'

export function turnFeedback({steps,flip,turn},moves){
  const gaps=moves.map((ms,i)=>ms/steps[i].period-steps[i].target)
  const clean=gaps.map((gap,i)=>Math.abs(gap)<=steps[i].window)
  const times=gaps.slice(0,2).map((gap,i)=>Math.round(gap*steps[i].period))
  const angle=turnAngle(.5+gaps[2],turn)
  const worst=gaps.reduce((best,n,i)=>Math.abs(n)>Math.abs(gaps[best])?i:best,0)
  const early=gaps[worst]<0
  let tip
  if(clean.every(Boolean))tip=flip?'Fin volt! Du fick med dig farten ut från väggen.':'Fint tillslag! Du kom snabbt runt och ut i glid.'
  else if(worst===0)tip=flip?(early?'Du började volten för långt från väggen. Vänta lite.':'Börja volten tidigare så du får plats att rotera.'):
    (early?'Vänta tills båda händerna når väggen.':'Vänd direkt när båda händerna når väggen.')
  else if(worst===1)tip=early?'Vänta tills båda fötterna har stöd mot väggen.':'Du blev kvar vid väggen. Tryck ifrån lite tidigare.'
  else tip=early?'För flackt. Sikta lite djupare genom att trycka senare.':'För djupt. Lås vinkeln tidigare för ett flackare glid.'
  // A mistimed rotation or push costs momentum, even if a shield saves points.
  const power=1-.12*Math.min(1,Math.abs(gaps[0])/.28)-.23*Math.min(1,Math.abs(gaps[1])/.28)
  return {times,angle,clean,tip,power,turn}
}

// The pool clock is relative to hand contact (open) or foot plant (flip).
// Slow down while loading the legs, then show the actual exit in profile.
export function turnPoses(flip,turn){
  if(turn)return [flip?-2.08:-1.58,flip?-turn.rotation:0,
    turn.plant+.12*turn.contact,turn.plant+.62*turn.contact,turn.release+.36]
  return flip?[-2.08,-.75,.055,.25,.68]:[-1.58,0,.65,.87,1.25]
}

export function quickTurn({rules,change,draw,finish}){
  const {steps,flip}=rules
  const poses=turnPoses(flip,rules.turn)
  const names=['approach','push','angle','exit']
  let stage,index,since,pose,start,shown,result
  const moves=[]
  function enter(next,now){
    since=now
    stage=next
    change(next,result)
  }
  function step(now){
    start=pose
    shown=0
    index=moves.length
    enter(names[index],now)
  }
  function frame(now){
    const age=Math.max(0,now-since)
    if(stage==='replay'||stage==='exit'){
      const replay=stage==='replay'
      const f=Math.min(1,age/(replay?3200:exitMs))
      const from=replay?poses[0]:start
      draw(f===1?poses[4]:from+(poses[4]-from)*f,null,result,f===1)
      if(f===1){
        enter('done',now)
        if(!replay)finish(moves)
        return false
      }
      return true
    }
    if(stage!==names[index])return false
    const {period,target}=steps[index]
    if(age>period){enter('miss',now);return false}
    shown=Math.floor(age)
    const f=shown/period
    const aim=poses[index+1]
    // Let late taps see the start of the rotation, never the next cue.
    const limit=index===2&&rules.turn?rules.turn.release:poses[index+2]
    pose=f<=target?start+(aim-start)*f/target:
      aim+(limit-aim)*.45*(f-target)/(1-target)
    draw(pose,f,null,false,index)
    return true
  }
  return {
    begin(now){pose=poses[0];step(now);frame(now)},
    frame,
    press(now){
      if(stage!==names[index]||index>=steps.length)return
      if(now-since>steps[index].period){enter('miss',now);return}
      if(shown<earliestTap)return
      // Score the displayed frame, including on slower phones.
      moves.push(shown)
      if(moves.length===steps.length)result=turnFeedback(rules,moves)
      step(now)
      frame(now)
    },
    pause(now){
      if(stage==='exit'||stage==='replay')frame(since+3300)
      else if(stage===names[index])enter('pause',now)
    },
    replay(now){if(stage==='done')enter('replay',now)},
  }
}
