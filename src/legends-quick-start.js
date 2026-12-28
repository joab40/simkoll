import { clamp } from '../shared/legends-academy.js'
import { angleScale,forearmAngle } from '../shared/legends-entry.js'
import { neutralStart, startTapEffect } from '../shared/legends-start.js'

export { angleScale }
export function startResult(tap,angle,back,skill,technique){
  const scale=angleScale(back,technique)
  const {target,zone}=scale
  const block=neutralStart(skill)+startTapEffect(tap)
  const offset=angle-target
  // Both solo modes share the 25 m clock. Translate the lost hundredths
  // to the same marker the server already uses for sprint practice.
  const loss=Math.min(175,startTapEffect(tap)-startTapEffect(120)+Math.round(Math.abs(offset)*4))
  const marker=.5+loss/350
  return {tap,angle,block,offset,marker,clean:Math.abs(offset)<=zone,arm:back?forearmAngle(scale,angle):null}
}

export function startTip({tap,offset,clean},back){
  if(!clean)return (tap<=260?'Bra reaktion! ':'')+(offset<0?'Lite för flackt. Tryck lite senare.':'Lite för brant. Tryck lite tidigare.')
  if(tap>380)return 'Fin ingång! Tryck snabbare när du ser NU.'
  if(offset)return 'Bra start! Lås vinkeln en aning '+(offset<0?'senare':'tidigare')+' för att träffa mitten.'
  return back?'Fin båge! Följ höften i reprisen och se hur kroppen sträcks ut under ytan.':'Mitt i zonen! Se hur fötterna följer händerna genom vattnet.'
}

// One monotonic clock per attempt. Signal time starts on the frame that
// shows it, even when warming up the GPU took longer than expected.
export function quickStart({back,calm,skill,technique,random=Math.random,change,draw,lock,finish}){
  const scale=angleScale(back,technique)
  const wait=850+random()*650
  const sweep=calm?2550:1580
  const deadline=calm?2400:1500
  const release=back?.085:.25
  let stage='idle',since,tap,drive,angle,contact,from,result
  function enter(next,now){
    since=now
    stage=next
    change(next,result)
  }
  function frame(now){
    const age=Math.max(0,now-since)
    if(stage==='wait'&&age>=wait)enter('signal',now)
    else if(stage==='signal'&&age>deadline)enter('miss',now)
    else if(stage==='drive'){
      const progress=clamp(age/drive)
      draw(-.3*(1-progress))
      if(progress===1){
        angle=scale.min
        from=0
        enter('aim',now)
        draw(from,0,angle)
      }
    }else if(stage==='aim'){
      if(age>sweep){enter('miss',now);return false}
      const progress=age/sweep
      angle=Math.round((scale.min+progress*(scale.max-scale.min))*2)/2
      from=progress*release
      draw(from,progress,angle)
    }else if(stage==='entry'||stage==='replay'){
      const replay=stage==='replay'
      const progress=clamp(age/(replay?2350:690))
      const start=replay?-.30:from
      const end=replay?contact+1.16:contact
      draw(progress===1?contact:start+(end-start)*progress,undefined,angle,progress===1,replay)
      if(progress===1){
        enter('done',now)
        if(!replay)finish(result)
      }
    }
    return ['wait','signal','drive','aim','entry','replay'].includes(stage)
  }
  return {
    begin(now){enter('wait',now);draw(-.3)},
    frame,
    press(now){
      if(stage==='wait')enter('false',now)
      else if(stage==='signal'){
        tap=Math.max(0,Math.round(now-since))
        if(tap>deadline){enter('miss',now);return}
        drive=(neutralStart(skill)+startTapEffect(tap))*10-tap
        enter('drive',now)
      }else if(stage==='aim'){
        if(now-since>sweep){enter('miss',now);return}
        // Lock exactly what the player saw on the last rendered frame.
        result=startResult(tap,angle,back,skill,technique)
        contact=lock(angle)
        enter('entry',now)
      }
    },
    pause(now){
      if(stage==='replay'||stage==='entry')frame(since+2500)
      else if(['wait','signal','drive','aim'].includes(stage))enter('pause',now)
    },
    replay(now){if(stage==='done')enter('replay',now)},
  }
}
