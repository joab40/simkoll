// The first six thresholds are lifetime XP. After that the same interval
// repeats indefinitely. Area and stroke levels still use their own Gainz.
export const defaultCareer={junior:11,senior:76,gap:100,qualify:105}
export const stageNames={youth:'Ungdom',junior:'Junior',senior:'Senior'}
export const careerRules=levels=>levels?.career??defaultCareer
export function careerStage(level,levels){
  const {junior,senior}=careerRules(levels)
  return level>=senior?'senior':level>=junior?'junior':'youth'
}
export const defaultLevels={
  career:defaultCareer,
  steps:[
    {xp:20,coins:15,energy:5},
    {xp:60,coins:25,energy:5},
    {xp:125,coins:15,energy:10},
    {xp:225,coins:30,energy:5},
    {xp:375,coins:20,energy:5},
    {xp:575,coins:40,energy:10},
  ],
  repeat:{xp:250,coins:10,energy:0},
}

export function levelsError(value){
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  if(!Array.isArray(value?.steps)||value.steps.length!==6||Object.keys(value).some(k=>!['steps','repeat','career'].includes(k)))
    return 'Ange sex startnivåer och ett steg för följande nivåer.'
  if('career' in value){
    const c=value.career
    if(!c||Object.keys(c).length!==4||!valid(c.junior,2,75)||!valid(c.senior,c.junior+1,150))
      return 'Junior börjar på nivå 2–75. Senior ska börja senare, senast på nivå 150.'
    if(!valid(c.gap,0,125)||!valid(c.qualify,100,120))
      return 'Välj 0–125 % av tidsskillnaden och en kvalgräns på 100–120 % av svenskt rekord.'
  }
  for(const [i,row] of [...value.steps,value.repeat].entries()){
    if(!row||Object.keys(row).length!==3||!valid(row.coins,0,100)||!valid(row.energy,0,25))
      return 'Välj 0–100 mynt och 0–25 energi i heltal för varje nivå.'
    if(!valid(row.xp,i===6?50:1,9999))return i===6?'Ange 50–9 999 XP per nivå från nivå 8.':'Ange 1–9 999 XP i heltal.'
    if(i>0&&i<6&&row.xp<=value.steps[i-1].xp)return 'Nivå '+(i+2)+' behöver mer XP än nivå '+(i+1)+'.'
  }
}
export const levelRules=value=>levelsError(value)?defaultLevels:value

export function xpForLevel(level,rules=defaultLevels){
  const {steps,repeat}=rules
  if(level<=1)return 0
  return steps[level-2]?.xp??steps.at(-1).xp+(level-steps.length-1)*repeat.xp
}

export function levelAt(xp,rules=defaultLevels){
  const {steps,repeat}=rules
  const i=steps.findIndex(row=>row.xp>xp)
  const level=i<0?steps.length+1+Math.floor((xp-steps.at(-1).xp)/repeat.xp):1+i
  const start=xpForLevel(level,rules),next=xpForLevel(level+1,rules)
  return {level,start,next,remaining:next-xp,percent:(xp-start)*100/(next-start),reward:steps[level-1]??repeat}
}

// Sum skipped levels in bounded time, including careers beyond Legend.
export function levelGains(from,to,rules=defaultLevels){
  const {steps,repeat}=rules
  const extra=Math.max(0,to-Math.max(from,steps.length+1))
  let coins=extra*repeat.coins,energy=extra*repeat.energy
  for(let i=from-1;i<steps.length&&i<to-1;i++){
    coins+=steps[i].coins
    energy+=steps[i].energy
  }
  return {coins,energy}
}

// The highest paid level survives a points correction or a republished
// curve. A zero reward is final too. The caller saves this with the wallet.
export function creditLevels(state,xp,rules,revision){
  const {level}=levelAt(xp,rules)
  const old=state.levelRewards??{through:1,coins:0,energy:0}
  if(level<=old.through)return state
  const {coins,energy}=levelGains(old.through,level,rules)
  const next={...state,levelRewards:{through:level,coins:old.coins+coins,energy:old.energy+energy}}
  if(energy)next.reserve={...state.reserve,shared:(state.reserve?.shared||0)+energy}
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return next
}
