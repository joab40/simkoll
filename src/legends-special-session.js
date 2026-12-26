import { gymConfig } from '../shared/legends-gym.js'
import { useRef } from 'react'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { trainingView,trainingAction } from '../shared/legends-training.js'
import { openDemoTraining,demoLevels,demoPoints,demoTraining,demoWeek,storeDemoTraining } from './legends-demo.js'
import { useLevelRules,usePublished } from './legends-studio-context.js'

// Read before changing a plan or starting a round. A finish instead refers
// to the unique server round, including after a balance adjustment.
export function useSpecialSession({save,demoKey,demoMemory,onProgress,rules,raceClass,player,tour,raceDay,ledger}){
  const revision=useRef(null)
  const gym=gymConfig(usePublished('gym')?.value)
  const levels=useLevelRules()
  const energy=usePublished('energy')?.value||defaultEnergyRules
  const key=demoKey&&demoKey+'-training'
  const ask=async body=>{
    const input={...body,revision:revision.current}
    let data
    if(save)data=await save(input)
    else{
      const saved=body.action==='center'?openDemoTraining(key,demoMemory,energy,levels):demoTraining(key,demoMemory)
      const {state}=saved
      const {next,...response}=trainingAction({state,revision:saved.revision,week:demoWeek,points:demoPoints,special:rules,gym,raceClass,tour,raceDay,ledger,
        favoriteStroke:player.model.favoriteStroke},input,Date.now(),crypto.randomUUID())
      if(body.action==='special-change'){
        response.outfit={model:{...player.model,favoriteStroke:response.center.favoriteStroke},revision:(player.revision||0)+1}
      }
      if(next){
        const credited=demoLevels(next,levels,saved.revision)
        if(credited!==next)Object.assign(response.center,trainingView(credited,demoWeek,demoPoints,response.center.revision))
        storeDemoTraining(key,demoMemory,{state:credited,revision:response.center.revision})
      }
      data=response
    }
    if(!Number.isSafeInteger(data?.center?.revision)||
      (body.action==='special-start'&&!data.roundId)||
      (body.action==='special-end'&&data.result?.id!==body.roundId))throw new Error('Spelet kunde inte bekräfta passet.')
    revision.current=data.center.revision
    if(body.action!=='special-start')onProgress(data)
    return data
  }
  return {ask,rules}
}
