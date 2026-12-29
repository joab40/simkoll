// One lesson per stroke and exercise for the life of this avatar. Only the
// server has the private source of the tip and the individual receipts.
export const lessonLength=3
export const lessonPercent=10
export const lessonKey=(stroke,part)=>stroke+'/'+part
export const tenths=value=>Math.round(value*10)/10
const bonusFor=base=>tenths(base*lessonPercent/100)

export function lessonPasses(memory){
  if(!memory)return {}
  const passes={}
  for(const [key,lesson] of Object.entries(memory)){
    if(Array.isArray(lesson?.uses)&&lesson.uses.length<lessonLength)passes[key]=lessonLength-lesson.uses.length
  }
  return {techniquePasses:passes}
}

export function lessonBonus(view,stroke,part,base){
  return view?.techniquePasses?.[lessonKey(stroke,part)]>0?bonusFor(base):0
}

export function lessonReward(state,stroke,part,base){
  const lesson=state.techniqueMemory?.[lessonKey(stroke,part)]
  if(!(base>0)||!Array.isArray(lesson?.uses)||lesson.uses.length>=lessonLength)return
  return {extra:bonusFor(base),remaining:lessonLength-lesson.uses.length-1}
}

// Credit the same stroke-specific balance as the favourite bonus. A receipt
// lives in the same revision as the energy debit. Never multiply XP, gear,
// favourite bonuses or unrelated exercises sharing a mode (e.g. land jumps).
export function useLesson(next,stroke,part,base,kind,at){
  const reward=lessonReward(next,stroke,part,base)
  if(!reward)return
  const {extra}=reward
  const key=lessonKey(stroke,part)
  const lesson=next.techniqueMemory[key]
  const uses=[...lesson.uses,{at,base,extra,kind}]
  next.techniqueMemory={...next.techniqueMemory,[key]:{...lesson,uses}}
  const current=next.special?.[stroke]
  next.special={...next.special,[stroke]:{...current,[part]:tenths((current?.[part]||0)+extra)}}
  return reward
}
