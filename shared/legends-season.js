import { planningAddDays,planningMonday } from './weekly-planning.js'
import { lineupProblem,placement } from './legends-club.js'
import { checkKm,dressedForMeet,runMeet,seedMeet,visibleHeat } from './legends-km.js'

export const maxSeasonTeams=8
export const seasonStatuses={draft:'Utkast',active:'Pågår',finished:'Avslutad'}
export const currentRound=s=>s.rounds.findIndex(r=>!r.published)
export const seasonId=(id,i)=>'season-'+id+'-'+i
const valid=(ok,message)=>checkKm(ok,message,400)
const dateOk=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&planningAddDays(d,0)===d
const weekOff=(date,off)=>off.includes(planningMonday(date))

// One fixed slot per team. Rotate around the first slot and reverse lanes
// for the return meetings. A spare slot gives each odd team one bye per half.
export function calendar(count){
  const ring=Array.from({length:count},(_,i)=>i)
  if(count%2)ring.push(null)
  const half=[]
  for(let i=1;i<ring.length;i++){
    const pairs=[]
    for(let j=0;j<ring.length/2;j++){
      const left=ring[j],right=ring[ring.length-1-j]
      if(left!=null&&right!=null)pairs.push([left,right])
    }
    half.push(pairs)
    ring.splice(1,0,ring.pop())
  }
  return half.concat(half.map(pairs=>pairs.map(([a,b])=>[b,a])))
}

function schedule(rounds,start,interval,off){
  let date=start
  return rounds.map(r=>{
    if(r.published||r.result)return r
    while(weekOff(date,off))date=planningAddDays(date,7)
    valid(dateOk(date),'Välj ett tidigare startdatum.')
    const next={...r,date}
    date=planningAddDays(date,interval*7)
    return next
  })
}

function checkedTeams(teams,people,full){
  valid(Array.isArray(teams)&&teams.length>=2&&teams.length<=maxSeasonTeams,'Välj 2–8 lag.')
  const error=lineupProblem(teams,people,full)
  valid(!error,error)
  return teams.map(({name,color,crest,ids})=>({name:name.trim(),color,crest,ids:ids.slice()}))
}

export function seasonMembers(season,people){
  return people.filter(p=>season.club_wide===true?p.friends===true:p.group===season.group_id)
}

export function seasonSettings(input,people,off,publish){
  const {title,group_id,first_date,interval_weeks}=input||{}
  valid(typeof title==='string'&&title.trim()&&title.length<=60&&!/[\x00-\x1f]/.test(title),'Ange ett serienamn på högst 60 tecken.')
  valid(dateOk(first_date)&&[1,2,3,4].includes(interval_weeks),'Välj startdatum och antal veckor mellan omgångarna.')
  const teams=checkedTeams(input.teams,seasonMembers(input,people),publish)
  const rounds=calendar(teams.length).map(pairs=>({pairs:pairs.map(ids=>({ids}))}))
  const fixtures=schedule(rounds,first_date,interval_weeks,off)
  return {title:title.trim(),group_id,...(input.club_wide===true&&{club_wide:true}),first_date:publish?fixtures[0].date:first_date,interval_weeks,teams,looks:{},
    status:publish?'active':'draft',rounds:fixtures}
}

// A round is a single relay event with exactly one heat per duel. Keep the
// competition engine's leg times, changeovers, saved looks and replay format.
export function seasonMeet(s,index){
  const r=s.rounds[index]
  const teams=r.result?.teams||s.teams
  const stroke=index>=s.rounds.length/2?'medley':'freestyle'
  const heats=r.result?.heats||r.pairs.map(({ids},i)=>({event:0,round:'direct',number:i+1,
    entries:ids.map((id,j)=>({id,lane:2+j,seed:null}))}))
  return {id:seasonId(s.id,index),group_ids:[s.group_id],...(s.club_wide&&{club_wide:true}),title:s.title+' · Omgång '+(index+1),
    meet_date:r.date,venue:'Swim Legends',pool:25,lanes:4,format:'direct',entry_mode:'coach',
    status:r.result?'finished':'open',events:[{relay:true,distance:50,stroke,teams}],heats}
}

export function seasonReplay(s,index,people){
  const meet=seasonMeet(s,index)
  const members=seasonMembers(s,people)
  const visible=new Set(members.map(p=>p.id))
  const event=meet.events[0]
  meet.heats=meet.heats.map(h=>visibleHeat(h,event.teams,visible))
  event.teams=safeTeams(event.teams,visible)
  return {meet,people:dressedForMeet(members,{lineup:s.looks[index]}).map(({skills,friends,...person})=>person)}
}

function safeTeams(teams,visible){
  return teams.map(t=>({...t,ids:t.ids.map(id=>visible.has(id)?id:null)}))
}

