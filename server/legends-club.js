import { levelRules,careerRules,stageNames } from '../shared/legends-levels.js'
import { isDeepStrictEqual } from 'node:util'
import { calendarHeats } from './legends-calendar.js'
import { randomInt, randomUUID } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { inBetaGroup } from './legends-room-policy.js'
import { analyticsRows } from './analytics-rows.js'
import { stockholmDate } from './profile-auth.js'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { validPlayerModel, wearOutfit } from '../shared/legends-player.js'
import { clubEvents, clubSplit, lineupProblem, maxAttempts, placement, relayClock, simulateRelay } from '../shared/legends-club.js'
import { raceCategory, raceClasses, specialRules, strokes } from '../shared/legends-special.js'
import { careerProgress,awardCareer } from '../src/legends-graphics/development.js'
import { legendsTraining,trainingContext } from './legends-training.js'
import { raceRates,raceWeek,settleRace,socialAward,socialTerms } from '../shared/legends-competition.js'
import { strokeForLeg } from '../shared/legends-splits.js'
import { clubRecords, personalBests, refreshMs, screens } from '../shared/legends-monitor.js'
import { clubAgenda,clubHighlights,newsPreview } from '../shared/legends-news.js'
import { lookupRecord } from '../src/legends-arena/records.js'
import { aquaBests } from '../shared/legends-aqua.js'
import { meetById } from '../shared/legends-tour.js'
import { eventCode, raceSkills, sprintBase } from '../shared/legends-km-engine.js'

