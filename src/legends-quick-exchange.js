import { exchangeResult } from '../shared/legends-exchange.js'

export const gapText=gap=>(gap<0?'−':gap>0?'+':'')+Math.abs(gap)+' ms'
export function exchangeTip({gap,clean}){
  if(gap<0)return 'Tjuvväxling! Fötterna lämnade pallen '+(-gap)+' ms före islaget. Vänta lite längre.'
  if(clean)return gap===0?'Perfekt växling! Handen träffade väggen precis när fötterna lyfte.':
    'Fin växling! Du lämnade pallen precis efter islaget.'
  return 'Du stod kvar '+gap+' ms efter islaget. Börja frånskjutet lite tidigare.'
}

// Keep input independent of rendering speed. Replay visits the same
// contact and release frames without opening or finishing another round.
export function quickExchange({rules,change,draw,finish}){
  let stage,start,tap,result
  const time=now=>Math.round(Math.max(0,now-start)/rules.scale)
  function enter(next){
    stage=next
    change(next,result)
  }
  function freeze(){
    draw(rules.touch,tap,true,true)
    enter('done')
  }
  function frame(now){
    const replay=stage==='replay'
    if(!replay&&stage!=='approach'&&stage!=='flight')return false
    // Hold the exact touch briefly in slow motion. Both hands and toes
    // are visible together, even on a display that skipped the instant.
    const seek=(now-start)/2.5-1400
    const elapsed=replay?rules.touch+Math.floor(seek<0?seek:Math.max(0,seek-210)):time(now)
    if(stage==='approach'&&elapsed>rules.last){enter('miss');return false}
    const ms=result?Math.min(elapsed,result.end):elapsed
    if(!result||ms<result.end){
      draw(ms,ms>=tap?tap:undefined,replay)
      return true
    }
    freeze()
    if(!replay&&result.gap>=0)finish([tap])
    return false
  }
  return {
    begin(now){start=now;enter('approach');frame(now)},
    press(now){
      if(stage!=='approach')return
      tap=time(now)
      if(tap<rules.first){enter('early');return}
      if(tap>rules.last){enter('miss');return}
      result=exchangeResult(rules,tap)
      enter('flight')
    },
    frame,
    pause(){
      if(stage==='replay')freeze()
      else if(stage==='approach'||stage==='flight')enter('pause')
    },
    replay(now){if(stage==='done'){start=now;enter('replay');frame(now)}},
  }
}
