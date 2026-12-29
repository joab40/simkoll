import { randomUUID } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { stockholmDate } from './profile-auth.js'
import { specialRules,strokeReceipt,strokes,trainingPrice,trainStroke } from '../shared/legends-special.js'
import { trainingView } from '../shared/legends-training.js'
import { recordSuitRace, raceSuitStatus } from '../shared/legends-tech-suits.js'
import { wearOutfit } from '../shared/legends-player.js'
import { trainingContext } from './legends-training.js'
import { duelOpponents,competitions } from './legends-duels.js'
import { challengeOpponent } from './legends-challenges.js'
import { queueCategoryPush } from './web-push.js'
import { levelRules } from '../shared/legends-levels.js'
import { careerProgress,awardCareer } from '../src/legends-graphics/development.js'
import { defaultTour, planTour, setTourGoal, tourView } from '../shared/legends-tour-season.js'
import { confirmRace, raceRates, raceWeek, settleRace } from '../shared/legends-competition.js'
import { lookupRecord } from '../src/legends-arena/records.js'
import { awardStart } from '../shared/legends-tour.js'
import { beginTrial, combinedMeets, finishTrial } from '../shared/legends-trials.js'

function check(ok,message='Spelet har ändrats. Hämta dina tider igen.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}


// SQL 192 limits the JSONB text to 256 KiB. Reserve space for the next
// start, including a long-distance PB, and count PostgreSQL's spacing.
// Only shorten recent replays. Never evict a PB, a prize or a start.
export function fitTrialHistory(state){
  const entries=[...Object.values(state.tests||{}),...Object.values(state.tourBook||{})]
  while(Buffer.byteLength(JSON.stringify(state).replace(/[:,]/g,'$& '))>240000){
    const longest=Math.max(...entries.map(entry=>entry.recent.length))
    if(longest<=1)break
    for(const entry of entries)if(entry.recent.length===longest)entry.recent.pop()
  }
}

export async function legendsTrials(profileId,group,body,gameFilter,studio,invited,retry=true,clubSetting){
  const techniqueRevision=studio?.technique?.revision
  const config=studio?.tour?.value||defaultTour
  const today=stockholmDate()
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+gameFilter
  const {action}=body
  // Compute the swimmer and the conditional write from the same player snapshot.
  const startFields=action==='trial-start'?',model,revision,training_revision,training_state,training_since,balance_cutover':action==='trial-finish'?',training_revision,training_state,training_since,balance_cutover':',social:training_state->socialStarts'
  const invitedRace=action==='trial-start'&&body.challengeId!==undefined
  const duel=action==='trial-start'&&(body.opponentId!==undefined||invitedRace)
  const suitFields=action==='trial-open'&&body.suit===true?',model,owned:training_state->owned,techStats:training_state->techStats':''
  const fields=action==='trial-duels'?'club_key,club_group,club_duels':'club_key,trial_revision,trial_state'+startFields+suitFields+(duel?',club_group':'')+(invitedRace?',club_duels':'')
  const read=await supabaseRequest(path+'&select='+fields+(clubSetting&&(duel||action==='trial-duels')?',club_friends':''))
  check(read.ok,'Kunde inte öppna Mina PB. Kontrollera SQL 192.',503)
  const [player]=await read.json()
  check(player)
  if(action==='trial-duels')return duelOpponents(player,group,invited,body,clubSetting)
  const {trial_state:state,trial_revision:revision,club_key:key}=player
  const social=player.training_state?.socialStarts||player.social
  const weekFor=(snapshot,starts=social)=>raceWeek(snapshot.ledger,today,config,starts)
  const meets=async()=>combinedMeets(await competitions(key),state.tourBook)
  const tour=()=>tourView(state,today,config)
  if(action==='trial-open'){
    const tech=player.model&&raceSuitStatus(wearOutfit(player.model,1),player)
    return {...(body.tour&&{tour:tour()}),raceWeek:weekFor(state),book:{...(tech&&{tech}),tests:state.tests||{},km:await meets(),ledger:state.ledger||{}},revision}
  }
  const finished=(next,starts)=>({result:next.last.result,tests:next.tests,ledger:next.ledger||{},raceWeek:weekFor(next,starts),
    ...(next.last.result.award&&{tour:tourView(next,today,config)})})
  if(action==='trial-finish'&&state.last&&state.last.id===body.id)
    return {...finished(state),revision}
  check(body.revision===revision)
  let next,extra,guard='',reward={},center
  if(action==='trial-plan'||action==='trial-goal'){
    next=action==='trial-plan'?planTour(state,body,today,config):setTourGoal(state,body)
    fitTrialHistory(next)
    extra={tour:tourView(next,today,config),raceWeek:weekFor(next)}
  }else if(action==='trial-start'){
    check(body.avatarRevision===player.revision,'Avataren har ändrats. Öppna spelet igen.')
    const [km,{development},opponent]=await Promise.all([meets(),
      trainingContext(profileId,group,player,{development:true,today,balances:!!body.price&&!duel}),
      invitedRace?challengeOpponent(player,group,invited,body,clubSetting):duel?duelOpponents(player,group,invited,body,clubSetting):null])
    const progress=careerProgress(development.now,{levels:levelRules(studio?.levels?.value),strokeCurve:specialRules(studio?.special?.value).curve})
    const active=beginTrial(body,player.model,progress,{wallet:player.training_state,tests:state.tests,km,ledger:state.ledger,socialStarts:social,duel:!!opponent,
      lookupRecord,changes:studio?.records?.value,plans:state.plans,tourLog:body.meetId?tour().log:undefined,tour:{today,config}},randomUUID(),Date.now())
    if(active.tour)confirmRace(active,lookupRecord,studio?.records?.value)
    if(active.tour||active.duel)active.rates=raceRates(player.model.favoriteStroke,studio?.special?.value)
    if(body.price&&!active.duel){
      check(!active.tour&&strokes.includes(active.event.stroke),'Välj ett individuellt simsätt för specialträning.',400)
      active.price=trainingPrice(studio?.special?.value,'trial',body.price,development.balances?.energy,player.model.favoriteStroke,active.event.stroke)
    }
    if(techniqueRevision)active.techniqueRevision=techniqueRevision
    if(invitedRace)active.challengeId=body.challengeId
    next={...state,active}
    extra={active,km,build:progress.build,growth:progress.growth}
    guard='&revision=eq.'+player.revision+'&training_revision=eq.'+player.training_revision
    if(opponent){
      extra.opponent=opponent
      guard+='&club_group=eq.'+encodeURIComponent(player.club_group)
      if(opponent.otherGroup&&!opponent.together)guard+='&club_friends=eq.true'
      if(invitedRace&&!opponent.together)guard+='&club_duels=eq.true'
    }
  }else{
    check(state.active?.id===body.id&&state.active)
    const {price,event,tour:entry,pool,duel:match}=state.active
    if(price||entry||match){
      const {state:stored,week,points,revision:current,training}=await trainingContext(profileId,group,player,{development:false,today,cumulative:true})
      const view=trainingView(stored,week,points,current)
      next=finishTrial(state,body,Date.now(),today,stored.socialStarts)
      guard='&training_revision=eq.'+current
      const result=next.last.result
      let trained
      if(entry||match){
        const award=result.award||result.duel
        trained=match||entry.terms.fee?settleRace(stored,view,award,pool,state.active.rates,result):awardStart(stored,award,result.date)
      }else if(view.energy>=price.energy&&result.moves.some(n=>n!==null)){
        trained=trainStroke(stored,view,price,event.stroke,'trial')
        result.training=strokeReceipt(stored,event.stroke,price)
      }else result.training={skipped:true}
      if(trained){
        if(trained!==stored){
          trained=awardCareer(trained,training,levelRules(studio?.levels?.value),current)
          reward={training_state:trained,training_revision:current+1}
        }
        center=trainingView(trained,week,points,reward.training_revision??current)
      }
    }else next=finishTrial(state,body,Date.now(),today)
    if(state.active.tech){
      // Even free PB attempts update wear in the same write as the result.
      // Never replace a newer wallet with the snapshot taken at the start.
      const current=player.training_revision
      const trained=recordSuitRace(reward.training_state??player.training_state,state.active,next.last.result)
      guard='&training_revision=eq.'+current
      reward={training_state:trained,training_revision:current+1}
      if(center)center={...center,revision:current+1,techStats:trained.techStats}
    }
    fitTrialHistory(next)
    extra=finished(next,reward.training_state?.socialStarts)
    if(center)extra.center=center
  }
  const saved=await supabaseRequest(path+'&club_key=eq.'+key+'&trial_revision=eq.'+revision+guard+'&select=trial_revision',{
    method:'PATCH',headers:{Prefer:'return=representation'},
    body:JSON.stringify({...reward,trial_state:next,trial_revision:revision+1,updated_at:new Date().toISOString()}),
  })
  check(saved.ok,'Kunde inte spara i spelet. Försök igen.',503)
  const committed=(await saved.json()).length===1
  // A concurrent shop purchase can change training_revision while the
  // trial is still valid. Re-read once so a retry uses the latest wallet.
  if(!committed&&retry&&(extra.result?.award||extra.result?.duel||state.active?.price||extra.result?.tech))
    return legendsTrials(profileId,group,body,gameFilter,studio,invited,false,clubSetting)
  check(committed)
  if(action==='trial-finish'&&state.active?.challengeId)
    queueCategoryPush({category:'legendsResult',id:state.active.challengeId})
  return {...extra,revision:revision+1}
}
