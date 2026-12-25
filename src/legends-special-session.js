import { useRef } from 'react'
import { defaultEnergyRules } from '../shared/legends-energy.js'
import { trainingAction } from '../shared/legends-training.js'
import { demoEnergy,demoPoints,demoTraining,demoWeek,storeDemoTraining } from './legends-demo.js'
import { usePublished } from './legends-studio-context.js'

// Read before changing a plan or starting a round. A finish instead refers
// to the unique server round, including after a balance adjustment.
export function useSpecialSession({save,demoKey,demoMemory,onProgress,rules}){
  const revision=useRef(null)
  const energy=usePublished('energy')?.value||defaultEnergyRules
  const key=demoKey&&demoKey+'-training'
  const ask=async body=>{
    const input={...body,revision:revision.current}
    let data
    if(save)data=await save(input)
    else{
      const saved=demoTraining(key,demoMemory)
      const state=demoEnergy(saved.state,energy)
      const {next,...response}=trainingAction({state,revision:saved.revision,week:demoWeek,points:demoPoints,special:rules},input,Date.now(),crypto.randomUUID())
      if(next)storeDemoTraining(key,demoMemory,{state:next,revision:response.center.revision})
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
