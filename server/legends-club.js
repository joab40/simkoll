import { isDeepStrictEqual } from 'node:util'
import { calendarHeats } from './legends-calendar.js'
import { randomInt, randomUUID } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { stockholmDate } from './profile-auth.js'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { validPlayerModel, wearOutfit } from '../shared/legends-player.js'
import { clubEvents, clubSplit, lineupProblem, maxAttempts, placement, relayBonus, simulateRelay } from '../shared/legends-club.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { legendsTraining } from './legends-training.js'
import { raceSkills } from '../shared/legends-km-engine.js'

const conflict='Laget har ändrats. Uppdatera Klubbrummet och försök igen.'
function check(ok,message=conflict,status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function read(response){
  if(!response.ok){
    const {code}=await response.json().catch(()=>({}))
    check(false,['42P01','42703','PGRST204','PGRST205'].includes(code)?
      'Klubbrummet behöver SQL 188. Be tränaren kontrollera installationen.':'Kunde inte nå Klubbrummet. Försök igen.',503)
  }
  return response.json()
}
const get=async path=>read(await supabaseRequest(path))
const write=async(path,method,body)=>supabaseRequest(path,{
  method,headers:{Prefer:'return=representation'},body:JSON.stringify(body),
})
const players='swim_legends_players?'
const relays='swim_legends_relays?'
const monday=()=>planningMonday(stockholmDate())

// Reuse Min utveckling without querying teammates' diaries. Only derived
// scores are stored for the race engine and never returned in the roster.
async function membership(profile,filter,body,group){
  const path=players+'profile_id=eq.'+encodeURIComponent(profile.id)+filter
  const fields='&select=club_key,club_group,club_stats,training_revision'
  const [mine]=await get(path+fields)
  check(mine,'Spelet har ändrats. Öppna Swim Legends igen.')
  const joined=mine.club_group===group
  const guard=path+'&club_key=eq.'+mine.club_key+'&club_group='+(mine.club_group?'eq.'+encodeURIComponent(mine.club_group):'is.null')
  async function change(values,extra=''){
    const saved=await read(await write(guard+extra+'&select=club_key','PATCH',values))
    check(saved.length===1)
  }
  if(body.action==='club-leave'){
    if(joined)await change({club_group:null,club_stats:null})
    return null
  }
  const joining=body.action==='club-join'
  if(joining)check(body.groupId===group,'Din träningsgrupp har ändrats. Öppna Klubbrummet igen.')
  if(!joined&&!joining){
    check(body.action==='club-open','Gå med i Klubbrummet för att tävla.',403)
    return null
  }
  if(joining || body.action==='club-open' && body.offset===0 && body.sync){
    let snapshot
    try{
      snapshot=await legendsTraining(profile.id,profile.training_group,{action:'development'},filter)
    }catch(error){
      // A temporary diary outage should not prevent racing on a saved level.
      if(joined && mine.club_stats && error.status===503)return mine.club_key
      throw error
    }
    const progress=careerProgress(snapshot.development.now)
    const {build,growth,level}=progress
    const skills=raceSkills(progress)
    const {shoulders,arms,thighs,calves}=build
    const stats={level,skills,...(body.showGrowth!==false && {build:{shoulders,arms,thighs,calves},growth})}
    if(!joined || !isDeepStrictEqual(mine.club_stats,stats)){
      await change({club_group:group,club_stats:stats},'&training_revision=eq.'+mine.training_revision)
    }
  }
  return mine.club_key
}

export async function roster(group,invited,coach,calendarOnly=false,km=false){
  const query=players+'club_group=eq.'+group+
    '&select=profile_id,club_key,club_stats,nickname,model,'+(km?'gainz:training_state->gainz,':'')+'profiles!inner(training_group)'+
    '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null&order=club_key.asc'
  const response=await analyticsRows(query)
  check(!response.truncated,'Hela gruppen kunde inte hämtas.',503)
  const rows=await read(response)
  const members=rows.filter(p=>trainingGroupId(p.profiles?.training_group)===group && (!invited||invited.includes(p.profile_id)) &&
    validPlayerModel(p.model))
  if(calendarOnly)return members.map(p=>({id:p.profile_id,training_group:p.profiles.training_group,clubKey:p.club_key}))
  return members.map(p=>{
    const {outfits,...model}=wearOutfit(p.model,km?1:2)
    const {level=1,build,growth}=p.club_stats||{}
    const person={id:p.club_key,nickname:p.nickname,model,level,build,growth,...(coach&&{profileId:p.profile_id})}
    if(km){
      person.group=group
      person.skills=p.club_stats?.skills||raceSkills(careerProgress({played:p.gainz||{}}))
    }
    return person
  }).sort((a,b)=>a.nickname.localeCompare(b.nickname,'sv'))
}

function boardView(board,people,me){
  if(!board || me && !board.published)return null
  const {revision,event,teams,published,swims}=board
  const ids=new Set(people.map(p=>p.id))
  const splits={},started=[],techniqueRevisions={}
  const visible=teams.map((team,i)=>({...team,ids:team.ids.map((key,j)=>{
    if(!key)return null
    const best=swims[key]?.reduce((winner,a)=>a.time&&(!winner||a.time<winner.time)?a:winner,null)
    // A withdrawn or reset player cannot be identified via an old lineup.
    const id=ids.has(key)?key:'absent-'+i+'-'+j
    if(best || ids.has(key)&&swims[key]?.length)started.push(id)
    if(best){
      splits[id]=best.time
      if(best.techniqueRevision)techniqueRevisions[id]=best.techniqueRevision
    }
    return id
  })}))
  return {revision,event,published,locked:Object.keys(swims).length>0,simulated:!!board.simulated,teams:visible,splits,started,
    techniqueRevisions,attempts:me?(swims[me]||[]).map(a=>a.time??null):[]}
}

async function saveBoard(path,board,changes){
  const revision=(board?.revision||0)+1
  const data={...changes,revision,updated_at:new Date().toISOString()}
  const response=board ? await write(path+'&revision=eq.'+board.revision,'PATCH',data)
    : await write(relays,'POST',data)
  if(response.status===409)return null
  return (await read(response))[0]||null
}

async function manage(path,board,people,group,week,body,version){
  const {event,teams,action}=body
  const publish=action==='club-publish'
  check(week>=monday() && body.week===week && body.revision===(board?.revision||0))
  const started=Object.keys(board?.swims||{})
  if(action==='club-substitute'){
    const {team,leg,id}=body
    const outgoing=board?.teams[team]?.ids?.[leg]
    const withdrawn=outgoing && !people.some(p=>p.id===outgoing) && !board.swims[outgoing]?.some(a=>a.time)
    check(board?.published && Number.isInteger(team) && Number.isInteger(leg) && outgoing &&
      (!started.includes(outgoing)||withdrawn) && people.some(p=>p.id===id) && !placement(board.teams,id),
      'Välj en reserv och en sträcka som ingen har startat.')
    board.teams[team].ids[leg]=id
    if(withdrawn)delete board.swims[outgoing]
    const result=await saveBoard(path,board,{teams:board.teams,swims:board.swims})
    check(result)
    return result
  }
  check(!started.length && (!board?.published||publish),'Laguppställningen är låst.')
  check((publish||action==='club-draft') && typeof event==='string' && Object.hasOwn(clubEvents,event),'Välj en gren.',400)
  const error=lineupProblem(teams,people,publish)
  check(!error,error,400)
  const clean=teams.map(({name,color,crest,ids})=>({name:name.trim(),color,crest,ids}))
  const simulated=body.simulated===true
  const swims={}
  if(publish&&simulated){
    for(const [id,time] of Object.entries(simulateRelay(clean,event,people,week)))swims[id]=[{time,...version}]
  }
  const result=await saveBoard(path,board,{group_id:group,week_start:week,published:publish,event,teams:clean,simulated,swims})
  check(result)
  return result
}

// The server owns the attempt number, challenge, bonus and result. A retry
// reuses the pending start or the same receipt. Parallel legs merge via CAS.
async function compete(path,initial,swimmer,week,body,version){
  let board=initial
  for(let tries=0;tries<5;tries++){
    check(week===monday() && body.week===week && board?.published && !board.simulated)
    const spot=placement(board.teams,swimmer.id)
    check(spot && body.leg===spot.leg && body.team===spot.team && body.event===board.event,
      'Din sträcka har ändrats. Hämta laget igen.')
    const attempts=board.swims[swimmer.id]||[]
    const last=attempts.at(-1)
    let round
    if(body.action==='club-start'){
      check(attempts.filter(a=>a.time).length===body.completed)
      if(last&&!last.time)return {board,round:last}
      check(attempts.length<maxAttempts,'Du har använt dina tre försök.')
      round={...version,token:randomUUID(),pace:randomInt(1080,1361),start:Date.now(),
        bonus:relayBonus(swimmer.level,swimmer.model.favoriteStroke,board.event,spot.leg)}
      attempts.push(round)
    }else{
      const {token,taps}=body
      check(last && last.token===token,'Försöket är inte längre aktivt. Hämta laget igen.')
      if(last.time)return {board}
      check(Array.isArray(taps)&&taps.length===3&&taps.every(ms=>Number.isSafeInteger(ms)&&ms>=0&&ms<=60000)&&
        taps.reduce((a,b)=>a+b,0)<=Date.now()-last.start+100,'Försöket kunde inte godkännas. Prova igen.',400)
      last.time=clubSplit(taps,last)
    }
    const saved=await saveBoard(path,board,{swims:{...board.swims,[swimmer.id]:attempts}})
    if(saved)return {board:saved,round}
    board=(await get(path))[0]
  }
  check(false,'Flera simmare är i mål samtidigt. Försök igen.')
}

export async function legendsClub({group,invited,profile,filter,body,calendar=true,studio}){
  const {action,offset=0}=body
  const coach=!profile
  check([-1,0,1].includes(offset) && (coach||offset!==1),'Ogiltig vecka.',400)
  check(action==='club-calendar'||(coach?['club-open','club-publish','club-draft','club-substitute'].includes(action):
    ['club-open','club-join','club-leave','club-start','club-finish'].includes(action)),'Åtgärden är inte tillåten.',403)
  const [active]=await get('training_groups?active=eq.true&id=eq.'+group+'&select=id,name')
  check(active?.id===group,'Gruppen är inte aktiv.',403)
  const week=planningAddDays(monday(),7*offset)
  const result={group:active.name,groupId:group,week,offset,calendar}
  if(action==='club-calendar'){
    check(calendar,'Tävlingskalendern är inte tilldelad ditt konto.',403)
    if(!coach){
      const [player]=await get(players+'profile_id=eq.'+encodeURIComponent(profile.id)+filter+'&select=club_key')
      check(player,'Spelet har ändrats. Öppna Swim Legends igen.')
    }
    const participants=coach?await roster(group,invited,true,true):[{...profile,clubKey:'me'}]
    return {heats:await calendarHeats(participants)}
  }
  const me=coach?null:await membership(profile,filter,body,group)
  if(!coach&&!me)return {...result,me:null}
  const path=relays+'group_id=eq.'+group+'&week_start=eq.'+week
  const [people,[current]]=await Promise.all([roster(group,invited,coach),get(path)])
  const swimmer=people.find(p=>p.id===me)
  check(coach||swimmer,'Du tillhör inte den här gruppen.',403)
  const version=studio?.technique?{techniqueRevision:studio.technique.revision}:{}
  let board=current,round
  if(coach && action!=='club-open')board=await manage(path,current,people,group,week,body,version)
  if(!coach && ['club-start','club-finish'].includes(action)){
    const race=await compete(path,current,swimmer,week,body,version)
    board=race.board
    round=race.round
  }
  return {...result,people,me,board:boardView(board,people,me),round}
}
