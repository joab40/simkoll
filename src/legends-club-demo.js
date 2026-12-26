import { initial,presets,options,wearOutfit,playerCategory } from '../shared/legends-player.js'
import { raceSkills,swimRace } from '../shared/legends-km-engine.js'
import { clubSplit, newTeam, placement, relayClock, simulateRelay } from '../shared/legends-club.js'
import { planningMonday,planningAddDays } from '../shared/weekly-planning.js'
import { clubAgenda,clubHighlights,newsPreview } from '../shared/legends-news.js'
import { tourDay } from '../shared/legends-tour-season.js'

// The coach can try both sides before a group has signed up. Never mix a
// practice roster or practice result with the live request path.
export function practiceClub(player,progress){
  const avatars=[4,0,3,2,1,0,3,2,1]
  const names=[...avatars.slice(0,5).map(id=>options.avatar[id]),'Ebba','Hugo','Alva','Kim']
  const looks=[{},{},{},{},{},{hairColor:0,skin:1,color:2,goggles:2},{suit:2,color:3,cap:5,position:1,goggles:1},
    {cap:3,hairColor:3,color:0,skin:1,goggles:1},{cap:4,skin:3,suit:2,color:1,goggles:4}]
  const people=names.map((nickname,i)=>({nickname,id:'demo-'+i,level:[12,8,7,9,13,9,6,8,5][i],
    model:{...initial,...presets[avatars[i]],...looks[i]}}))
  if(player)Object.assign(people[0],{nickname:player.nickname,model:player.model,...(progress&&{skills:raceSkills(progress),level:progress.level})})
  const teams=[0,1].map(i=>({...newTeam(i),ids:people.slice(i*4,i*4+4).map(p=>p.id)}))
  return {group:'Exempelgruppen',week:planningMonday(new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'}).format(new Date())),
    offset:0,me:player?people[0].id:null,people,board:practiceRace(teams,'freestyle',people,player?people[0].id:null)}
}

// Only called from the isolated practice room. The sample KM opens the
// same meet as the KM tab, and the tour follows the coach's preview date.
export function practiceNews({people,board},today=tourDay(),tour){
  const examples=[
    ['25-100-medley',7210,110,1,2],['25-50-breaststroke',3107,58,0,1],
    ['25-100-freestyle',5368,17,0,2],['50-100-backstroke',6834,0,2,1],
    ['25-200-freestyle',12635,85,3,3],['50-50-butterfly',3065,0,4,4],
  ]
  const roster=examples.map(([key,total,delta,days,place],i)=>{
    const {id,nickname,model}=people[i]
    const race={key,total,raceClass:playerCategory(model),stage:'youth',source:'KM'}
    const results=[{...race,place,source:'Sundsvall Cup',date:planningAddDays(today,-days),simulated:i===4}]
    if(delta)results.push({...race,total:total+delta,date:planningAddDays(today,-40)})
    return {id,nickname,results}
  })
  const line=key=>({'25-50-breaststroke':3119,'25-100-freestyle':5346})[key]
  const meets=[{id:'sample',title:'Simkoll Cup',venue:'Himlabadet',pool:25,meet_date:today,status:'open',entry_mode:'self'}]
  return {today,stories:clubHighlights(roster,today,line),events:clubAgenda(today,meets,{...board,week_start:planningMonday(today)},tour)}
}

export function practicePreview(player,today,tour){
  const club=practiceClub(player)
  return newsPreview(practiceNews(club,today,tour),club.me,id=>club.people.find(p=>p.id===id).model)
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
