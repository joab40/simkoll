import { raceClasses,classLabel } from './legends-special.js'
import { favoriteStrokes,strokeName } from './legends-player.js'
import { validCoinGrant } from './swim-legends.js'

export const energyGrantLimit=100
export const validEnergyGrant=n=>Number.isInteger(n)&&n>=1&&n<=energyGrantLimit
export const energyGrantOptions=[10,20,50,energyGrantLimit]
export const skillValue=({trained,offset})=>Math.min(100,Math.max(0,trained+offset))

// Each edit targets an absolute game value. Store only its difference from
// the earned score, so future training still counts. Null removes an offset
// even when the displayed value has reached the edge of the scale.
export function reviewPlayerEdit(card,changes){
  const object=value=>value && typeof value==='object' && !Array.isArray(value)
  if(!object(changes)||Object.keys(changes).some(k=>!['coins','energy','skills','favoriteStroke','raceClass'].includes(k)))return null
  const {coins,energy,skills}=changes
  if((coins!==0&&!validCoinGrant(coins))||(energy!==0&&!validEnergyGrant(energy))||!object(skills))return null
  const next={...card,coins:card.coins+coins,energy:card.energy+energy,skills:{...card.skills}}
  const edits=[]
  if(Object.hasOwn(changes,'favoriteStroke')){
    if(!favoriteStrokes.includes(changes.favoriteStroke))return null
    if(card.favoriteStroke!==changes.favoriteStroke){
      next.favoriteStroke=changes.favoriteStroke
      edits.push({name:'Favoritsimsätt',before:strokeName(card.favoriteStroke)||'Ej valt',after:strokeName(next.favoriteStroke)})
    }
  }
  if(Object.hasOwn(changes,'raceClass')){
    if(typeof changes.raceClass!=='string'||!Object.hasOwn(raceClasses,changes.raceClass))return null
    if(card.raceClass!==changes.raceClass){
      next.raceClass=changes.raceClass
      edits.push({name:'Tävlingsklass',before:classLabel(card.raceClass),after:classLabel(next.raceClass)})
    }
  }
  if(coins)edits.push({name:'Spelmynt',before:card.coins,after:next.coins})
  if(energy)edits.push({name:'Energi',before:card.energy,after:next.energy})
  for(const [id,value] of Object.entries(skills)){
    if(!Object.hasOwn(card.skills,id)||!(value===null||Number.isInteger(value)&&value>=0&&value<=100))return null
    const skill=card.skills[id]
    const offset=value===null?0:value-skill.trained
    if(offset===skill.offset)continue
    next.skills[id]={...skill,offset}
    edits.push({name:skill.label,before:skillValue(skill),after:skillValue(next.skills[id]),reset:offset===0})
  }
  return {next,edits}
}
