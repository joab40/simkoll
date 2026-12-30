import { gymConfig } from '../shared/legends-gym.js'
import { savedStarts } from '../shared/legends-practice.js'
import { progressTurnLevel } from '../shared/legends-turn.js'
import { progressUnderwaterLevel } from '../shared/legends-underwater.js'
import { huntRewards,huntView } from '../shared/legends-hunt.js'
import { huntTeam } from './legends-hunt.js'
import { myLessons } from './legends-learning.js'
import { readEnergy,settleEnergy } from './legends-energy.js'
import { defaultEnergyRules,energyRulesError,weeklySources } from '../shared/legends-energy.js'
import { specialRules,strokeTotals } from '../shared/legends-special.js'
import { strokeSavings } from '../shared/legends-km-engine.js'
import { ambitionTip } from '../shared/legends-forecast.js'
import { acceptCardOffer,acceptSnack,cardOffer,cardResult,machineOffer } from './legends-card-actions.js'
import { readGoals, settleGoals, goalView } from './legends-goal-rewards.js'
import { randomUUID } from 'node:crypto'
import { raceWeek } from '../shared/legends-competition.js'
import { tourHeadline } from '../shared/legends-tour-season.js'
import { supabaseRequest } from './supabase.js'
import { analyticsRows } from './analytics-rows.js'
import { rewardTotals } from './reward-points.js'
import { stockholmDate } from './profile-auth.js'
import { trainingGroupId } from '../shared/club-modules.js'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'
import { earnedTotal, homeBalances, pooled, stations, trainingAction, trainingView, weeklyBudget } from '../shared/legends-training.js'
import { product, settleShop } from '../shared/legends-shop.js'
import { wearable, shopOutfit } from '../shared/legends-outfit.js'
import { creditLevels,levelRules } from '../shared/legends-levels.js'
import { careerProgress,awardCareer } from '../src/legends-graphics/development.js'
import { playerCategory, validPlayerModel } from '../shared/legends-player.js'
import { careerHistory } from '../shared/legends-history.js'
import { buildSwimmerPasses } from './individual-analysis.js'

function fail(message,status=503) { throw Object.assign(new Error(message),{status}) }

// Session rows are the canonical completed slots (also for attendance and program
// logs). Don't combine them with check-ins, plans, or logs a second time.
export function trainingWeeks({today,since,state,sessions,swim,cross,rests,cutover},onWeek) {
  const monday=planningMonday(today)
  const counts=new Map(),old=new Map()
  const changed=Date.parse(cutover)
  const cutoffDay=cutover&&new Date(changed).toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
  for (const row of sessions) {
    if (row.session_date<since || row.session_date>today) continue
    const key=planningMonday(row.session_date)+'/'+row.activity_type
    counts.set(key,(counts.get(key)||0)+1)
    if(cutover && row.session_date<=cutoffDay && Date.parse(row.created_at)<changed)old.set(key,(old.get(key)||0)+1)
  }
  const off=new Set(rests.map(r=>r.week_start))
  let reserve=pooled(state.reserve)
  let week
  for(let start=since;start<=monday;start=planningAddDays(start,7)){
    const areas={},previous={}
    const current=start===monday
    const end=current?today:planningAddDays(start,6)
    // An earlier season is deactivated when the next one is created. For
    // closed weeks use its dated target. For this week use only active goals.
    const goal=rows=>rows.find(g=>g.start_date<=end && (!g.end_date||g.end_date>=(current?today:start)) && (!current||g.active!==false))
    const primary=goal(swim),other=goal(cross)
    const targets={swim:primary?.target_sessions_per_week,strength:other?.strength_sessions_per_week,dryland:other?.dryland_sessions_per_week}
    for(const {id} of stations){
      const target=targets[id]||0, done=counts.get(start+'/'+id)||0
      const rest=off.has(start)
      areas[id]={target,done,rest}
      previous[id]={target,done:old.get(start+'/'+id)||0,rest}
    }
    const shares=weeklyBudget(areas),before=weeklyBudget(previous)
    for(const {id} of stations){
      // Protect only credit already earned. A slot added after the upgrade
      // contributes its normal share even during the transitional week.
      const {done,target,rest}=previous[id]
      const prior=target&&!rest?Math.min(100,Math.round(100*done/target)):0
      areas[id].earned=shares[id]+prior-before[id]
      if(prior>before[id])areas[id].legacy=prior-before[id]
    }
    // The full history contributes XP, but older weeks already rolled into reserve.
    if(!current&&(!state.week||start>=state.week)){
      const used=state.week===start?pooled(state.spent):0
      reserve+=Math.max(0,earnedTotal(areas)-used)
    }
    if(current)week=areas
    onWeek?.(start,areas)
  }
  return {state:{...state,week:monday,reserve:{shared:reserve},spent:{shared:state.week===monday?pooled(state.spent):0}},week}
}

