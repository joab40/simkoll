import { analyticsRows } from './analytics-rows.js'
import { stockholmDate } from './profile-auth.js'
import { requireModule } from './club-modules.js'
import { raceName,tempusRaceTime } from '../shared/qualifications.js'
import { racePool } from '../shared/flight-record.js'
import { isTimeDate,parseTrainingTime,formatTrainingTime } from '../shared/swim-times.js'
import { eventsByKey } from '../shared/legends-monitor.js'
import { eventLabel } from '../shared/legends-km-engine.js'
import { meetById } from '../shared/legends-tour.js'
import { cupClasses,cupEvents } from '../shared/legends-norrland.js'
import { exchanges } from '../shared/legends-cup.js'
import { competitions } from './legends-duels.js'
import { championships } from './legends-km.js'
import { legendsClub } from './legends-club.js'
import { supabaseRequest } from './supabase.js'

const newest=(a,b)=>b.date.localeCompare(a.date)
const valid=time=>Number.isSafeInteger(time)&&time>0
const unavailable=()=>Object.assign(new Error('Kunde inte läsa hela resultatlistan. Försök igen.'),{status:503})

// A projection of the current records, never a second copy in chat storage.
function records(rows){
  const best=new Map()
  for(const row of rows){
    if(!valid(row.total))continue
    const key=row.event+'|'+row.pool
    const old=best.get(key)
    if(!old||row.total<old.total||row.total===old.total&&row.date&&(row.date<old.date||!old.date))best.set(key,row)
  }
  return [...best.values()].sort(newest)
}

async function realRecords({profile,competition}){
  requireModule('competition',competition,profile.training_group)
  const response=await analyticsRows('competition_results?profile_id=eq.'+profile.id+
    '&select=event,pool,result_date,result_year,swim_time,result_time,source&order=result_date.desc.nullslast,id.asc')
  if(!response.ok||response.truncated)throw unavailable()
  const today=stockholmDate()
  const rows=[]
  for(const result of await response.json()){
    const event=raceName(result.event),pool=racePool(result.pool)
    const manual=result.source==='manual'
    const date=result.result_date||String(result.result_year||'')
    if(!event||event.includes('×')||!pool||date>today||result.result_date&&!isTimeDate(date)||
      /^(?:dsq|dns|dnf|dq|disk)/i.test(result.swim_time?.trim()||''))continue
    const total=manual?(result.result_time==null?parseTrainingTime(result.swim_time):Number(result.result_time)):tempusRaceTime(result)
    rows.push({event,pool,total,date,source:manual?'Manuellt registrerat':'Tempus'})
  }
  return records(rows)
}

async function gameResults({profile,filter},player){
  const res=await supabaseRequest('swim_legends_players?profile_id=eq.'+profile.id+filter+
    '&select=club_key,tests:trial_state->tests,tour:trial_state->tourBook&limit=1')
  if(!res.ok)throw unavailable()
  const [state]=await res.json()
  if(!state||state.club_key!==player.club_key)throw unavailable()
  const km=state.club_key?await competitions(state.club_key):{}
  const best=[],races=[]
  for(const [key,course] of Object.entries(eventsByKey)){
    const event=eventLabel(course),pool=course.pool
    for(const [entry,source] of [[km[key],'KM'],[state.tour?.[key],'Sverigetouren'],[state.tests?.[key],'Testlopp']]){
      if(!entry)continue
      const summary=row=>({event,pool,total:row.total,date:row.date,source:meetById(row.meetId)?.name||source,
        ...(row.simulated&&{simulated:true}),...(row.award?.place&&{place:row.award.place})})
      if(entry.best&&isTimeDate(entry.best.date))best.push(summary(entry.best))
      if(source!=='Testlopp')for(const row of entry.recent?.length?entry.recent:[entry.best]){
        if(valid(row?.total)&&isTimeDate(row.date))races.push(summary(row))
      }
    }
  }
  return {best:records(best),races}
}

