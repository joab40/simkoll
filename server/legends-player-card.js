import { practiceView, practiceWeek, practiceWindow } from '../shared/legends-practice.js'
import { isDeepStrictEqual } from 'node:util'
import { careerProgress } from '../src/legends-graphics/development.js'
import { raceSkills } from '../shared/legends-km-engine.js'
import { personalBests } from '../shared/legends-monitor.js'
import { reviewPlayerEdit } from '../shared/legends-player-card.js'
import { pooled } from '../shared/legends-training.js'
import { trainingContext } from './legends-training.js'
import { careerFilter } from './legends-player.js'
import { supabaseRequest } from './supabase.js'
import { writeAuditLog } from './audit.js'

function check(ok,message='Spelet har ändrats. Hämta spelarkortet igen.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}

// Whitelist the measurements, never return unfiltered state, receipt IDs or replays.
export function sharedPractice(state, week = practiceWeek()){
  const results = {}
  for(const [key, {recent,count,best}] of Object.entries(practiceView(state))){
    if(!Number.isSafeInteger(best)||!Number.isSafeInteger(count)||!Array.isArray(recent))continue
    const points = recent.slice(0,practiceWindow).filter(p=>Array.isArray(p)&&Number.isSafeInteger(p[0])&&Number.isSafeInteger(p[1]))
      .map(([time,value,source])=>['reaction','block'].includes(key)&&['launch','fifteen'].includes(source)?[time,value,source]:[time,value])
    results[key]={best,count,recent:points}
  }
  const saved=state.practice?.weekly
  const total=key=>saved?.week===week&&Number.isSafeInteger(saved[key])?saved[key]:0
  return {results,week,attempts:total('attempts'),bests:total('bests')}
}

// Only a single, opted-in club member may be inspected. Never expose the
// diary, weekly goals, Min nivå, shop history, game ID or private test races.
export async function coachPlayerCard(request,profileId,group,member,coachAccountId,trainingGroup){
  const {action,confirmed,snapshot,changes}=request.body||{}
  const editing=request.method==='POST'
  check(typeof member==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(member),'Välj en avatar.',400)
  if(editing)check(action==='adjust-player'&&confirmed===true&&snapshot?.member===member&&snapshot?.profileId===profileId,
    'Granska och bekräfta rätt spelare.',400)
  const path='swim_legends_players?profile_id=eq.'+profileId+'&club_group=eq.'+group+'&club_key=eq.'+member
  // A single scoped read checks membership and consent at the same instant.
  // The trend view does not need a diary lookup or a balance calculation.
  if(!editing&&request.query.practice==='true'){
    const response=await supabaseRequest(path+'&club_practice=eq.true&select=club_key,club_group,club_practice,practice:training_state->practice,bests:training_state->bests')
    check(response.ok,'Kunde inte läsa delade träningsresultat.',503)
    const [row]=await response.json()
    check(row?.club_key===member&&row.club_group===group&&row.club_practice===true,'Träningsresultaten delas inte.',403)
    return {member,profileId,group,practice:sharedPractice(row)}
  }
  const read=await supabaseRequest(path+'&select=club_key,club_group,club_stats,model,revision,nickname,training_revision,training_state,training_since,balance_cutover')
  check(read.ok,'Kunde inte hämta spelarkortet.',503)
  const [player]=await read.json()
  check(player?.club_key===member&&player.club_group===group,'Avataren finns inte längre i gruppens klubbrum.',403)
  const {training_state:state,training_revision:trainingRevision,revision,nickname}=player
  if(editing)check(snapshot.revision===revision&&snapshot.trainingRevision===trainingRevision)
  // Use the profile's actual group label for diary links, including legacy names.
  const {development}=await trainingContext(profileId,trainingGroup,player,{development:true,balances:true})
  check(development.balances,'Kunde inte läsa spelsaldot. Försök igen.',503)
  const {coins,energy}=development.balances
  const {level,xp,gainz,scores}=careerProgress(development.now)
  const skills=Object.fromEntries(scores.map(s=>[s.id,{label:s.label,trained:Math.round(s.earned??s.progress),offset:s.adjustment||0}]))
  const card={member,profileId,group,nickname,trainingRevision,revision,level,xp,gainz,coins,energy,skills,...(player.model.raceClass&&{raceClass:player.model.raceClass}),favoriteStroke:player.model.favoriteStroke??null}
  if(!editing){
    if(request.query.pb!=='true')return {card}
    // Separate opt-in. No individual trial, split or reaction data leaves
    // this endpoint, only one best time per event and pool length.
    const response=await supabaseRequest(path+'&club_test_pb=eq.true&select=club_test_pb,tests:trial_state->tests')
    check(response.ok,'Kunde inte läsa delade personbästan.',503)
    const [shared]=await response.json()
    const tests=shared?.club_test_pb?Object.entries(shared.tests||{}).map(([key,{best}])=>
      ({key,total:best.total,date:best.date,source:'Testlopp'})):[]
    return {card,tests:personalBests(tests)}
  }
  // Real-world activity can change the calculated balances independently
  // of the game's revision. Never confirm a different preview.
  check(isDeepStrictEqual(card,snapshot))
  const review=reviewPlayerEdit(card,changes)
  check(review?.edits.length,'Kontrollera spelvärdena och försök igen.',400)
  const next={...state}
  if(changes.coins)next.giftCoins=(state.giftCoins||0)+changes.coins
  if(changes.energy){
    next.reserve={shared:pooled(state.reserve)+changes.energy}
    next.giftEnergy=(state.giftEnergy||0)+changes.energy
  }
  check([next.giftCoins??0,next.giftEnergy??0,pooled(next.reserve)].every(Number.isSafeInteger),'Kontrollera spelarens saldo.')
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??trainingRevision}
  const patch={training_state:next,training_revision:trainingRevision+1,updated_at:new Date().toISOString()}
  if(review.next.favoriteStroke!==card.favoriteStroke||review.next.raceClass!==card.raceClass){
    patch.model={...player.model,...(review.next.favoriteStroke&&{favoriteStroke:review.next.favoriteStroke}),
      ...(review.next.raceClass&&{raceClass:review.next.raceClass})}
    patch.revision=revision+1
    review.next.revision=patch.revision
  }
  let guard=path+careerFilter(state.gameId)+'&revision=eq.'+revision+'&training_revision=eq.'+trainingRevision
  if(Object.keys(changes.skills).length){
    const offsets=Object.fromEntries(Object.entries(review.next.skills).filter(([,s])=>s.offset).map(([id,s])=>[id,s.offset]))
    if(Object.keys(offsets).length)next.skillAdjustments=offsets
    else delete next.skillAdjustments
    // Future races use the new values immediately. Keep visibility and
    // appearance intact, including a concurrent change to growth sharing.
    const stats=player.club_stats
    guard+='&club_stats='+(stats?'eq.'+encodeURIComponent(JSON.stringify(stats)):'is.null')
    const progress=careerProgress({...development.now,skillAdjustments:offsets})
    patch.club_stats={...stats,level,skills:raceSkills(progress)}
  }
  const saved=await supabaseRequest(guard+'&select=club_key',{
    method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch),
  })
  check(saved.ok,'Kunde inte bekräfta ändringen. Hämta spelarkortet igen.',503)
  const rows=await saved.json()
  check(rows.length===1&&rows[0].club_key===member)
  await writeAuditLog(request,{eventType:'swim_legends_adjustment',role:'coach',profileId,
    details:{coachAccountId,coins:changes.coins,energy:changes.energy,skills:changes.skills,
      ...(patch.model&&{favoriteStroke:patch.model.favoriteStroke,previousStroke:card.favoriteStroke,raceClass:patch.model.raceClass,previousClass:card.raceClass}),revision:trainingRevision+1}})
  return {card:{...review.next,trainingRevision:trainingRevision+1}}
}