const focusTypes={
  sprint:'sprint',fart:'sprint',syra:'sprint',
  distans:'distance',kondition_frisim:'distance',kondition_special:'distance',troskel:'distance',
  f2_frisim:'distance',f2_spec:'distance',teknik:'technique',
}

// Only completed slots create progress. Diary links describe the swim mix.
// Plans, attendance and check-ins never add a second training credit.
export function developmentHistory(input){
  const swims=new Map()
  for(const pass of buildSwimmerPasses({workouts:[],responses:[],...input})){
    if(pass.date<input.since || pass.date>input.today)continue
    const monday=planningMonday(pass.date)
    if(!swims.has(monday))swims.set(monday,[])
    const focus=String(pass.focus||'').trim().toLowerCase().replaceAll(' ','_').replaceAll('ö','o')
    swims.get(monday).push(Object.hasOwn(focusTypes,focus)?focusTypes[focus]:null)
  }
  const training={}
  const {week}=trainingWeeks(input,(start,{swim,strength,dryland})=>{
    const points={gym:strength.earned,land:dryland.earned,sprint:0,distance:0,technique:0}
    const sessions=(swims.get(start)||[]).slice(0,swim.target)
    for(const focus of sessions){
      const share=swim.earned/sessions.length
      if(focus)points[focus]+=share
      else for(const key of ['sprint','distance','technique'])points[key]+=share/3
    }
    training[start]=points
  })
  return careerHistory({state:input.state,since:input.since,week:planningMonday(input.today),training,areas:week})
}

async function rows(query) {
  const result=await analyticsRows(query)
  if(!result.ok || result.truncated) fail('Kunde inte hämta hela träningsveckan. Försök igen.')
  return result.json()
}

// A long career can span years of the club calendar. Limit each lookup to
// actual swim dates and page independently to avoid sampling the first 10k rows.
async function swimSources(mine,sessions){
  const dates=[...new Set(sessions.filter(s=>s.activity_type==='swim').map(s=>s.session_date))]
  const responses=[],workouts=[],plans=[]
  for(let i=0;i<dates.length;i+=100){
    const days='=in.('+dates.slice(i,i+100).join(',')+')'
    const [reports,published,planned]=await Promise.all([
      rows('responses?'+mine+'&activity_date'+days+'&day_type=eq.after&competition=not.is.true&select=id,activity_date,created_at,day_type,activity_type,session_slot,activity_focus,workout_reference&order=activity_date.asc,id.asc'),
      rows('daily_workouts?workout_date'+days+'&select=id,workout_date,focus,time_of_day,target_groups&order=workout_date.asc,id.asc'),
      rows('training_plans?plan_date'+days+'&activity_type=eq.swim&select=id,plan_date,activity_type,focus,time_of_day,target_groups,source_workout_id,calendar_link,location,sync_status&order=plan_date.asc,id.asc'),
    ])
    responses.push(...reports)
    workouts.push(...published)
    plans.push(...planned)
  }
  return {responses,workouts,plans}
}

async function readPlayer(path,fitting,home=false,energy=false,card=false,ledger=false,hunt=false){
  const read=await supabaseRequest(path+'&select=training_state,training_revision,training_since,balance_cutover'+(energy?',energy_since':'')+(fitting?',model,revision':card||home?'':',model')+
    (card?',nickname,model,revision,goal_rewards,first_start,first_relay,club_key,club_group,tour_ledger:trial_state->ledger':home?',goal_rewards,tour_ledger:trial_state->ledger,tour_plans:trial_state->plans':ledger?',tour_ledger:trial_state->ledger':'')+(hunt?',club_group':''))
  // During a rolling upgrade the previous schema still supports the game.
  if(energy&&read.status===400&&(await read.json()).code==='42703')return readPlayer(path,fitting,home,false,card,ledger,hunt)
  if(!read.ok) fail('Kunde inte öppna träningscentret. Kontrollera SQL 187, 192 och 195.')
  const [player]=await read.json()
  if(!player&&card)return null
  if(!player) fail('Spelet har ändrats. Stäng och öppna Swim Legends igen.',409)
  return player
}

