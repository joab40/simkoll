// Four beats on one clock, in game milliseconds. A tap never shifts the
// next target. Calm mode stretches the entire drill, including tolerance.
export function breakoutRules(stroke,calm){
  const breast=stroke==='breaststroke'
  const scale=calm?1.5:1
  const targets=(breast?[810,1510,2660,3320]:[900,1550,2200,2940]).map(ms=>ms*scale)
  return {breast,scale,targets,zone:110*scale,window:270*scale,duration:targets[3]+820*scale}
}

export const breakoutRecord=(stroke,calm)=>'breakout-'+stroke+(calm?'-calm':'')

export function validBreakout(rules,moves,elapsed){
  return elapsed>=rules.duration-100&&elapsed<7200000&&Array.isArray(moves)&&
    moves.length===rules.targets.length&&rules.targets.every((target,i)=>
      Number.isInteger(moves[i])&&Math.abs(moves[i]-target)<=rules.window)
}

export function breakoutScore(rules,moves){
  const offsets=moves.map((ms,i)=>ms-rules.targets[i])
  const clean=offsets.map(ms=>Math.abs(ms)<=rules.zone)
  const score=offsets.reduce((sum,ms)=>sum+Math.round(100*Math.min(1,(rules.window-Math.abs(ms))/(rules.window-22*rules.scale))),0)
  return {offsets,clean,score,hits:clean.filter(Boolean).length}
}