// A withdrawn player cannot be identified through a past roster. Neither
// unreleased times nor the saved outfits are part of the season response.
export function seasonView(s,people,coach){
  const visible=new Set(seasonMembers(s,people).map(p=>p.id))
  const {looks,rounds,teams,...info}=s
  return {...info,teams:safeTeams(teams,visible),rounds:rounds.map(({result,...r})=>{
    if(!result)return r
    if(!coach&&!r.published)return {...r,locked:true}
    const heats=result.heats.map(h=>visibleHeat(h,result.teams,visible))
    return {...r,result:{heats,teams:safeTeams(result.teams,visible)}}
  })}
}

export const seasonConflict='Serien har ändrats. Uppdatera för att se senaste läget.'
export function seasonChange(current,body,{coach,me,people,groups,off=[],today,practice=false,random=Math.random}){
  const {action}=body
  const challenge=['km-season-challenge','km-season-accept'].includes(action)
  checkKm(challenge?!coach&&me:coach,'Åtgärden är inte tillåten.',403)
  if(current)checkKm(body.revision===current.revision,seasonConflict)
  if(['km-season-save','km-season-open'].includes(action)){
    checkKm(!current||current.status==='draft',seasonConflict)
    checkKm(groups.some(g=>g.id===body.settings?.group_id),'Välj en aktiv grupp.',403)
    return seasonSettings(body.settings,people,off,action==='km-season-open')
  }
  checkKm(current?.status==='active',seasonConflict)
  const next=currentRound(current)
  const {teams,interval_weeks}=current
  const members=seasonMembers(current,people)
  const rounds=current.rounds.slice()
  const front=rounds[next]
  if(action==='km-season-publish'){
    checkKm(front?.result&&body.round===next,seasonConflict)
    rounds[next]={...front,published:true}
    return {rounds,status:next===rounds.length-1?'finished':'active'}
  }
  checkKm(front&&!front.result,seasonConflict)
  if(action==='km-season-teams'){
    const updated=checkedTeams(body.teams,members,true)
    valid(updated.length===teams.length&&updated.every((team,i)=>team.name===teams[i].name&&
      team.crest===teams[i].crest&&team.color===teams[i].color),'Behåll lagens namn, märken och färger under säsongen.')
    return {teams:updated}
  }
  if(action==='km-season-move'){
    valid(dateOk(body.date)&&body.date>front.date,'Välj ett senare tävlingsdatum.')
    const fixtures=schedule(rounds,body.date,interval_weeks,off)
    return {rounds:fixtures,first_date:fixtures[0].date}
  }
  checkKm(!weekOff(today,off),'Gruppen har vilovecka. Fortsätt nästa vecka.')
  if(challenge){
    const mine=placement(teams,me)?.team
    const index=body.round
    const half=rounds.length/2
    valid(Number.isInteger(index)&&index>=next&&index<(next<half?half:rounds.length),'Välj en återstående duell i den här delen av serien.')
    const r=rounds[index]
    const pair=r.pairs.find(p=>p.ids.includes(mine))
    checkKm(pair&&pair.ids.includes(body.opponent)&&body.opponent!==mine,'Välj ditt eget lags motståndare.',403)
    const respond=action==='km-season-accept'
    checkKm(respond?pair.from===body.opponent&&!pair.accepted:pair.from==null,seasonConflict)
    const changed=respond?{...pair,accepted:true}:{...pair,from:mine}
    rounds[index]={...r,pairs:r.pairs.map(p=>p===pair?changed:p)}
    return {rounds}
  }
  valid(action==='km-season-run'&&body.round===next,'Välj nästa omgång.')
  checkKm(practice||front.date<=today,'Omgången kan köras tidigast på tävlingsdagen.')
  checkKm(!weekOff(front.date,off),'Omgången infaller under en vilovecka. Flytta den till ett nytt datum.')
  checkedTeams(teams,members,true)
  const event=seasonMeet(current,next)
  const seeded=seedMeet(event,members)
  const race=runMeet({...seeded,heats:event.heats},members,0,true,random)
  const looks=Object.fromEntries(Object.entries(seeded.lineup).map(([id,{look}])=>[id,{look}]))
  rounds[next]={...front,result:{teams,heats:race.heats}}
  return {rounds,looks:{...current.looks,[next]:looks}}
}

export function seasonTable(s){
  const rows=s.teams.map((team,index)=>({team,index,wins:0,draws:0,losses:0,points:0,played:0}))
  for(const round of s.rounds){
    if(!round.published)continue
    for(const heat of round.result.heats){
      const [a,b]=heat.entries
      for(const [us,them] of [[a,b],[b,a]]){
        const row=rows[us.id]
        const points=1+Math.sign(them.total-us.total)
        row[['losses','draws','wins'][points]]++
        row.points+=points
        row.played++
      }
    }
  }
  rows.sort((a,b)=>b.points-a.points||a.index-b.index)
  return rows.map(row=>({...row,place:1+rows.findIndex(r=>r.points===row.points)}))
}