// Previewing the carousel must not claim rewards, touch the active round
// or bump training_revision. Use the same projection as opening the game.
function projectedPlayer(player,goals,weeks,today,rules){
  const awarded=goals?settleGoals(player,goals.events,today):player
  const credited=awarded.energy_since?settleEnergy(awarded,weeks,today,rules):awarded
  const next=settleShop(credited.training_state,player.training_revision)
  return next===credited.training_state?credited:{...credited,training_state:next}
}

// Project a pending payment on both the saved wallet and the rolled week.
// Only the owner's game can commit it, guarded by training_revision.
function projectHome(player,context,levels){
  const progress=careerProgress(context.development.now,{levels})
  const state=creditLevels(player.training_state,progress.xp,levels,player.training_revision)
  const wallet=context.wallet
  if(wallet&&state!==player.training_state){
    const credited=creditLevels(wallet.state,progress.xp,levels,wallet.revision)
    wallet.state=credited
    context.development.balances=homeBalances(trainingView(credited,wallet.week,wallet.points,wallet.revision))
  }
  return {state,progress}
}

// Compare the same week's spendable balance with and without this slot.
// Goal shares round together. Daily, diary and level bonuses are separate.
export function sessionProgress(input,session,added){
  const current=trainingWeeks(input)
  const area=session&&current.week[session.activity_type]
  const balance=({state,week})=>trainingView(state,week,0,0).energy
  const energy=added?balance(current)-balance(trainingWeeks({
    ...input,sessions:input.sessions.filter(row=>row!==session),
  })):0
  return {
    energy,total:input.sessions.length,activity:session?.activity_type??null,
    done:area?.done??0,target:area?.target??0,rest:area?.rest??false,
    alreadyLogged:Boolean(session&&!added),
  }
}

function manualReceipt(data,player,id){
  const since=planningMonday(data.today)
  const sessions=data.sessions.filter(row=>row.session_date>=since)
  const session=sessions.find(row=>row.id===id&&row.source==='manual')
  if(!session)return null
  return sessionProgress({...data,since,sessions,state:player.training_state,cutover:player.balance_cutover},session,true)
}

// Keep only today's in-game practice totals. A duplicate finish has no next state.
export function recordDay(state,next,today,coach){
  const before=state.dayPractice?.day===today?state.dayPractice:{day:today,rounds:0,coach:0,gainz:0}
  const earned=Object.entries(next.gainz||{}).reduce((sum,[id,n])=>sum+Math.max(0,n-(state.gainz?.[id]||0)),0)
  return {...next,dayPractice:{day:today,rounds:before.rounds+1,coach:before.coach+Number(coach),gainz:before.gainz+earned}}
}

