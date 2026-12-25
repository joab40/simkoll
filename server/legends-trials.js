import { randomUUID } from 'node:crypto'
import { analyticsRows } from './analytics-rows.js'
import { supabaseRequest } from './supabase.js'
import { stockholmDate } from './profile-auth.js'
import { strokes,trainingPrice,trainStroke } from '../shared/legends-special.js'
import { trainingView } from '../shared/legends-training.js'
import { trainingContext } from './legends-training.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { defaultTour, planTour, setTourGoal, tourView } from '../shared/legends-tour-season.js'
import { awardStart } from '../shared/legends-tour.js'
import { beginTrial, combinedMeets, competitionBook, finishTrial } from '../shared/legends-trials.js'

function check(ok,message='Spelet har ändrats. Hämta dina tider igen.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}

// Scope results to the private career, including after a club change. A
// reset replaces the club key. Only the player's own splits leave the server.
async function competitions(key){
  const filter=encodeURIComponent(JSON.stringify([{done:true,entries:[{id:key}]}]))
  const response=await analyticsRows('swim_legends_championships?status=in.(racing,finished)&heats=cs.'+filter+
    '&select=meet_date,status,events,heats,pool&order=meet_date.desc,id')
  check(response.ok&&!response.truncated,'Kunde inte hämta dina KM-tider. Försök igen.',503)
  return competitionBook(await response.json(),key)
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

export async function legendsTrials(profileId,group,body,gameFilter,studio,retry=true){
  const techniqueRevision=studio?.technique?.revision
  const config=studio?.tour?.value||defaultTour
  const today=stockholmDate()
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+gameFilter
  const {action}=body
  // Compute the swimmer and the conditional write from the same player snapshot.
  const startFields=action==='trial-start'?',model,revision,training_revision,training_state,training_since,balance_cutover':action==='trial-finish'?',training_revision,training_state,training_since,balance_cutover':''
  const read=await supabaseRequest(path+'&select=club_key,trial_revision,trial_state'+startFields)
  check(read.ok,'Kunde inte öppna Mina PB. Kontrollera SQL 192.',503)
  const [player]=await read.json()
  check(player)
  const {trial_state:state,trial_revision:revision,club_key:key}=player
  const meets=async()=>combinedMeets(await competitions(key),state.tourBook)
  const tour=()=>tourView(state,today,config)
  if(action==='trial-open')return {...(body.tour&&{tour:tour()}),book:{tests:state.tests||{},km:await meets(),ledger:state.ledger||{}},revision}
  const finished=next=>({result:next.last.result,tests:next.tests,ledger:next.ledger||{},
    ...(next.last.result.award&&{tour:tourView(next,today,config)})})
  if(action==='trial-finish'&&state.last&&state.last.id===body.id)
    return {...finished(state),revision}
  check(body.revision===revision)
  let next,extra,guard='',reward={},center
  if(action==='trial-plan'||action==='trial-goal'){
    next=action==='trial-plan'?planTour(state,body,today,config):setTourGoal(state,body)
    fitTrialHistory(next)
    extra={tour:tourView(next,today,config)}
  }else if(action==='trial-start'){
    check(body.avatarRevision===player.revision,'Avataren har ändrats. Öppna spelet igen.')
    const [km,{development}]=await Promise.all([meets(),
      trainingContext(profileId,group,player,{development:true,balances:!!body.price})])
    const progress=careerProgress(development.now)
    const active=beginTrial(body,player.model,progress,{tests:state.tests,km,ledger:state.ledger,plans:state.plans,tourLog:body.meetId?tour().log:undefined,tour:{today,config}},randomUUID(),Date.now())
    if(body.price){
      check(!active.tour&&strokes.includes(active.event.stroke),'Välj ett individuellt simsätt för specialträning.',400)
      active.price=trainingPrice(studio?.special?.value,'trial',body.price,development.balances?.energy)
    }
    if(techniqueRevision)active.techniqueRevision=techniqueRevision
    next={...state,active}
    extra={active,km,build:progress.build,growth:progress.growth}
    guard='&revision=eq.'+player.revision+'&training_revision=eq.'+player.training_revision
  }else{
    next=finishTrial(state,body,Date.now(),stockholmDate())
    if(state.active.price){
      const ctx=await trainingContext(profileId,group,player,{development:false,today})
      const {state:stored,week,points,revision:current}=ctx
      const view=trainingView(stored,week,points,current)
      const {price,event}=state.active
      guard='&training_revision=eq.'+current
      // A stale wallet must never erase the finish or go negative.
      if(view.energy>=price.energy && body.moves.some(n=>n!==null)){
        const trained=trainStroke(stored,view,price,event.stroke,'trial')
        reward={training_state:trained,training_revision:current+1}
        center=trainingView(trained,week,points,current+1)
        next.last.result.training={...price,stroke:event.stroke}
      }else next.last.result.training={skipped:true}
    }
    fitTrialHistory(next)
    extra=finished(next)
    if(center)extra.center=center
    const {award,date}=extra.result
    if(award){
      // One conditional write covers the PB, race ledger, wallet and training.
      guard='&training_revision=eq.'+player.training_revision
      reward={training_state:awardStart(player.training_state,award,date),training_revision:player.training_revision+1}
    }
  }
  const saved=await supabaseRequest(path+'&club_key=eq.'+key+'&trial_revision=eq.'+revision+guard+'&select=trial_revision',{
    method:'PATCH',headers:{Prefer:'return=representation'},
    body:JSON.stringify({...reward,trial_state:next,trial_revision:revision+1,updated_at:new Date().toISOString()}),
  })
  check(saved.ok,'Kunde inte spara i spelet. Försök igen.',503)
  const committed=(await saved.json()).length===1
  // A concurrent shop purchase can change training_revision while the
  // trial is still valid. Re-read once so a retry uses the latest wallet.
  if(!committed&&retry&&(extra.result?.award||state.active?.price))
    return legendsTrials(profileId,group,body,gameFilter,studio,false)
  check(committed)
  return {...extra,revision:revision+1}
}