// Reuse the game's live visibility and membership checks, including for
// historical races. Never expose a raw roster, club key, split or replay.
export function teamMemories(cup,weekly){
  const teams=[],races=[]
  function add(data,ids,name,source,details){
    if(!ids.includes(data.me))return
    const names=new Map(data.people.map(p=>[p.id,p.nickname]))
    teams.push({name,source,peers:ids.filter(id=>id&&id!==data.me).map(id=>names.get(id)).filter(Boolean),...details})
  }
  for(const team of cup.teams){
    if(!team.members.includes(cup.me))continue
    const records=Object.entries(cupEvents).flatMap(([stroke,label])=>{
      const time=team.stats?.[stroke]?.best
      return valid(time)?[label+' '+formatTrainingTime(time)]:[]
    })
    add(cup,team.members,team.name,'Norrlandscupen · '+cupClasses[team.category],{
      records,exchange:formatTrainingTime(team.stats?exchanges(team).time:60),
    })
    for(const race of team.results){
      if(!race.ids.includes(cup.me)||!valid(race.total)||!isTimeDate(race.date))continue
      races.push({source:'Norrlandscupen',team:team.name,event:'4 × 100 m '+cupEvents[race.stroke].toLowerCase(),
        pool:25,date:race.date,total:race.total,opponent:race.ghost.name,
        ...(race.spirit?.gain&&{boost:(race.ids[race.spirit.leg]===cup.me?'Jag':'En lagkamrat')+
          ' fick extra fart av lagkänslan. Vi vann '+(race.spirit.gain/100).toFixed(2).replace('.',',')+' s!'}),
        result:race.total<race.ghost.total?'Seger':race.total===race.ghost.total?'Oavgjort':'Förlust',
        ...(race.medal&&{medal:race.medal})})
    }
  }
  for(const team of weekly?.board?.teams||[])add(weekly,team.ids,team.name,'Veckans lagkapp')
  return {teams,races}
}

async function clubResults(context,player,includeWeek){
  if(!context.group||!player.club_key||player.club_group!==context.group)return {teams:[],races:[]}
  const [cup,weekly]=await Promise.all([
    championships({...context,body:{action:'km-cup-list'}}),
    includeWeek&&legendsClub({...context,invited:context.betaGroupId?null:context.invited,body:{action:'club-open'},readOnly:true}),
  ])
  if(cup.me!==player.club_key||weekly&&weekly.me!==player.club_key)throw unavailable()
  return teamMemories(cup,weekly)
}

export async function careerMemory(context,player,topic){
  if(topic==='real')return {real:await realRecords(context)}
  if(topic==='game')return {game:(await gameResults(context,player)).best}
  if(topic==='teams')return {teams:(await clubResults(context,player,true)).teams}
  if(topic==='races'){
    const [game,club]=await Promise.all([gameResults(context,player),clubResults(context,player,false)])
    return {races:[...club.races,...game.races].sort(newest).slice(0,20)}
  }
  throw Object.assign(new Error('Välj en del av minnet.'),{status:400})
}

const strokes=[
  [/bröst|breaststroke|\bbr\b/,'bröstsim'],[/frisim|fritt|crawl|freestyle|\bfr\b/,'frisim'],
  [/rygg|backstroke|\bry\b/,'ryggsim'],[/fjäril|butterfly|\bfj\b/,'fjärilsim'],[/medley/,'medley'],
]
function selectRows(rows,text){
  const course=/(25|50)\s*(?:(?:meter|m)[ -]?)?(?:s?bassäng|bana)/u
  const pool=/kortbana/.test(text)?25:/långbana/.test(text)?50:Number(text.match(course)?.[1])
  const distance=text.replace(course,'').replace(/4\s*[x×]/,'').match(/\b(25|50|100|200|400|800|1500)(?!\d)/)?.[1]
  const stroke=strokes.find(([regex])=>regex.test(text))?.[1]
  return rows.filter(r=>(!pool||r.pool===pool)&&(!distance||r.event.replace(/^4 × /,'').startsWith(distance+' m '))&&
    (!stroke||r.event.endsWith(stroke))&&(!/4\s*[x×]|lagkapp/.test(text)||r.team))
}