export async function avatarCard(profileId,group,studio,{addedSessionId,body,gameFilter='',social}={}){
  const energyRules=studio?.energy?.value,levels=levelRules(studio?.levels?.value)
  const special=studio?.special?.value,records=studio?.records?.value
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+gameFilter
  const row=await readPlayer(path,false,false,true,true)
  if(!row&&body)fail('Spelet har ändrats. Hämta kortet igen.',409)
  if(!row)return {card:null}
  if(!validPlayerModel(row.model))fail('Kunde inte läsa din avatar.')
  const today=stockholmDate()
  // The training history depends on the career start, not on pending credits.
  // Fetch it alongside the bonuses, then project everything onto one wallet.
  const options={development:true,balances:true,wallet:true,today,receipt:!!addedSessionId}
  const [goals,weeks,inputs,room]=await Promise.all([readGoals(profileId).catch(()=>null),
    row.energy_since?readEnergy(row,profileId,group,today).catch(()=>null):null,
    trainingInputs(profileId,group,row,options),
    row.club_key&&row.club_group===trainingGroupId(group)?social?.day?.(row.club_key,row.training_state.techniqueMemory):null])
  const rules=weeks?.at(-1).rules??(energyRulesError(energyRules)?defaultEnergyRules:energyRules)
  const player=projectedPlayer(row,goals,weeks,today,rules)
  function snapshot(current){
    const context=projectTraining(profileId,group,current,options,inputs)
    const {progress,state}=projectHome(current,context,levels)
    const offer=row.energy_since&&!weeks?null:cardOffer(context,progress,row.model,studio,levels,today)
    return {context,progress,state,offer}
  }
  let view=snapshot(player),result
  if(['snack-open','snack-buy','snack-apple'].includes(body?.action)){
    if(!row.club_key||!row.club_group||row.club_group!==trainingGroupId(group))fail('Gå med i Klubbrummet först.',403)
    const now=Date.now()
    if(body.action==='snack-open')return {machine:machineOffer(view.offer,now)}
    const {next,receipt}=acceptSnack(view.offer,body,now)
    const after=snapshot({...player,training_state:next,training_revision:row.training_revision+1})
    const machine=machineOffer(after.offer,now)
    const guard=path+'&club_key=eq.'+row.club_key+'&club_group=eq.'+row.club_group+'&revision=eq.'+row.revision
    const saved=await settleOnOpen(guard,row,{...player,training_state:after.state})
    if(!saved)fail('Saldot har ändrats. Hämta automaten igen.',409)
    return {machine,receipt}
  }
  if(body){
    // Both the pending bonuses and the action commit in one guarded write.
    // Reuse the same history so only this tap contributes to the receipt.
    const accepted=acceptCardOffer(view.offer,body)
    const next=body.action==='card-train'?recordDay(player.training_state,accepted,today,true):accepted
    const after=snapshot({...player,training_state:next,training_revision:row.training_revision+1})
    result=cardResult(body,view,after)
    view=after
  }
  const {context,progress,offer}=view
  const {xp,level,rank,gainz,build,growth,scores}=progress
  const {energy,coins}=context.development.balances||{}
  const {areas}=context.development
  // Use the same projected receipts as the balance. A previously earned
  // bonus keeps its original value if the coach changes the rate midweek.
  const awards=player.training_state.energyBonus?.awards??{}
  const weekEnergy={
    earned:earnedTotal(areas),rest:areas.swim.rest,hasGoals:Object.values(areas).some(area=>area.target>0),
    bonuses:weeks?weeklySources.map(id=>({
      id,amount:awards[id]??rules[id],earned:Object.hasOwn(awards,id),
    })).filter(b=>b.amount>0):null,
  }
  const {start,trial,relay,favorite,curve}=specialRules(special)
  const advice=ambitionTip({model:row.model,data:context.development.now,config:special,levels,records,
    stage:progress.stage,energy:row.energy_since&&!weeks?null:energy})
  const day=view.state.dayPractice
  // A memory survives a closed room, losing contact with a former peer
  // and a temporary lookup failure. Only a current peer can be named.
  const lessons=myLessons(view.state.techniqueMemory,room,today)
  const myDay={...room,...(lessons.length&&{lessons}),...(day?.day===today&&{rounds:day.rounds,coach:day.coach,gainz:day.gainz}),
    ...(view.state.snackDay===today&&{snack:true}),
    ...(view.state.machine?.day===today&&{purchase:view.state.machine.item}),
    races:Object.values(row.tour_ledger||{}).flat().filter(r=>r.played===today).length}
  const response={...(result&&{result}),...(addedSessionId&&{receipt:manualReceipt(inputs.data,player,addedSessionId)}),
    card:{nickname:row.nickname,model:row.model,gameId:row.training_state.gameId??null,
    ...(Object.values(myDay).some(v=>Array.isArray(v)?v.length:v)&&{myDay}),
    ...(offer&&{quick:offer.quick}),
    ...(studio?.dialogue&&{dialogue:studio.dialogue.value}),
    ...(advice&&{advice}),
    firstStart:row.first_start,firstRelay:row.first_relay,dailyRate:weeks?rules.daily:null,weekEnergy,
    costs:{start:start.energy,trial:trial.energy,relay:relay.energy},
    strokeGainz:strokeTotals(context.development.now.special),strokeBonusPercent:favorite.bonus,
    strokeSavings:strokeSavings(row.model,{...progress,strokeCurve:curve}),
    xp,level,levels,rank,gainz,build,growth,scores:scores.map(({label,value})=>({label,value})),
    energy:row.energy_since&&!weeks?null:energy??null,coins:coins??null}}
  if(body){
    const saved=await settleOnOpen(path+'&revision=eq.'+row.revision,row,{...player,training_state:view.state})
    if(!saved)fail('Kortet har uppdaterats på en annan enhet. Kontrollera saldot igen.',409)
  }
  return response
}

