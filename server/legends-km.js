import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { stockholmDate } from './profile-auth.js'
import { relayHistory } from './legends-relay-history.js'
import { norrlandCup } from './legends-cup.js'
import { seasons } from './legends-season.js'
import { roster } from './legends-club.js'
import { moduleAllowsGroup,trainingGroupId } from '../shared/club-modules.js'
import { levelRules } from '../shared/legends-levels.js'
import { checkKm,dressedForMeet,kmSettings,mergeRecords,personalEntry,runMeet,seedMeet,visibleHeat } from '../shared/legends-km.js'

const table='swim_legends_championships?'
const summary='id,title,venue,meet_date,pool,lanes,format,entry_mode,status,revision,group_ids'
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
async function rows(response){
  if(!response.ok){
    const error=await response.json().catch(()=>({}))
    checkKm(false,['42P01','PGRST205','42703','PGRST204'].includes(error?.code)?
      'Tävlingscentralen behöver SQL 189.':'Tävlingscentralen kunde inte nås. Försök igen.',503)
  }
  checkKm(!response.truncated,'Alla tävlingar kunde inte hämtas.',503)
  return response.json()
}
const read=async query=>rows(await analyticsRows(query))
export async function coachGroups(setting,betaGroupId,invited){
  if(!betaGroupId&&!invited.length)return []
  const active=await read('training_groups?active=eq.true&select=id,name&order=id')
  const candidates=new Set()
  if(betaGroupId)candidates.add(betaGroupId)
  else for(let i=0;i<invited.length;i+=75){
    const list=await read('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&terms_accepted_at=not.is.null'+
      '&id=in.('+invited.slice(i,i+75).join(',')+')&select=training_group&order=id')
    for(const row of list)candidates.add(trainingGroupId(row.training_group))
  }
  return active.filter(g=>trainingGroupId(g.id)===g.id&&candidates.has(g.id)&&moduleAllowsGroup(setting,g.id))
}

// Use the caller's authorised roster. Keep the lane and its time anonymous
// when a swimmer leaves or stops sharing with other groups.
function visible(meet,people,coach){
  const {records,lineup,updated_at,published_revision,...view}=meet
  if(coach)return view
  const allowed=new Set(people.map(p=>p.id))
  const aliases=new Map()
  function name(id){
    if(allowed.has(id))return id
    if(!aliases.has(id))aliases.set(id,'hidden-'+aliases.size)
    return aliases.get(id)
  }
  view.events=meet.events.map(e=>e.relay?
    {...e,teams:e.teams.map(t=>({...t,ids:t.ids.map(name)}))}:{...e,ids:e.ids.map(name)})
  view.heats=meet.heats.map(h=>{
    const event=meet.events[h.event]
    return visibleHeat(h,event.relay?event.teams:null,allowed,name)
  })
  return view
}

async function commit(current,values,retry=false){
  // Persist the entire transition (including qualifying finalists and PBs)
  // in one conditional write. A stale browser cannot reroll an official heat.
  const path=current?'id=eq.'+current.id+'&revision=eq.'+current.revision:''
  const result=await supabaseRequest(table+path,{
    method:current?'PATCH':'POST',headers:{Prefer:'return=representation'},
    body:JSON.stringify({...values,revision:(current?.revision||0)+1,updated_at:new Date().toISOString()}),
  })
  checkKm(result.status!==409)
  const [next]=await rows(result)
  checkKm(next||retry)
  return next
}

// Different swimmers can submit the same version of a published programme.
// Merge only the caller's choices. Never carry them into a new publication
// or overwrite changes to that swimmer's own entries from another device.
async function enter(current,body,me,load){
  for(let attempt=0;attempt<4;attempt++){
    if(current.revision!==body.revision){
      const previous=current.events.flatMap((e,i)=>!e.relay&&e.ids.includes(me)?[i]:[])
      checkKm(Number.isInteger(body.revision)&&body.revision>=current.published_revision&&body.revision<current.revision&&
        Array.isArray(body.previous)&&previous.length===body.previous.length&&previous.every((value,i)=>value===body.previous[i]))
    }
    const {events}=personalEntry(current,me,body.choices)
    const saved=await commit(current,{events},attempt<3)
    if(saved)return saved
    current=await load()
  }
}