const label=r=>r.event+' i '+r.pool+' m-bassäng'
const clock=r=>formatTrainingTime(r.total)+(r.simulated?' (simulerat)':'')
function personal(rows,real){
  const who=real?'Ditt PB i Simkoll':'Mitt spel-PB'
  if(!rows.length)return real?'Jag hittar inget registrerat tävlings-PB för dig där.':'Jag har inget spel-PB där än. Ska vi prova ett testlopp?'
  return who+' · '+rows.slice(0,3).map(r=>label(r)+' — '+clock(r)+' ('+r.source+(r.date?', '+r.date:'')+')').join(' · ')+
    (rows.length>3?'. Fler tider finns i Mitt minne → PB.':'.')
}

export async function careerAnswer(question,topic,speakers,read){
  const reply=avatar=>({local:true,reply:{avatar}})
  if(!speakers.includes('avatar'))return {local:true,reply:{coach:'Välj Avataren för att fråga om lag, tävlingar och PB.'}}
  const text=question.toLowerCase()
  if(topic==='teams'){
    const {teams}=await read('teams')
    const cup=/norrland|växling|växlar vi|lag-pb|rekord|\bpb\b/.test(text)
    const matching=teams.filter(t=>cup?!!t.records:/veckans/.test(text)?!t.records:true)
    if(cup&&!matching.length)return reply('Jag är inte med i något lag i Norrlandscupen än. Ska vi bilda ett?')
    return reply(matching.map(t=>'Jag simmar för '+t.name+' ('+t.source+').'+
      (t.peers.length?' Mina lagkamrater är '+t.peers.join(', ')+'.':'')+
      (t.records&&cup?' Vi växlar på '+t.exchange+' s.'+(t.records.length?' Lag-PB · '+t.records.join(' · ')+'.':' Vi har inget lag-PB än.'):'')).join(' ')||
      'Jag har inget synligt lag i Norrlandscupen eller veckans lagkapp än. Ska vi bygga ett lag i Klubbrummet?')
  }
  if(topic==='races'){
    const {races}=await read('races')
    const rival=text.match(/\bmot\s+(?:sk\s+)?([\p{L}\d-]+)/u)?.[1]
    const race=selectRows(races,text).filter(r=>!rival||r.opponent?.toLowerCase().replace(/^sk /,'').startsWith(rival))
      .filter(r=>!/lagkänsl/.test(text)||r.boost)
      .find(r=>/norrlandscup/.test(text)?r.team:/\bkm\b/.test(text)?r.source==='KM':
      /sverigetour/.test(text)?!r.team&&r.source!=='KM':true)
    if(!race)return reply('Jag hittar inget sådant lopp bland mina sparade tävlingar än.')
    const story=race.team?'Jag simmade med '+race.team+' mot '+race.opponent+'. '+race.result+' · lagtid ':
      'Jag simmade på '
    return reply(race.source+' · '+race.date+' · '+label(race)+'. '+story+clock(race)+
      (race.place?' · plats '+race.place:'')+(race.medal?' · '+race.medal:'')+'.'+(race.boost?' '+race.boost:''))
  }
  if(/\b(?!simmarens |avatarens |våras )\p{L}+s (?:personliga|pb|rekord)|(?:vad har |vad |vilket pb har )(?!jag\b|du\b|vi\b|simmaren\b|avataren\b)\p{L}+ (?:har för|för)|\b(?:hans|hennes|andras)\b/iu.test(text))
    return reply('Jag kan bara visa dina egna tider och mina spel-PB.')
  if(topic==='compare'){
    const [{real},{game}]=await Promise.all([read('real'),read('game')])
    const pairs=selectRows(real,text).flatMap(r=>{
      const g=game.find(g=>g.event===r.event&&g.pool===r.pool)
      return g?[{r,g}]:[]
    })
    if(!pairs.length)return reply('Vi behöver båda ha ett PB i samma gren och bassänglängd för att jämföra.')
    return reply(pairs.slice(0,3).map(({r,g})=>label(r)+' · ditt PB '+clock(r)+' · mitt spel-PB '+clock(g)+'.').join(' '))
  }
  const data=await read(topic)
  return reply(personal(selectRows(data[topic],text),topic==='real'))
}