// A home or centre visit settles pending bonuses and refunds in a single
// revision. On a conflict the caller rebuilds both the history and wallet.
async function settleOnOpen(path,player,projected){
  const {training_state:stored,training_revision:revision}=player
  const next=projected.training_state
  if(next===stored)return player
  const changes={...(projected.goal_rewards!==player.goal_rewards&&{goal_rewards:projected.goal_rewards}),training_state:next,training_revision:revision+1,updated_at:new Date().toISOString()}
  const saved=await supabaseRequest(path+'&training_revision=eq.'+revision+'&select=training_revision',{
    method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(changes),
  })
  if(!saved.ok)fail('Kunde inte uppdatera spelsaldot. Försök igen.')
  if((await saved.json()).length)return {...player,...changes}
  return null
}

// Receipts need just the open week, with the same targets and slots as the wallet.
export async function trainingRows(mine,trainingGroup,since,today,fields='') {
  const group=trainingGroupId(trainingGroup)
  const goals=mine+'&start_date=lte.'+today+'&or=(end_date.is.null,end_date.gte.'+since+')&order=start_date.desc,created_at.desc,id.desc'
  const [sessions,swim,cross,rests]=await Promise.all([
    rows('personal_training_sessions?'+mine+'&session_date=gte.'+since+'&session_date=lte.'+today+'&select=session_date,activity_type,created_at'+fields+'&order=session_date.asc,id.asc'),
    rows('season_swim_goals?'+goals+'&select=start_date,end_date,active,target_sessions_per_week'),
    rows('cross_training_goals?'+goals+'&select=start_date,end_date,strength_sessions_per_week,dryland_sessions_per_week'),
    group?rows('planning_week_types?group_id=eq.'+encodeURIComponent(group)+'&week_start=gte.'+since+'&week_start=lte.'+today+'&week_type=eq.rest&select=week_start&order=week_start.asc'):[],
  ])
  return {today,since,sessions,swim,cross,rests}
}

// Build the same read-only game view for the home screen and an authorised
// coach card. Opening a coach card must never settle a player's shop refund.
export async function trainingContext(profileId,trainingGroup,player,options) {
  const inputs=await trainingInputs(profileId,trainingGroup,player,options)
  return projectTraining(profileId,trainingGroup,player,options,inputs)
}

async function trainingInputs(profileId,trainingGroup,player,{development,balances,cumulative=false,baseline,today=stockholmDate(),coins=true,receipt=false}) {
  const mine='profile_id=eq.'+encodeURIComponent(profileId)
  const stored=player.training_state
  const since=development||cumulative?player.training_since:stored.week||player.training_since
  const focus=development||baseline
  const fields=(focus?',session_slot,workout_reference,focus:personal_details->>focus':'')+(receipt?',id,source':'')
  const rows=trainingRows(mine,trainingGroup,since,today,fields)
  const [data,totals,sources]=await Promise.all([
    rows,
    !coins?{}:development ? (balances ? rewardTotals([profileId]).catch(()=>null) : null) : rewardTotals([profileId]),
    focus?rows.then(data=>swimSources(mine,data.sessions)):null,
  ])
  return {data,totals,sources}
}

