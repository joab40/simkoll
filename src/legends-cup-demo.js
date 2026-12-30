import { cupReplay,cupRace,cupSquad,slot,trainExchanges } from '../shared/legends-cup.js'
import { wearOutfit } from '../shared/legends-player.js'

// The practice room uses the same races, with no writes to the live club.
export function practiceCup({people,me}){
  let teams=[],serial=0
  const players=people.map(p=>({...p,model:wearOutfit(p.model,1)}))
  return body=>{
    const roster=players.map(p=>({...p,...Object.fromEntries(teams.filter(t=>t.members.includes(p.id)).map(t=>[slot(t.category),true]))}))
    const context={people:roster,me,date:new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})}
    const team=teams.find(t=>t.id===body.id)
    switch(body.action){
      case 'km-cup-list':return {people:roster,teams:structuredClone(teams),me,today:context.date,rivals:[]}
      case 'km-cup-replay':return cupReplay(team,team.results.find(r=>r.number===body.number),roster)
      case 'km-cup-leave':teams=teams.filter(t=>t!==team);return {}
      case 'km-cup-create':{
        const entry={...cupSquad(null,body,context),id:String(++serial),revision:1,stats:{},results:[]}
        teams.push(entry)
        return {id:entry.id}
      }
      case 'km-cup-edit':{
        const change=cupSquad(team,body,context)
        Object.assign(team,change,{results:team.results.filter(r=>r.ids.every(id=>change.members.includes(id)))})
        break
      }
      case 'km-cup-train':Object.assign(team,trainExchanges(team,context));break
      case 'km-cup-race':Object.assign(team,cupRace(team,body,context));break
    }
    team.revision++
    return {id:team.id,number:body.action==='km-cup-race'?team.revision:null}
  }
}
