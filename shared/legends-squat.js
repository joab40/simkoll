// Compatibility for older clients that still send a squat set.
import { gymLoads, gymProgress, gymRules } from './legends-gym.js'
export const squatLoads=gymLoads('squat')
export function squatProgress(gainz=0){
  const {max,next}=gymProgress('squat',gainz)
  return {max,next}
}
export const validSquat=(set,gainz)=>typeof set?.pb==='boolean'&&squatLoads.some(load=>load.kg===set.kg&&load.gainz<=gainz)
export const squatRules=(rules,set)=>gymRules(rules,'squat',set)