// Both the KM editor and a new season can start with the latest published
// weekly lineups. Only include teams still eligible in that same group.
async function latestTeams(scope,people,social){
  const members=new Map(people.map(p=>[p.id,p]))
  const boards=await read('swim_legends_relays?group_id=in.('+scope.join(',')+')&published=eq.true&select=group_id,teams'+
    (social?',club_wide':'')+'&order=week_start.desc,group_id')
  const seen=new Set()
  const teams=[]
  for(const row of boards){
    if(seen.has(row.group_id))continue
    seen.add(row.group_id)
    teams.push(...row.teams.filter(t=>t.ids.every(id=>row.club_wide?members.get(id)?.friends:members.get(id)?.group===row.group_id)))
  }
  return teams
}

export async function championships({setting,betaGroupId,invited,body,profile,filter,group,studio,social}){
  const coach=!profile
  const {action,id}=body
  const series=action.startsWith('km-season-')||action==='km-get'&&typeof id==='string'&&id.startsWith('season-')
  const cup=!coach&&action.startsWith('km-cup-')
  const viewing=cup||series||['km-list','km-get','km-history'].includes(action)
  checkKm(viewing||(coach?['km-save','km-publish','km-reopen','km-seed','km-race','km-delete','km-goal'].includes(action):action==='km-enter'),
    'Åtgärden är inte tillåten.',403)
  let groups=coach?await coachGroups(setting,betaGroupId,invited):[{id:group}]
  const scope=groups.map(g=>g.id)
  if(!scope.length){
    checkKm(action==='km-list'||action==='km-season-list','Välj en aktiv betagrupp.',403)
    return {groups,people:[],meets:[],seasons:[]}
  }
  const audience=betaGroupId?null:invited
  const [rosters,[mine]]=await Promise.all([
    Promise.all(scope.map(g=>roster(g,audience,{coach,km:true,cup,studio,social}))),
    coach?[]:supabaseRequest('swim_legends_players?profile_id=eq.'+profile.id+filter+'&club_group=eq.'+group+'&select=club_key').then(rows),
  ])
  const people=rosters.flat()
  let me=null,across=false
  if(!coach){
    me=mine?.club_key
    const mineOnRoster=people.find(p=>p.id===me)
    checkKm(me&&mineOnRoster,'Gå med i Klubbrummet för att se tävlingar.',403)
  }
  const team=await social?.team?.(coach?'coach':me)
  const includeFriends=coach||people.some(p=>p.id===me&&p.friends)
  if(team&&!cup)for(const p of people){
    p.friends=team.has(p.id)||includeFriends&&p.friends
    if(coach&&team.has(p.id))p.together=true
  }
  if(!coach&&social&&(includeFriends||team)){
    across=true
    const hosts=team&&new Set([...team.values()].map(p=>p.club_group))
    groups=(await social.groups()).filter(g=>includeFriends||hosts?.has(g.id))
    checkKm(groups.some(g=>g.id===group),'Gruppen har ändrats.',403)
    people.push(...await roster(group,audience,{km:true,cup,studio,social,across:true,team,includeFriends}))
  }
  if(cup)return norrlandCup({body,me,studio,social,people:people.map(p=>({...p,
    beta:!!team?.has(p.id),shared:includeFriends&&!!p.friends&&!p.together}))})
  // A visitor can only see club-wide series/weekly relays. KM continues to
  // require explicit inclusion of the viewer's own group in the published meet.
  const relayScope=groups.map(g=>g.id)
  const visibility=coach||!social?'':across?'&or=(club_wide.eq.true,group_id.eq.'+group+')':'&club_wide=eq.false'
  const weekly=()=>latestTeams(scope,people,social)
  if(series)return seasons({studio,body,groups,people,me,coach,read,latestTeams:weekly,social,visibility})
  const data={groups,me,people:people.map(({skills,friends,...person})=>person)}
  const allowed=coach?'group_ids=cd.{'+scope.join(',')+'}':'group_ids=cs.{'+group+'}&status=neq.draft'
  if(action==='km-history'||action==='km-goal'){
    return relayHistory({scope:relayScope,people,me,coach,body,read,allowed,social,visibility})
  }
  if(action==='km-list'){
    const meets=await read(table+allowed+'&select='+summary+'&order=meet_date.desc,id')
    const teams=coach?await weekly():[]
    return {...data,meets,teams}
  }
  const creating=id==null&&['km-save','km-publish'].includes(action)
  async function load(){
    checkKm(typeof id==='string'&&uuid.test(id),'Välj en tävling.',400)
    const [current]=await rows(await supabaseRequest(table+allowed+'&id=eq.'+id+'&select=*'))
    checkKm(current&&(!coach||current.group_ids.every(g=>scope.includes(g)))&&(coach||current.status!=='draft'&&current.group_ids.includes(group)),
      'Tävlingen är inte tillgänglig.',404)
    return current
  }
  function present(meet){
    const members=meet.status==='draft'?data.people:data.people.filter(p=>meet.group_ids.includes(p.group))
    return {...data,people:dressedForMeet(members,meet),meet:visible(meet,members,coach)}
  }
  const current=creating?null:await load()
  if(current){
    if(action==='km-get')return present(current)
    if(action==='km-enter')return present(await enter(current,body,me,load))
    checkKm(current.revision===body.revision)
  }
  let values
  switch(action){
    case 'km-save':
    case 'km-publish':
      checkKm(!current||current.status==='draft')
      values=kmSettings(body.settings,scope,people,action==='km-publish')
      if(action==='km-publish')values.published_revision=(current?.revision||0)+1
      break
    case 'km-reopen':
      checkKm(['open','seeded'].includes(current.status)&&!current.heats.some(h=>h.done))
      values={status:'draft',heats:[],lineup:{}}
      break
    case 'km-delete':{
      checkKm(current.status==='draft')
      const result=await rows(await supabaseRequest(table+'id=eq.'+id+'&revision=eq.'+current.revision+'&status=eq.draft',{
        method:'DELETE',headers:{Prefer:'return=representation'},
      }))
      checkKm(result.length===1)
      return {deleted:true}
    }
    case 'km-seed':{
      const history=await read(table+allowed+'&status=in.(finished,racing)&id=neq.'+id+'&select=records&order=id')
      const next=seedMeet(current,people.filter(p=>current.group_ids.includes(p.group)),mergeRecords(history),levelRules(studio?.levels?.value))
      values={status:next.status,lineup:next.lineup,heats:next.heats}
      break
    }
    case 'km-race':{
      const next=runMeet(current,people.filter(p=>current.group_ids.includes(p.group)),body.index,body.all===true)
      if(studio?.technique)next.heats.forEach((heat,i)=>{
        if(heat.done&&!current.heats[i]?.done)heat.techniqueRevision=studio.technique.revision
      })
      // A scheduled date alone cannot distinguish simulations run in beta.
      // Keep the day of the best heat, including across qualifying and finals.
      const today=stockholmDate()
      for(const [key,swims] of Object.entries(next.records)){
        for(const [member,score] of Object.entries(swims)){
          const previous=current.records[key]?.[member]
          if(previous===score)continue
          if(!previous||score.best<previous.best)score.played=today
          else if(previous.played)score.played=previous.played
        }
      }
      values={status:next.status,heats:next.heats,records:next.records}
      break
    }
    default:checkKm(false,'Okänd åtgärd.',400)
  }
  const next=await commit(current,values)
  return present(next)
}
