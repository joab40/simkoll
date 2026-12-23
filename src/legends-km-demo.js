import { historyExample } from './legends-history-demo.js'
import { practiceClub } from './legends-club-demo.js'
import { distribute,newTeam } from '../shared/legends-club.js'
import { kmSettings,mergeRecords,personalEntry,runMeet,seedMeet } from '../shared/legends-km.js'
import { eventChoices,eventCode } from '../shared/legends-km-engine.js'

export const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
export function newChampionship(groups){
  return {title:'Klubbmästerskap '+today().slice(0,4),venue:'Simhallen',meet_date:today(),pool:25,lanes:6,
    format:'direct',entry_mode:'coach',group_ids:groups.map(g=>g.id),events:[]}
}

// Everything, including seeding and results, lives for this preview only.
export function exampleKm(player,techniques){
  const {people,me}=practiceClub(player)
  const groups=[{id:'junior',name:'Junior'},{id:'youth',name:'Ungdom'}]
  people.forEach((p,i)=>{
    p.group=groups[i%2].id
    p.skills={start:25+i*5,strength:60-i*4,line:15+i*8,technique:30+5*i,power:82-i*8,turn:40+i*3,endurance:16+i*9}
    p.model={...p.model,favoriteStroke:p.model.favoriteStroke||['freestyle','butterfly','breaststroke','medley','backstroke'][i%5]}
  })
  const teams=distribute(people,[newTeam(0),newTeam(1)])
  const events=['50-freestyle','100-breaststroke','200-medley','4x50-medley'].map(key=>{
    const event=eventChoices(25).find(e=>eventCode(e)===key)
    return event.relay?{...event,teams}:{...event,ids:people.map(p=>p.id)}
  })
  const sample={...newChampionship(groups),title:'Simkoll Cup',venue:'Himlabadet',format:'qualify',entry_mode:'self',
    id:'sample',events,records:{},status:'open',revision:1,heats:[]}
  const meets=new Map([[sample.id,sample]])
  const history=historyExample(people,me,sample,meets)
  let counter=0
  return body=>{
    const {action,id}=body
    if(['km-history','km-goal'].includes(action)||action==='km-get'&&id?.startsWith('history-'))return history(body)
    const base={people,me,groups,teams}
    if(action==='km-list')return {...base,meets:[...meets.values()].reverse()}
    let meet=meets.get(id)
    switch(action){
      case 'km-get':return {...base,meet}
      case 'km-delete':meets.delete(id);return {deleted:true}
      case 'km-save':
      case 'km-publish':
        meet={...kmSettings(body.settings,groups.map(g=>g.id),people,action==='km-publish'),id:id||'example'+(++counter),revision:meet?.revision||0}
        break
      case 'km-reopen':meet={...meet,status:'draft',heats:[]};break
      case 'km-enter':meet=personalEntry(meet,me,body.choices);break
      case 'km-seed':meet=seedMeet(meet,people,mergeRecords([...meets.values()]));break
      case 'km-race':
        meet=runMeet(meet,people,body.index,body.all)
        if(techniques)for(const heat of meet.heats)if(heat.done)heat.techniques=techniques
        break
      default:throw new Error('Okänd åtgärd.')
    }
    meet={...meet,revision:meet.revision+1}
    meets.set(meet.id,meet)
    return {...base,meet}
  }
}
