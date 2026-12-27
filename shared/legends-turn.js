// One in-game turn. Positive angles point down from the horizontal.
export const exitTarget=6
export const exitMs=780
export const earliestTap=140
export const flipTurn=stroke=>stroke==='freestyle'||stroke==='backstroke'
export const turnRecord=(stroke,tier,calm)=>'turn3d-'+stroke+'-'+tier+(calm?'-calm':'')

export function turnRules(base,stroke,calm){
  const flip=flipTurn(stroke)
  const step=(ms,target)=>({
    period:Math.round(ms*(calm?1.55:1)/base.speed),target,window:base.window,
  })
  const steps=[step(1770,.7),step(flip?1390:1480,.62),step(1580,.5)]
  return {...base,flip,steps,count:steps.length}
}

export function validTurn({steps},moves,elapsed){
  if(!Array.isArray(moves)||moves.length!==steps.length)return false
  let minimum=exitMs-120
  for(const [i,{period}] of steps.entries()){
    const ms=moves[i]
    if(!Number.isInteger(ms)||ms<earliestTap||ms>period)return false
    minimum+=ms
  }
  return elapsed>=minimum&&elapsed<7200000
}

export const turnAngle=fraction=>exitTarget+Math.round(28*(fraction-.5))
