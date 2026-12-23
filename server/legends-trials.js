import { randomUUID } from 'node:crypto'
import { analyticsRows } from './analytics-rows.js'
import { supabaseRequest } from './supabase.js'
import { stockholmDate } from './profile-auth.js'
import { trainingContext } from './legends-training.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { beginTrial, competitionBook, finishTrial } from '../shared/legends-trials.js'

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

export async function legendsTrials(profileId,group,body,gameFilter,techniqueRevision){
  const path='swim_legends_players?profile_id=eq.'+encodeURIComponent(profileId)+gameFilter
  const {action}=body
  // Compute the swimmer and the conditional write from the same player snapshot.
  const startFields=action==='trial-start'?',model,revision,training_revision,training_state,training_since,balance_cutover':''
  const read=await supabaseRequest(path+'&select=club_key,trial_revision,trial_state'+startFields)
  check(read.ok,'Kunde inte öppna Mina PB. Kontrollera SQL 192.',503)
  const [player]=await read.json()
  check(player)
  const {trial_state:state,trial_revision:revision,club_key:key}=player
  if(action==='trial-open')return {book:{tests:state.tests||{},km:await competitions(key)},revision}
  if(action==='trial-finish'&&state.last&&state.last.id===body.id)
    return {result:state.last.result,tests:state.tests,revision}
  check(body.revision===revision)
  let next,extra,guard=''
  if(action==='trial-start'){
    check(body.avatarRevision===player.revision,'Avataren har ändrats. Öppna spelet igen.')
    const [km,{development}]=await Promise.all([competitions(key),
      trainingContext(profileId,group,player,{development:true,balances:false})])
    const progress=careerProgress(development.now)
    const active=beginTrial(body,player.model,progress,{tests:state.tests,km},randomUUID(),Date.now())
    if(techniqueRevision)active.techniqueRevision=techniqueRevision
    next={...state,active}
    extra={active,km,build:progress.build,growth:progress.growth}
    guard='&revision=eq.'+player.revision+'&training_revision=eq.'+player.training_revision
  }else{
    next=finishTrial(state,body,Date.now(),stockholmDate())
    extra={result:next.last.result,tests:next.tests}
  }
  const saved=await supabaseRequest(path+'&club_key=eq.'+key+'&trial_revision=eq.'+revision+guard+'&select=trial_revision',{
    method:'PATCH',headers:{Prefer:'return=representation'},
    body:JSON.stringify({trial_state:next,trial_revision:revision+1,updated_at:new Date().toISOString()}),
  })
  check(saved.ok,'Kunde inte spara testloppet. Försök igen.',503)
  check((await saved.json()).length===1)
  return {...extra,revision:revision+1}
}
