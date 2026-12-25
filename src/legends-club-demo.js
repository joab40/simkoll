import { initial,presets,wearOutfit } from '../shared/legends-player.js'
import { raceSkills,swimRace } from '../shared/legends-km-engine.js'
import { clubSplit, newTeam, placement, relayClock, simulateRelay } from '../shared/legends-club.js'
import { planningMonday } from '../shared/weekly-planning.js'

// The coach can try both sides before a group has signed up. Never mix a
// practice roster or practice result with the live request path.
export function practiceClub(player,progress){
  const names=['David','Nova','Ren','Lia','Leo','Ebba','Max','Alva','Kim']
  const looks=[{},{},{},{},{},{hairColor:0,skin:1,color:2,goggles:2},{suit:2,color:3,cap:5,position:1,goggles:1},
    {cap:3,hairColor:3,color:0,skin:1,goggles:1},{cap:4,skin:3,suit:2,color:1,goggles:4}]
  const people=names.map((nickname,i)=>({nickname,id:'demo-'+i,level:[12,8,7,9,13,9,6,8,5][i],
    model:{...initial,...presets[[4,0,3,2,1,0,3,2,1][i]],...looks[i]}}))
  if(player)Object.assign(people[0],{nickname:player.nickname,model:player.model,...(progress&&{skills:raceSkills(progress),level:progress.level})})
  const teams=[0,1].map(i=>({...newTeam(i),ids:people.slice(i*4,i*4+4).map(p=>p.id)}))
  return {group:'Exempelgruppen',week:planningMonday(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(new Date())),
    offset:0,me:player?people[0].id:null,people,board:practiceRace(teams,'freestyle',people,player?people[0].id:null)}
}

export function practiceRace(teams,event,people,me,week='demo'){
  const splits=simulateRelay(teams,event,people,week)
  if(me)delete splits[me]
  return {teams,event,splits,started:Object.keys(splits),published:true,revision:1,attempts:[]}
}

export function practiceDuels(player,event,pool){
  const {people,me}=practiceClub(player)
  return {joined:true,people:people.filter(p=>p.id!==me&&p.nickname!==player.nickname).map((p,i)=>{
    const model=wearOutfit(p.model,1)
    const score=swimRace(event,pool,[{...p,model}],()=>((i*3+2)%9)/9)
    return {...p,model,total:score.total,score}
  })}
}

export function playPractice(data,action,taps){
  const {board,people,me}=data
  if(action==='club-start'){
    const {leg}=placement(board.teams,me)
    const person=people.find(p=>p.id===me)
    return {...data,round:{pace:1180,...relayClock(person,board.event,leg)}}
  }
  const time=clubSplit(taps,data.round)
  const attempts=[...board.attempts,time]
  return {...data,round:null,board:{...board,attempts,splits:{...board.splits,[me]:Math.min(...attempts)}}}
}
