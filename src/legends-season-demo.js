import { distribute,newTeam } from '../shared/legends-club.js'
import { seasonChange,seasonMeet,seasonReplay,seasonSettings,seasonView } from '../shared/legends-season.js'
import { practiceClub } from './legends-club-demo.js'
import { historyExample } from './legends-history-demo.js'

// A practice season uses the real rules but has no network or storage.
export function exampleSeason(player,techniques){
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
  const club=practiceClub(null)
  const roster=club.people
  const names=['Ella','Sam','Alex','Nora','Malte','Mira','Noel','Iris']
  const models=[1,0,3,4,5,6,7,8].map(i=>roster[i].model)
  const people=roster.concat(names.map((nickname,i)=>({...roster[i+1],nickname,id:'reserve-'+i,
    model:{...models[i],cap:i+1,goggles:2,position:1}}))).map(p=>({...p,group:'junior'}))
  if(player)Object.assign(people[0],{nickname:player.nickname,model:player.model})
  const groups=[{id:'junior',name:'Junior'}]
  const teams=distribute(people,[0,1,2,3].map(newTeam))
  const sample=seasonSettings({title:'Simkoll Cup',first_date:today,interval_weeks:2,group_id:'junior',teams},people,[],true)
  const seasons=new Map([['demo',{...sample,id:'demo',revision:1}]])
  const meets=new Map()
  const me=player?people[0].id:null
  const history=historyExample(people,me,null,meets)
  const data={me,groups,today,people,off:[],weekly:club.board.teams}
  let count=0
  return body=>{
    const {action,id}=body
    if(['km-history','km-goal'].includes(action))return history(body)
    if(action==='km-season-list')return {...data,seasons:[...seasons.values()].reverse()}
    if(action==='km-get'){
      const [,key,index]=id.split('-')
      return seasonReplay(seasons.get(key),Number(index),people)
    }
    const s=seasons.get(id)
    if(action==='km-season-delete'){seasons.delete(id);return {deleted:true}}
    const present=season=>({...data,season:seasonView(season,people,!player)})
    if(action==='km-season-get')return present(s)
    const actor=me||s?.teams[body.practiceTeam]?.ids[0]
    const patch=seasonChange(s,body,{...data,me:actor,coach:!actor,practice:true})
    if(action==='km-season-run'&&techniques){
      for(const heat of patch.rounds[body.round].result.heats)heat.techniques=techniques
    }
    const next={...s,...patch,id:id||'example'+(++count),revision:(s?.revision||0)+1}
    seasons.set(next.id,next)
    if(action==='km-season-publish'){
      const meet=seasonMeet(next,body.round)
      meets.set(meet.id,{...meet,lineup:next.looks[body.round]})
    }
    return present(next)
  }
}
