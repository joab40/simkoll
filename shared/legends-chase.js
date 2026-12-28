import { swimRace } from './legends-km-engine.js'
import { initial,presets } from './legends-player.js'
import { classes,levels,recordLevels } from './legends-record-book.js'
import { startTapEffect } from './legends-start.js'

// An anonymous reference swimmer. No account, avatar or appearance data from
// the record holder is part of the race, the saved result or the replay.
export const chaseModel=category=>({...initial,...presets[category==='Dam'?0:4],position:1,cap:3,goggles:3})
export const chaseTarget=chase=>({...recordLevels[chase.id],...chase})

export function chaseTiming(chase){
  if(chase.times.length===1)return 'Simulerad teknik och start. Sluttiden är rekordtiden.'
  if(chase.step===1)return 'Rekordets mellantider vid varje vägg. Start och teknik är simulerade.'
  return chase.step===chase.times.length?'Simulerad start, teknik och mellantider. Sluttiden är rekordtiden.':
    'Spöket följer registrerade mellantider. Övriga passeringar, start och teknik simuleras.'
}

function invalid(message,status=400){
  throw Object.assign(new Error(message),{status})
}

// Scale a neutral, fully trained race between each pair of published wall
// times. Round cumulative clocks, never individual splits. This preserves
// the exact hundredth at every supplied wall, including the last one.
export function issueChase(request,event,pool,key,book){
  const {id,category,total}=request??{}
  if(!classes.includes(category)||!levels.includes(id)||event.relay)invalid('Välj en rekordklass och en individuell gren.')
  const record=book.lookupRecord?.(key,category,id,book.changes)
  if(!record||record.total!==total)invalid('Rekordet har ändrats eller saknas. Öppna Rekordjakten igen.',409)
  const model=chaseModel(category)
  const skills={start:100,power:100,strength:100,line:100,turn:100,technique:100,endurance:100}
  const template=swimRace(event,pool,[{model,skills}],()=>.5)
  const reaction=template.reactions[0]+startTapEffect(120)
  const walls=[...record.splits,record.total]
  const step=template.times.length/walls.length
  if(!Number.isInteger(step))invalid('Kontrollera mellantiderna i Rekordcentralen.')
  const times=[]
  let from=0
  for(const end of walls){
    const span=end-from
    const weights=template.times.slice(times.length,times.length+step)
    const sum=weights.reduce((a,b)=>a+b,0)
    let weight=0,previous=from
    for(const n of weights){
      weight+=n
      const mark=from+Math.round(span*weight/sum)
      // A split must leave room for both the push-off and wall approach.
      if(mark-previous<500)invalid('En längdtid är för kort. Kontrollera mellantiderna i Rekordcentralen.')
      times.push(mark-previous)
      previous=mark
    }
    from=end
  }
  // Keep the issued clock outside the player's PB ghost. No holder name,
  // client-supplied splits or mutable reference to the record book.
  return {id,category,total:record.total,step,times,reactions:[reaction]}
}
