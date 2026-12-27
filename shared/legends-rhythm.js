// All beats on one clock, in game milliseconds. A tap never shifts the
// next target. Calm mode stretches the entire drill, including tolerance.
export function breakoutRules(stroke,calm){
  const breast=stroke==='breaststroke'
  const scale=calm?1.5:1
  const targets=(breast?[810,1510,2660,3320]:[900,1550,2200,2940]).map(ms=>ms*scale)
  return {breast,scale,targets,zone:110*scale,window:270*scale,duration:targets[3]+820*scale}
}

// Game benchmarks in hundredths, independent of the swimmer's race PBs.
// The last pull and extension have different rhythms for each stroke.
const runIn={
  freestyle:[284,1580,2410],
  backstroke:[300,1660,2540],
  butterfly:[304,1570,2540],
  breaststroke:[332,1740,2750],
}
export function finishRules(stroke,calm){
  const [split,pull,reach]=runIn[stroke]
  const scale=calm?1.5:1
  const both=stroke==='breaststroke'||stroke==='butterfly'
  return {stroke,both,scale,targets:[pull*scale,reach*scale],zone:110*scale,window:270*scale,
    split,duration:split*10*scale}
}

export const rhythmRecord=(kind,stroke,calm)=>kind+'-'+stroke+(calm?'-calm':'')
export const finishLoss=score=>Math.round((200-score)*.18)
export const rhythmDuration=(rules,score)=>rules.duration+(rules.split?finishLoss(score)*10*rules.scale:0)

export function validRhythm(rules,moves,elapsed){
  if(!Array.isArray(moves)||moves.length!==rules.targets.length||!rules.targets.every((target,i)=>
    Number.isInteger(moves[i])&&Math.abs(moves[i]-target)<=rules.window))return false
  return elapsed>=rhythmDuration(rules,rhythmScore(rules,moves).score)-100&&elapsed<7200000
}

export function rhythmScore(rules,moves){
  const offsets=moves.map((ms,i)=>ms-rules.targets[i])
  const clean=offsets.map(ms=>Math.abs(ms)<=rules.zone)
  const score=offsets.reduce((sum,ms)=>sum+Math.round(100*Math.min(1,(rules.window-Math.abs(ms))/(rules.window-22*rules.scale))),0)
  return {offsets,clean,score,hits:clean.filter(Boolean).length}
}