const conflict='Laget har ändrats. Uppdatera Klubbrummet och försök igen.'
function check(ok,message=conflict,status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
async function read(response){
  if(!response.ok){
    const {code}=await response.json().catch(()=>({}))
    check(false,['42P01','42703','PGRST204','PGRST205'].includes(code)?
      'Be tränaren kontrollera att SQL 188, 194, 197 och 202 är körda.':'Kunde inte nå Klubbrummet. Försök igen.',503)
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
async function membership(profile,filter,body,group,levels,social){
  const path=players+'profile_id=eq.'+encodeURIComponent(profile.id)+filter
  const fields='&select=club_key,club_group,club_stats,training_revision,club_live,club_test_pb,club_practice,club_duels'
  const [mine]=await get(path+fields+(social?',club_friends,club_friend_duels':''))
  check(mine,'Spelet har ändrats. Öppna Swim Legends igen.')
  const joined=mine.club_group===group
  const currentMember={key:mine.club_key,sharing:{live:!!mine.club_live,testPb:!!mine.club_test_pb,practice:!!mine.club_practice,duels:!!mine.club_duels}}
  if(social)Object.assign(currentMember.sharing,{friends:mine.club_friends===true,friendDuels:mine.club_friend_duels===true})
  if(body.action==='club-join'||body.action==='club-visibility')
    check(body.duels===undefined||typeof body.duels==='boolean','Välj synlighet.',400)
  const guard=path+'&club_key=eq.'+mine.club_key+'&club_group='+(mine.club_group?'eq.'+encodeURIComponent(mine.club_group):'is.null')
  async function change(values,extra=''){
    const saved=await read(await write(guard+extra+'&select=club_key','PATCH',values))
    check(saved.length===1)
  }
  if(body.action==='club-leave'){
    if(joined)await change({club_group:null,club_stats:null,club_activity:null,club_live:false,club_test_pb:false,club_practice:false,club_duels:false})
    return null
  }
  if(body.action==='club-visibility'){
    check(joined,'Gå med i Klubbrummet först.',403)
    check(typeof body.live==='boolean'&&typeof body.testPb==='boolean','Välj synlighet.',400)
    check(body.practice===undefined||typeof body.practice==='boolean','Välj synlighet.',400)
    const practice=body.practice??currentMember.sharing.practice
    const across={}
    if(body.friends!==undefined||body.friendDuels!==undefined){
      check(social&&typeof body.friends==='boolean'&&typeof body.friendDuels==='boolean'&&
        (!body.friendDuels||body.friends),'Kontrollera synligheten för andra grupper.',400)
      Object.assign(across,{club_friends:body.friends,club_friend_duels:body.friendDuels})
      Object.assign(currentMember.sharing,{friends:body.friends,friendDuels:body.friendDuels})
    }
    await change({...across,club_live:body.live,club_test_pb:body.testPb,...(body.practice!==undefined&&{club_practice:practice}),
      ...(body.duels!==undefined&&{club_duels:body.duels}),...(!body.live&&{club_activity:null})})
    return {...currentMember,sharing:{...currentMember.sharing,live:body.live,testPb:body.testPb,practice,duels:body.duels??currentMember.sharing.duels}}
  }
  const joining=body.action==='club-join'
  if(joining&&!joined)currentMember.sharing={live:body.live===true,testPb:body.testPb===true,practice:body.practice===true,duels:body.duels===true,
    ...(social&&{friends:false,friendDuels:false})}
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
      if(joined && mine.club_stats && error.status===503)return currentMember
      throw error
    }
    const progress=careerProgress(snapshot.development.now,{levels})
    const {build,growth,level}=progress
    const skills=raceSkills(progress)
    const {shoulders,arms,thighs,calves}=build
    const stats={level,skills,...(body.showGrowth!==false && {build:{shoulders,arms,thighs,calves},growth})}
    if(!joined || !isDeepStrictEqual(mine.club_stats,stats)){
      await change({club_group:group,club_stats:stats,...(!joined&&{club_activity:null,club_live:body.live===true,club_test_pb:body.testPb===true,
        club_practice:body.practice===true,club_duels:body.duels===true})},'&training_revision=eq.'+mine.training_revision)
    }
  }
  return currentMember
}

async function eligibleMembers(invited,filter,extra){
  const query=players+filter+
    '&select=profile_id,club_key,club_stats,nickname,model,'+extra+'profiles!inner(training_group,assistant_enabled)'+
    '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null&order=club_key.asc'
  const response=await analyticsRows(query)
  check(!response.truncated,'Hela gruppen kunde inte hämtas.',503)
  const rows=await read(response)
  const allowed=invited&&new Set(invited)
  return rows.filter(p=>(!allowed||allowed.has(p.profile_id))&&validPlayerModel(p.model))
}

export async function memberRows(group,invited,extra='',filter=''){
  const rows=await eligibleMembers(invited,'club_group=eq.'+group+filter,extra)
  return rows.filter(p=>trainingGroupId(p.profiles?.training_group)===group)
}

// ~ is outside the training group ID alphabet. Never write it to a player.
export const betaScope='~beta'

// Intersect the coach's selection with active, invited club members on each
// request. Keep profile IDs, permissions and presence server-side.
export async function betaTeam(state,invited,social){
  if(state?.betaTogether!==true||!inBetaGroup(state,state.allowed?.[0])||!invited?.length)return new Map()
  const groups=new Map((await social.groups()).map(g=>[g.id,g.name]))
  const rows=await eligibleMembers(invited,'club_key=in.('+state.allowed.join(',')+')','club_group,map_until,')
  return new Map(rows.filter(p=>state.allowed.includes(p.club_key)&&groups.has(p.club_group)&&
    trainingGroupId(p.profiles?.training_group)===p.club_group)
    .map(p=>[p.club_key,{...p,groupName:groups.get(p.club_group)||p.club_group}]))
}

// Recheck projected event data against the same career and group.
export async function teamRows(team,group,invited,extra='',filter=()=>true){
  const ids=[...team.keys()].filter(id=>filter(team.get(id)))
  if(!ids.length)return []
  const rows=extra?await eligibleMembers(invited,'club_key=in.('+ids.join(',')+')','club_group,'+extra):ids.map(id=>team.get(id))
  return rows.filter(p=>ids.includes(p.club_key)&&team.get(p.club_key).profile_id===p.profile_id&&
    team.get(p.club_key).club_group===p.club_group&&trainingGroupId(p.profiles?.training_group)===p.club_group)
    .map(p=>({...p,together:true,...(p.club_group!==group&&{otherGroup:team.get(p.club_key).groupName})}))
}

// Legacy visibility alone gives no access to duels, PBs or official teams.
export async function betaVisitors(state,me,group,invited,social,known){
  if(!invited?.length||!social||!inBetaGroup(state,me))return []
  const ids=state.allowed.filter(id=>!known.some(p=>(p.id??p.club_key)===id))
  if(!ids.length)return []
  const others=new Map((await social.groups()).filter(g=>g.id!==group).map(g=>[g.id,g.name]))
  if(!others.size)return []
  const rows=await eligibleMembers(invited,'club_key=in.('+ids.join(',')+')','club_group,')
  return rows.filter(p=>ids.includes(p.club_key)&&others.has(p.club_group)&&trainingGroupId(p.profiles?.training_group)===p.club_group)
    .map(p=>({...p,otherGroup:others.get(p.club_group)||p.club_group,club_friend_duels:false}))
}

export function clubAvatar(p){
  const {outfits,...model}=wearOutfit(p.model,2)
  const {level=1,growth}=p.club_stats||{}
  return {id:p.club_key,nickname:p.nickname,model,level,growth,...(p.otherGroup&&{otherGroup:p.otherGroup})}
}

// Only an individual beta selection can currently span multiple groups.
// Validate membership and opt-in again at use time, even on a rematch.
export async function friendRows(group,invited,social,extra='',filter=''){
  if(!social||!invited?.length)return []
  const eligible=new Map((await social.groups()).filter(g=>g.id!==group).map(g=>[g.id,g.name]))
  if(!eligible.size)return []
  const rows=await eligibleMembers(invited,'club_friends=eq.true&club_group=in.('+[...eligible.keys()].join(',')+')'+filter,
    'club_group,club_friends,club_friend_duels,'+extra)
  return rows.filter(p=>eligible.has(p.club_group)&&p.club_friends===true&&trainingGroupId(p.profiles?.training_group)===p.club_group)
    .map(p=>({...p,otherGroup:eligible.get(p.club_group)||p.club_group}))
}
export async function roster(group,invited,{coach=false,calendarOnly=false,km=false,cup=false,previewFor=null,studio,social,across=false,team,includeFriends=true}){
  const extra=km?'gainz:training_state->gainz,special:training_state->special,':''
  const members=across?(includeFriends?await friendRows(group,invited,social,extra):[]):await memberRows(group,invited,extra+(social?'club_friends,':''))
  if(across&&team){
    const known=new Set(members.map(p=>p.club_key))
    members.push(...await teamRows(team,group,invited,extra,p=>p.club_group!==group&&!known.has(p.club_key)))
  }
  if(calendarOnly)return members.map(p=>({id:p.profile_id,training_group:p.profiles.training_group,clubKey:p.club_key}))
  const levels=levelRules(studio?.levels?.value),strokeCurve=specialRules(studio?.special?.value).curve
  return members.map(p=>{
    const {outfits,...model}=wearOutfit(p.model,km?1:2)
    const {level=1,build,growth}=p.club_stats||{}
    const person={id:p.club_key,nickname:p.nickname,model,level,build,growth,...(coach&&{profileId:p.profile_id})}
    if(cup)person.noChat=p.profiles?.assistant_enabled===false
    if(social&&(coach||km))person.friends=!!team?.has(p.club_key)||includeFriends&&p.club_friends===true
    if(team?.has(p.club_key))person.together=true
    if(across)Object.assign(person,{otherGroup:p.otherGroup,group:p.club_group})
    if(km||previewFor===true||previewFor===person.id){
      const skills={...(p.club_stats?.skills||raceSkills(careerProgress({played:p.gainz||{}}))),...(p.special&&{special:p.special})}
      if(skills.special||skills.conditioning)skills.strokeCurve=strokeCurve
      if(km)Object.assign(person,{group:across?p.club_group:group,skills})
      else person.benchmarks=Object.fromEntries(strokes.map(stroke=>[stroke,sprintBase(stroke,{model:p.model,skills:{...skills,gap:careerRules(levels).gap}})]))
    }
    return person
  }).sort((a,b)=>a.nickname.localeCompare(b.nickname,'sv'))
}

// One read per eligible group and the compact records of published
// heats. No private splits, diary, test results or balances on the club route.
async function monitor({group,invited,me,coach,scope=[group],recordsFrom='',arena,full,news,preview,studio,team}){
  check(scope.includes(group),'Gruppen ingår inte i spelet.',403)
  const fields='ledger:trial_state->ledger,'+(full?'club_activity,club_live,club_test_pb,club_practice,training_revision,trial_revision,revision,':'')
  const rows=(await Promise.all(scope.map(async id=>(await memberRows(id,invited,fields)).map(p=>({...p,group:id}))))).flat()
  if(news&&team){
    const extra=await teamRows(team,group,invited,fields,p=>p.club_group!==group)
    rows.push(...extra.map(p=>({...p,group:p.club_group})))
  }
  const meetScope=news?[...new Set(rows.map(p=>p.group))]:scope
  check(coach||rows.some(p=>p.group===group&&p.club_key===me),'Gå med i Klubbrummet först.',403)
  const statuses=news?'open,seeded,racing,finished':'racing,finished'
  const extra=news?',id,title,venue,pool,entry_mode,status'+(team?',group_ids':''):''
  const now=Date.now(),today=stockholmDate()
  const [response,[relay]]=await Promise.all([
    analyticsRows('swim_legends_championships?status=in.('+statuses+')&group_ids=ov.{'+meetScope.join(',')+'}&select=records,meet_date'+extra+'&order=meet_date.desc,id'),
    news?get(relays+'group_id=eq.'+group+'&week_start=eq.'+planningMonday(today)+'&published=eq.true&select=week_start,event,published,simulated'):[],
  ])
  check(!response.truncated,'Alla KM kunde inte hämtas.',503)
  const meets=await read(response)
  const bests={}
  const people=rows.map(p=>{
    const results=[],eligible=[],byClass={}
    function add(row,played){
      if(!news)results.push(row)
      // Legacy beta results have no verified play date. Keep them in the
      // career and preliminary list only, even for future-dated meets.
      if(row.date<=today&&(!recordsFrom||row.date>=recordsFrom&&played>=recordsFrom&&played<=today)){
        if(news&&played>today)return
        eligible.push(row)
        if(news)return
        const category=raceCategory(row.raceClass)
        if(category){
          (byClass[category]??=[]).push(row)
          if(row.stage)(byClass[category+'-'+row.stage]??=[]).push(row)
        }
      }
    }
    for(const {records,meet_date,status,title} of meets){
      if(news&&status!=='racing'&&status!=='finished')continue
      for(const [key,swims] of Object.entries(records||{})){
        const score=swims[p.club_key]
        if(score?.best)add({key,...(score.stage&&{stage:score.stage}),...(score.raceClass&&{raceClass:score.raceClass}),total:score.best,date:meet_date,source:news&&title?title:'KM'},score.played)
      }
    }
    for(const [id,awards] of Object.entries(p.ledger||{})){
      const meet=meetById(id)
      if(meet)for(const r of awards)add({...(r.stage&&{stage:r.stage}),...(r.raceClass&&{raceClass:r.raceClass}),key:meet.pool+'-'+eventCode(r),
        total:r.total,date:r.played||meet.start,source:meet.name,...(news&&{place:r.place,seniorStart:r.seniorStart}),...(r.simulated&&{simulated:true})},r.played)
    }
    if(news)return {id:p.club_key,nickname:p.nickname,results:eligible}
    // The rollout date affects club honours only. The coach can still
    // see a career PB that predates the club's official record list.
    const visible=full||p.group===group||team?.has(p.club_key)
    const base={nickname:visible?p.nickname:'Simmare i en annan grupp',
      byClass,eligible:personalBests(eligible)}
    if(!arena&&visible){
      base.aqua=aquaBests(eligible)
      if(p.club_key===me)base.mine=true
    }
    // Only the coach or the athlete can request that athlete's previous
    // public race PB. Never send test swims or other players' private data.
    if(arena&&(coach||p.club_key===me)){
      const previous=personalBests(results.filter(r=>r.date<arena.before)).find(r=>r.key===arena.key)
      if(previous)bests[p.club_key]=previous.total
    }
    if(!full)return base
    const {screen,at}=p.club_activity||{}
    const active=p.club_live&&Object.hasOwn(screens,screen)&&at<=now&&now-at<refreshMs*2.5
    const {outfits,...model}=wearOutfit(p.model,2)
    const {growth,build,level}=p.club_stats||{}
    return {...base,group:p.group,results:personalBests(results),model,build,growth,level,id:p.club_key,profileId:p.profile_id,
      revision:p.revision,trainingRevision:p.training_revision,trialRevision:p.trial_revision,
      activity:active?screen:null,testPb:!!p.club_test_pb,sharesPractice:!!p.club_practice}
  })
  if(news){
    const line=(key,category,level)=>lookupRecord(key,category,level,studio?.records?.value)?.total
    const feed={today,recordsFrom,stories:clubHighlights(people,today,line),events:clubAgenda(today,team?meets.filter(m=>m.group_ids?.includes(group)):meets,relay,studio?.tour?.value)}
    return preview?newsPreview(feed,me,id=>rows.find(p=>p.club_key===id).model):feed
  }
  const records=clubRecords(people.map(p=>({nickname:p.nickname,results:p.eligible})))
  if(arena)return {bests,club:records.find(r=>r.key===arena.key)?.total,recordsFrom}
  const classRecords={}
  for(const id of Object.keys(raceClasses).flatMap(id=>[id,...Object.keys(stageNames).map(s=>id+'-'+s)])){
    const list=clubRecords(people.map(p=>({nickname:p.nickname,results:personalBests(p.byClass[id]||[])})))
    if(list.length)classRecords[id]=list
  }
  return {recordsFrom,records,...(Object.keys(classRecords).length&&{classRecords}),
    ...(full?{people:people.map(({eligible,byClass,...p})=>p)}:
      {aquaSwimmers:people.filter(p=>p.aqua?.length).map(({nickname,aqua,mine})=>({nickname,aqua,...(mine&&{mine})}))})}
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
  return {revision,event,published,...(board.club_wide&&{wide:true}),locked:Object.keys(swims).length>0,simulated:!!board.simulated,teams:visible,splits,started,
    techniqueRevisions,attempts:me?(swims[me]||[]).map(a=>a.time??null):[]}
}

async function saveBoard(path,board,changes){
  const revision=(board?.revision||0)+1
  const data={...changes,revision,updated_at:new Date().toISOString()}
  const response=board ? await write(path+'&revision=eq.'+board.revision,'PATCH',data)
    : await write(relays,'POST',data)
  if(response.status===409){
    const {message}=await response.json().catch(()=>({}))
    check(message!=='legends_week_taken','En simmare är redan med i en annan publicerad lagkapp den veckan. Kontrollera lagen.')
    return null
  }
  return (await read(response))[0]||null
}

async function manage(path,board,people,group,week,body,version,wide){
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
  const result=await saveBoard(path,board,{group_id:group,week_start:week,published:publish,event,teams:clean,simulated,swims,
    ...(wide!==undefined&&{club_wide:wide})})
  check(result)
  return result
}

// The server owns the attempt number, challenge, bonus and result. A retry
// reuses the pending start or the same receipt. Parallel legs merge via CAS.
async function compete(path,initial,swimmer,week,body,version,studio){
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
      const legacy=Object.values(board.swims).some(list=>list.length&&list[0].benchmark==null)
      round={...version,token:randomUUID(),pace:randomInt(1080,1361),start:Date.now(),
        reward:socialTerms('relay',stockholmDate(),studio?.tour?.value),
        rates:raceRates(swimmer.model.favoriteStroke,studio?.special?.value),
        ...relayClock(swimmer,board.event,spot.leg,legacy)}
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

// Team times and player wallets live on separate rows. Only a committed
// personal split can earn a reward. Recover an interrupted finish on open,
// and save its private receipt with the wallet under one revision guard.
async function relayRewards({profile,filter,group,me,week,board,studio,body}){
  const spot=placement(board.teams,me)
  if(!spot)return {}
  const path=players+'profile_id=eq.'+encodeURIComponent(profile.id)+filter+'&club_key=eq.'+me+'&club_group=eq.'+group
  const attempts=(board.swims[me]||[]).filter(a=>a.time&&a.reward)
  const event={stroke:strokeForLeg(board.event,spot.leg),distance:25}
  const today=stockholmDate()
  for(let tries=0;tries<3;tries++){
    const [player]=await get(path+'&select=training_state,training_revision,training_since,balance_cutover,ledger:trial_state->ledger')
    check(player)
    const {training_state:stored,training_revision:revision,ledger}=player
    const paid=stored.clubReceipts?.week===week?{...stored.clubReceipts.paid}:{}
    let next=stored,changed=false
    for(const attempt of attempts){
      if(paid[attempt.token])continue
      const award=socialAward(attempt.reward,event,ledger,next.socialStarts)
      next=settleRace(next,{gainz:next.gainz},award,25,attempt.rates,award)
      paid[attempt.token]=award
      changed=true
    }
    if(changed){
      if(next!==stored){
        const {training}=await trainingContext(profile.id,group,player,{today,cumulative:true,coins:false})
        next=awardCareer(next,training,levelRules(studio?.levels?.value),revision)
      }
      const rows=await read(await write(path+'&training_revision=eq.'+revision+'&select=training_revision','PATCH',{
        training_state:{...next,clubReceipts:{week,paid}},training_revision:revision+1,updated_at:new Date().toISOString(),
      }))
      if(!rows.length)continue
    }
    return {raceWeek:raceWeek(ledger,today,studio?.tour?.value,next.socialStarts),
      ...(body.action==='club-finish'&&{award:paid[body.token]})}
  }
  check(false,'Din tid är sparad. Öppna Klubbrummet igen för att hämta belöningen.')
}

export async function legendsClub({group,invited,profile,filter,body,calendar=true,studio,scope,social,readOnly=false}){
  const {action,offset=0}=body
  const coach=!profile
  check([-1,0,1].includes(offset) && (coach||offset!==1),'Ogiltig vecka.',400)
  check(['club-calendar','club-records','club-news'].includes(action)||(coach?['club-monitor','club-open','club-publish','club-draft','club-substitute'].includes(action):
    ['club-open','club-join','club-leave','club-start','club-finish','club-visibility','club-pulse'].includes(action)),'Åtgärden är inte tillåten.',403)
  if(action==='club-pulse'){
    check(typeof body.screen==='string'&&Object.hasOwn(screens,body.screen),'Okänd spelvy.',400)
    const path=players+'profile_id=eq.'+encodeURIComponent(profile.id)+filter+'&club_group=eq.'+group+'&club_live=eq.true'
    const response=await supabaseRequest(path,{method:'PATCH',body:JSON.stringify({club_activity:{screen:body.screen,at:Date.now()}})})
    check(response.ok,'Kunde inte uppdatera spelstatus.',503)
    return {ok:true}
  }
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
    const participants=coach?await roster(group,invited,{coach,calendarOnly:true}):[{...profile,clubKey:'me'}]
    return {heats:await calendarHeats(participants)}
  }
  const member=coach?null:await membership(profile,filter,body,group,levelRules(studio?.levels?.value),social)
  const me=member?.key??null
  if(member)result.sharing=member.sharing
  const news=action==='club-news'
  const actor=coach?'coach':me
  const pilot=actor&&action!=='club-monitor'?await social?.team?.(actor):null
  const hosts=pilot&&new Set([...pilot.values()].map(p=>p.club_group))
  const team=hosts?.has(group)?pilot:null
  if(team)result.betaTogether=true
  if(news||action==='club-records'||action==='club-monitor'){
    const arena=action==='club-records'&&body.arena
    if(arena)check(typeof arena.key==='string'&&typeof arena.before==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(arena.before),'Kontrollera grenen och tävlingsdatumet.',400)
    return monitor({group,invited,me,coach,team:coach?null:team,scope:news?[group]:scope,arena,full:action==='club-monitor',
      news,preview:body.preview===true,studio,recordsFrom:studio?.tour?.value.recordsFrom})
  }
  if(!coach&&!me)return {...result,me:null}
  const boardPath=host=>relays+'group_id=eq.'+host+'&week_start=eq.'+week
  const previewFor=coach||(action==='club-start'?me:null)
  const includeFriends=coach||!!member.sharing.friends
  const across=social&&(includeFriends||team)
  // Look up an assigned visitor's lane on the host board, never by a
  // caller-supplied group. The member's wallet stays in their home group.
  async function findBoard(){
    if(!coach&&across&&invited?.length){
      const ids=(await social.groups()).map(g=>g.id).filter(id=>id!==group&&(includeFriends||hosts?.has(id)))
      if(ids.length){
        const assigned=encodeURIComponent(JSON.stringify([{ids:[me]}]))
        const [away]=await get(relays+'group_id=in.('+ids.join(',')+')&week_start=eq.'+week+
          '&published=eq.true&club_wide=eq.true&teams=cs.'+assigned)
        if(away?.published&&away.club_wide&&ids.includes(away.group_id)&&placement(away.teams,me))return away
      }
    }
    const [home]=await get(boardPath(group))
    if(!home?.club_wide||across)return home
  }
  const [local,visitors,current]=await Promise.all([
    roster(group,invited,{coach,previewFor,studio,social:coach&&social,team,includeFriends}),
    across?roster(group,invited,{coach,previewFor:coach,studio,social,across:true,team,includeFriends}):[],
    findBoard(),
  ])
  const path=boardPath(current?.group_id||group)
  const people=local.concat(visitors)
  const swimmer=local.find(p=>p.id===me)
  if(coach&&social)result.canMix=true
  if(current?.club_wide)result.host=(await social.groups()).find(g=>g.id===current.group_id)?.name||active.name
  check(coach||swimmer,'Du tillhör inte den här gruppen.',403)
  const version=studio?.technique?{techniqueRevision:studio.technique.revision}:{}
  let board=current,round
  if(coach && action!=='club-open'){
    const wide=action==='club-substitute'?current?.club_wide===true:body.wide===true
    check(!wide||social,'Kör SQL 215 för blandade lag.',503)
    const eligible=wide?people.filter(p=>p.friends):local
    board=await manage(path,current,eligible,group,week,body,version,social?wide:undefined)
    if(board.club_wide)result.host=active.name
    else delete result.host
  }
  if(!coach && ['club-start','club-finish'].includes(action)){
    const race=await compete(path,current,swimmer,week,body,version,studio)
    board=race.board
    round=race.round
    delete swimmer.benchmarks
  }
  if(!readOnly&&!coach&&offset===0&&board?.published&&!board.simulated&&['club-open','club-join','club-start','club-finish'].includes(action))
    Object.assign(result,await relayRewards({profile,filter,group,me,week,board,studio,body}))
  const lineup=board?.club_wide?(coach?people.filter(p=>p.friends):people):local
  return {...result,people,me,board:boardView(board,lineup,me),round}
}