function projectTraining(profileId,trainingGroup,player,{development,cumulative,wallet,baseline},{data,totals,sources}){
  const {training_revision:revision,training_state:stored}=player
  const {sessions,since}=data
  const inputs={...data,state:stored,cutover:player.balance_cutover}
  const history=development||baseline?developmentHistory({...inputs,trainingGroup,...sources,
    sessions:sessions.map(s=>({...s,personal_details:{focus:s.focus}}))}):null
  if(development){
    // History spans the whole career. The reserve already includes weeks
    // before the last training save. Use the same window as the shop.
    if(totals){
      const {state,week}=trainingWeeks({...inputs,since:stored.week||since})
      history.balances=homeBalances(trainingView(state,week,totals[profileId],revision))
      if(wallet)return {development:history,wallet:{state,week,points:totals[profileId],revision}}
    }
    return {development:history}
  }
  let training=cumulative?0:null
  const rolled=trainingWeeks(inputs,cumulative?(_,areas)=>{training+=earnedTotal(areas)}:null)
  // Capture each stroke's first completed drill before awarding this round.
  return {...rolled,points:totals[profileId],revision,training,
    ...(baseline&&{before:history.now})}
}

export async function legendsTraining(profileId,trainingGroup,body,gameFilter,studio,invited,retry=true,social) {
  const shop=studio?.shop,tour=studio?.tour?.value,special=studio?.special?.value
  const energyRules=studio?.energy?.value,levels=levelRules(studio?.levels?.value)
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+gameFilter
  const gear=product(body.product)
  const fitting=['gear','equip'].includes(body.action)&&body.wearRevision!==undefined&&wearable(gear)&&
    (gear.icon==='tech'?body.action==='equip':!body.remove)
  const development=body.action==='development'
  const home=development&&body.home===true
  const opening=body.action==='center'||home
  const today=stockholmDate()
  const changing=body.action==='special-change'
  const race=body.action==='center'||body.action==='special-end'||body.action==='special-start'&&body.part==='relay'
  const huntOpen=body.action==='center'&&body.hunt===true
  const stored=readPlayer(path,fitting||changing,home,opening,false,race,
    huntOpen||body.action==='round-end'||body.breakout?.week!==undefined)
  // When opening the hall or training centre, the history window depends
  // only on training_since. Apply credits before projecting the wallet.
  const openingOptions={development,balances:home,wallet:home,today,cumulative:!development}
  const [row,goals,weeks,inputs]=await Promise.all([
    stored,
    home?readGoals(profileId).catch(()=>null):null,
    stored.then(p=>opening&&p.energy_since?readEnergy(p,profileId,trainingGroup,today).catch(()=>null):null),
    opening?stored.then(p=>trainingInputs(profileId,trainingGroup,p,openingOptions)):null,
  ])
  const rules=weeks?.at(-1).rules??(energyRulesError(energyRules)?defaultEnergyRules:energyRules)
  let player=opening?projectedPlayer(row,goals,weeks,today,rules):row
  const finishing=body.action==='coach-train'||body.action==='round-end'||body.action==='special-end'
  if(changing&&(player.revision!==body.avatarRevision||!validPlayerModel(player.model))){
    fail('Avataren har ändrats. Öppna spelet igen innan du byter specialsimsätt.',409)
  }
  if(fitting && (player.revision!==body.wearRevision || !validPlayerModel(player.model))) {
    fail('Avataren har ändrats. Öppna spelet igen innan du provar utrustningen.',409)
  }
  const round=body.action==='round-end'&&player.training_state.round
  const huntGroup=row.club_group===trainingGroupId(trainingGroup)?row.club_group:null
  const last=player.training_state.last
  const hunting=huntOpen||!!round?.hunt||(body.action==='round-end'&&last?.huntWeek&&last.id===body.roundId)
  const practice=player.training_state.practice
  const baseline=(round?.turn&&!practice?.firstTurns?.[round.turn.stroke])||
    (round?.breakout&&!round.hunt&&!practice?.firstBreakouts?.[round.breakout.stroke])
  const [context,team]=await Promise.all([
    opening?projectTraining(profileId,trainingGroup,player,openingOptions,inputs):
      trainingContext(profileId,trainingGroup,player,{development,balances:home,wallet:home,today,baseline,cumulative:!development&&(finishing||body.action==='gear'||body.action==='equip')}),
    hunting?huntTeam(profileId,huntGroup,invited,analyticsRows,social).catch(()=>false):null,
  ])
  const awards=huntOpen&&huntRewards(player.training_state,today,team)
  if(awards&&awards.state!==player.training_state){
    player={...player,training_state:awards.state}
    context.state={...context.state,huntCaps:awards.state.huntCaps}
  }
  if(context.before){
    const progress=careerProgress(context.before,{levels,strokeCurve:specialRules(special).curve})
    if(round.turn)context.turnLevel=progressTurnLevel(progress)
    if(round.breakout)context.underLevel=progressUnderwaterLevel(progress,round.breakout.stroke)
  }
  if(opening){
    const state=home?projectHome(player,context,levels).state:awardCareer(player.training_state,context.training,levels,row.training_revision)
    player=await settleOnOpen(path,row,{...player,training_state:state})
    if(!player){
      if(retry)return legendsTraining(profileId,trainingGroup,body,gameFilter,studio,invited,false,social)
      fail('Spelet har ändrats. Hämta igen.',409)
    }
    if(!home){
      context.state=awardCareer(context.state,context.training,levels,row.training_revision)
      context.revision=player.training_revision
    }
  }
  const revision=player.training_revision
  if(home)Object.assign(context.development,savedStarts(player.training_state.practice))
  if(home&&player.training_state.practice?.firstTurns)context.development.firstTurns=player.training_state.practice.firstTurns
  if(home&&practice?.firstBreakouts)context.development.firstBreakouts=practice.firstBreakouts
  if(home)context.development.hunt=huntView(player.training_state,today,true)
  if(home)context.development.goals=goalView(player,goals)
  if(home)context.development.raceWeek=raceWeek(player.tour_ledger,today,tour,player.training_state.socialStarts)
  if(home)context.development.tour=tourHeadline(player.tour_ledger||{},player.tour_plans||{},today,tour)
  if(home&&row.energy_since&&!weeks)context.development.energyUnavailable=true
  if(home&&weeks)context.development.dailyRate=rules.daily
  if(development)return {development:{...context.development,levels,specialPrices:specialRules(special),strokeCurve:specialRules(special).curve}}
  const gym=gymConfig(studio?.gym?.value)
  let {next,...response}=trainingAction({...context,shop,special,gym,levels,tour,ledger:race?(row.tour_ledger||{}):undefined,
    technique:studio?.technique?.value,huntGroup,
    raceDay:today,favoriteStroke:player.model?.favoriteStroke,raceClass:player.model&&playerCategory(player.model)},body,Date.now(),randomUUID())
  if(hunting){
    const reward=awards||huntRewards(next??context.state,today,team)
    if(next){
      next=reward.state
      response.center.huntCaps=next.huntCaps??[]
    }
    // A duplicate round-end can refresh totals, but can't grant an uncommitted cap.
    response.center.teamHunt=!next&&!awards&&reward.progress?.unlocked?.length?
      {...reward.progress,unlocked:[]}:reward.progress
  }
  if(next&&finishing){
    next=recordDay(player.training_state,next,today,body.action==='coach-train')
    const credited=awardCareer(next,context.training,levels,revision)
    if(credited!==next)Object.assign(response.center,trainingView(credited,context.week,context.points,revision+1,shop,context.training,levels))
    next=credited
  }
  if(response.center.energyBonus){
    response.center.energyRules=rules
    if(opening&&!weeks)response.center.energyUnavailable=true
  }
  if(next){
    // The avatar and its weekly allowance (or purchase) commit together.
    const model=changing?{...player.model,favoriteStroke:body.stroke}:fitting?shopOutfit(player.model,gear,body):null
    const outfit=model?{model,revision:player.revision+1}:null
    const guard=outfit ? '&revision=eq.'+player.revision : ''
    const changed=await supabaseRequest(path+'&training_revision=eq.'+revision+guard+'&select=training_revision',{
      method:'PATCH',headers:{Prefer:'return=representation'},
      body:JSON.stringify({...outfit,training_state:next,training_revision:revision+1,updated_at:new Date().toISOString()}),
    })
    if(!changed.ok) fail('Kunde inte spara träningscentret. Försök igen.')
    if(!(await changed.json()).length){
      if(retry&&response.result?.part==='relay')return legendsTraining(profileId,trainingGroup,body,gameFilter,studio,invited,false,social)
      fail('Spelet har uppdaterats på en annan enhet. Hämta igen.',409)
    }
    if(outfit)response.outfit=outfit
  }
  return response
}
