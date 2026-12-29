import { gymView } from '../shared/legends-gym.js'
import { energyGrantLimit,validEnergyGrant } from '../shared/legends-player-card.js'
import { creditPlayer } from './legends-grant.js'
import { practiceView, recordSprint, validSprint } from '../shared/legends-practice.js'
import { canWearGoals } from '../shared/legends-goal-rewards.js'
import { randomUUID } from 'node:crypto'
import { validCoinGrant } from '../shared/swim-legends.js'
import { sprintTraining,trainingView } from '../shared/legends-training.js'
import { levelRules } from '../shared/legends-levels.js'
import { careerProgress,awardCareer } from '../src/legends-graphics/development.js'
import { specialRules } from '../shared/legends-special.js'
import { stockholmDate } from './profile-auth.js'
import { avatarCard, legendsTraining, trainingContext,recordDay } from './legends-training.js'
import { checkinReceipt } from './legends-checkin.js'
import { legendsTrials } from './legends-trials.js'
import { challenges } from './legends-challenges.js'
import { legendsWorld } from './legends-world.js'
import { supabaseRequest } from './supabase.js'
import { avatarCategory, canWearHuntCaps, canWearTechSuits, nicknameForPlayer, playerCategory, validPlayerModel } from '../shared/legends-player.js'
import { product, trainingTurnBonus } from '../shared/legends-shop.js'
import { wearable } from '../shared/legends-outfit.js'

const table = 'swim_legends_players'
const fields = 'nickname,model,revision,first_start,first_relay,club_group,club_live,goal_count:training_state->goalBonus->>count,game_id:training_state->>gameId,owned:training_state->owned,turn_bonus:training_state->extras->>turn,tech_stats:training_state->techStats,gainz:training_state->gainz,hunt_caps:training_state->huntCaps'
const conflict = 'Din simmare har ändrats på en annan enhet. Hämta den sparade versionen.'

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

async function rows(query, method = 'GET', data) {
  const result = await supabaseRequest(table + '?' + query, {
    method, headers: { Prefer: 'return=representation' }, body: JSON.stringify(data),
  })
  if (result.status === 409) fail(conflict, 409)
  if (!result.ok) fail('Kunde inte nå ditt spelkonto. Försök igen om en stund.', 503)
  const list = await result.json()
  if (!Array.isArray(list)) fail('Kunde inte läsa ditt spelkonto.', 503)
  if (!list.length && method !== 'GET') fail(conflict, 409)
  const player = list[0]
  if (!player) return { player: null }
  if (!validPlayerModel(player.model) || !nicknameForPlayer(player.nickname)) fail('Den sparade simmaren kunde inte läsas.', 503)
  const collection=(player.owned||[]).filter(id=>wearable(product(id)))
  const turnBonus=trainingTurnBonus(player.turn_bonus,collection)
  return { player: { nickname: player.nickname, model: player.model, revision: player.revision,
    ...(Number(player.goal_count)>0 && {goalCount:Number(player.goal_count)}),
    ...(player.hunt_caps?.length && {huntCaps:player.hunt_caps}),
    ...(player.gainz && {gainz:player.gainz}),
    ...(player.club_group&&{joined:true,live:!!player.club_live}),
    ...(collection.length && {collection}),
    ...(turnBonus && {turnBonus}),
    ...(player.tech_stats && {techStats:player.tech_stats}),
    gameId:player.game_id ?? null,
    firstStart: player.first_start, firstRelay: player.first_relay } }
}

// Careers predating resets have no game ID. A new one must never accept
// writes from an old tab, even if the revision numbers happen to match.
export function careerFilter(gameId) {
  if (gameId != null && (typeof gameId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(gameId))) {
    fail('Ogiltigt spel.')
  }
  return '&training_state->>gameId=' + (gameId ? 'eq.' + gameId : 'is.null')
}

async function addGift(filter, profileId, trainingRevision, amount, energy) {
  if (energy) {
    if (!validEnergyGrant(amount)) fail('Ange ett heltal mellan 1 och '+energyGrantLimit+' energi.')
  } else if (!validCoinGrant(amount)) fail('Ange ett heltal mellan 1 och 10 000 spelmynt.')
  const read = await supabaseRequest(filter + '&select=training_state,training_revision')
  if (!read.ok) fail('Kunde inte hämta spelarens sparade spel.', 503)
  const [row] = await read.json()
  const changed = 'Spelet har ändrats. Hämta spelaren igen.'
  if (row?.training_revision !== trainingRevision) fail(changed, 409)

  const next=creditPlayer(row.training_state,trainingRevision,energy?{energy:amount}:{coins:amount})
  const result = await supabaseRequest(filter + '&select=profile_id', {
    method:'PATCH', headers:{ Prefer:'return=representation' },
    body:JSON.stringify({ training_state:next, training_revision:trainingRevision+1, updated_at:new Date().toISOString() }),
  })
  if (!result.ok) fail('Kunde inte bekräfta tilldelningen. Hämta spelaren igen.', 503)
  const updated = await result.json()
  if (updated.length !== 1 || updated[0].profile_id !== profileId) fail(changed, 409)
  return { profileId, added:amount, ...(energy?{giftEnergy:next.giftEnergy}:{giftCoins:next.giftCoins}), trainingRevision:trainingRevision+1 }
}

// Only called after checking the coach grant and saved beta audience.
// No avatar model, training history or poll data is returned to the coach.
export async function coachBetaPlayer(request, profileId) {
  const path = table + '?profile_id=eq.' + encodeURIComponent(profileId)
  if (request.method === 'GET') {
    const read = await supabaseRequest(path + '&select=nickname,revision,first_start,first_relay,training_revision,game_id:training_state->>gameId,gift_coins:training_state->>giftCoins,gift_energy:training_state->>giftEnergy')
    if (!read.ok) fail('Kunde inte hämta spelarens sparade spel.',503)
    const [row] = await read.json()
    return {tester:row ? {
      profileId, nickname:row.nickname, gameId:row.game_id ?? null, revision:row.revision,
      trainingRevision:row.training_revision, giftCoins:Number(row.gift_coins ?? 0),
      ...(row.gift_energy && {giftEnergy:Number(row.gift_energy)}), firstStart:row.first_start, firstRelay:row.first_relay,
    } : null}
  }
  const { action, confirmed, snapshot } = request.body || {}
  if (!['reset-player','add-coins','add-energy'].includes(action) || confirmed !== true || snapshot?.profileId !== profileId) {
    fail('Bekräfta vald spelare och åtgärd.')
  }
  const { gameId, revision, trainingRevision, firstStart, firstRelay } = snapshot
  if (gameId === undefined || !Number.isSafeInteger(revision) || revision < 1 ||
      !Number.isSafeInteger(trainingRevision) || trainingRevision < 0 ||
      typeof firstStart !== 'boolean' || typeof firstRelay !== 'boolean') fail('Hämta spelaren igen.')
  // Use the same snapshot at write time to reject duplicates, resets and concurrent purchases.
  const filter = path + careerFilter(gameId) + '&revision=eq.' + revision +
    '&training_revision=eq.' + trainingRevision + '&first_start=eq.' + firstStart + '&first_relay=eq.' + firstRelay
  if (action === 'add-coins'||action === 'add-energy') return addGift(filter, profileId, trainingRevision, request.body.amount, action==='add-energy')
  const result = await supabaseRequest(filter + '&select=profile_id', {method:'DELETE',headers:{Prefer:'return=representation'}})
  if (!result.ok) fail('Kunde inte nollställa spelet. Hämta spelaren igen.',503)
  const deleted = await result.json()
  if (deleted.length !== 1 || deleted[0].profile_id !== profileId) fail('Spelet har ändrats. Hämta spelaren igen.',409)
  return {reset:true,profileId}
}

// Solo 25 m uses a moving target, not the Academy's start signal. Recompute
// its time with the saved specialty and store the milestone in the same write.
async function practiceResults(path, {action, attempt, avatarRevision, gym},profileId,group,studio) {
  const levels=levelRules(studio?.levels?.value)
  const opening = action === 'practice-open'
  if (!opening && !validSprint(attempt)) fail('Kontrollera starten och försök igen.')
  const select = opening && gym===true ? 'gymHistory:training_state->gymHistory,bests:training_state->bests' : opening ? 'practice:training_state->practice,bests:training_state->bests' :
    'training_state,training_revision,model,revision'+(attempt.clock===2?',training_since,balance_cutover':'')
  for (let tries = 0; tries < 2; tries++) {
    const read = await supabaseRequest(path + '&select=' + select)
    if (!read.ok) fail('Kunde inte läsa dina träningsresultat.', 503)
    const [row] = await read.json()
    if (!row) fail(conflict, 409)
    if (opening) return gym===true?{gym:gymView(row)}:{practice:practiceView(row)}
    const {training_state:state, training_revision:revision} = row
    const paid=attempt.clock===2&&attempt.training===true
    const duplicate=state.practice?.receipts?.includes(attempt.id)
    if(duplicate&&!paid)return {savedAttempt:attempt.id}
    if(!duplicate&&row.revision!==avatarRevision)fail(conflict,409)
    const ctx=attempt.clock===2?await trainingContext(profileId,group,row,{development:true,balances:paid,wallet:paid}):null
    if(paid&&!ctx.wallet)fail('Kunde inte läsa energin. Försök igen.',503)
    if(duplicate){
      const {state:stored,week,points,revision}=ctx.wallet
      return {savedAttempt:attempt.id,center:trainingView(stored,week,points,revision),
        result:state.specialReceipt?.id===attempt.id?state.specialReceipt:{skipped:true}}
    }
    const now=Date.now()
    const athlete=ctx&&{model:row.model,progress:careerProgress(ctx.development.now,{levels,strokeCurve:specialRules(studio?.special?.value).curve})}
    const practice=recordSprint(state,attempt,row.model.favoriteStroke,now,athlete)
    const training=paid?sprintTraining(ctx.wallet,attempt,now):null
    let next={...(training?.next||state),practice}
    if(training?.result&&!training.result.skipped){
      next=awardCareer(next,athlete.progress.training,levels,revision)
      training.center=trainingView(next,ctx.wallet.week,ctx.wallet.points,revision+1)
    }
    next=recordDay(state,next,stockholmDate(),false)
    if (state.round) next.round = {...state.round, beforeGrant:state.round.beforeGrant ?? revision}
    const guard = '&revision=eq.' + row.revision + '&training_revision=eq.' + revision
    const saved = await supabaseRequest(path + guard + '&select=training_revision', {
      method:'PATCH', headers:{Prefer:'return=representation'},
      body:JSON.stringify({training_state:next, training_revision:revision + 1,
        first_start:true, updated_at:new Date(now).toISOString()}),
    })
    if (!saved.ok) fail('Kunde inte spara din tid. Försök igen.', 503)
    if ((await saved.json()).length) return {savedAttempt:attempt.id,
      ...(paid&&{center:training.center,result:training.result||{skipped:true}})}
  }
  fail(conflict, 409)
}

// Caller has checked module, session, active group and beta eligibility.
export async function legendsPlayer(request, profileId, trainingGroup,studio,invited,hangout,social) {
  // A stale tab must not save its draft to a different signed-in swimmer.
  if (request.query.player !== profileId) fail('Öppna spelet igen med rätt simmarprofil.', 403)
  const owner = 'profile_id=eq.' + encodeURIComponent(profileId)
  if (request.method === 'GET' && request.query.card==='1') return avatarCard(profileId,trainingGroup,studio,{addedSessionId:request.query.addedSessionId,social})
  if (request.method === 'GET') return rows(owner + '&select=' + fields)
  const { action, model, nickname, revision, event, gameId } = request.body || {}
  if (action === 'checkin-receipt') return { receipt: await checkinReceipt(profileId, trainingGroup, request.body.checkin) }
  const gameFilter = careerFilter(gameId)
  if(['snack-open','snack-buy','snack-apple'].includes(action))return avatarCard(profileId,trainingGroup,studio,{body:request.body,gameFilter})
  if(action==='card-feed'||action==='card-train')return avatarCard(profileId,trainingGroup,studio,{body:request.body,gameFilter,social})
  if(['world-open','world-presence','world-wave','world-hangout'].includes(action))
    return legendsWorld(profileId,trainingGroup,request.body,gameFilter,invited,hangout,social)
  if(typeof action==='string'&&action.startsWith('challenge-'))
    return challenges(profileId,trainingGroup,request.body,gameFilter,invited,social)
  if (action === 'practice-open' || action === 'practice-finish') {
    return practiceResults(table + '?' + owner + gameFilter, request.body,profileId,trainingGroup,studio)
  }
  const mine = owner + gameFilter + '&select=' + fields
  if (['trial-open','trial-duels','trial-plan','trial-goal','trial-start','trial-finish'].includes(action)) return legendsTrials(profileId,trainingGroup,request.body,gameFilter,studio,invited,true,social)
  if (['development','center','gear','equip','round-start','round-end','coach-train','special-goal','special-direction','special-start','special-end','special-change'].includes(action)) return legendsTraining(profileId,trainingGroup,request.body,gameFilter,studio,invited,true,social)
  const updated_at = new Date().toISOString()
  if (action === 'finish' && (event === 'start' || event === 'relay')) {
    // Separate idempotent milestones, never synced back from the appearance editor.
    return rows(mine, 'PATCH', { [event === 'start' ? 'first_start' : 'first_relay']: true, updated_at })
  }
  if (action !== 'save-avatar' || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647 || !validPlayerModel(model)) {
    fail('Kontrollera dina val och försök igen.')
  }
  const name = nicknameForPlayer(nickname)
  if (!name) fail('Välj ett smeknamn på 1–16 tecken som börjar med en bokstav eller siffra.')
  const changes = { nickname: name, model, revision: revision + 1, updated_at }
  const locked='Du har inte låst upp den här målbelöningen ännu.'
  const capLocked='Den här mössan låser ni upp i Veckans teknikjakt.'
  const suitLocked='Köp techdräkten i Simbutiken först.'
  if(!revision&&!canWearTechSuits(model))fail(suitLocked)
  if(!revision&&!canWearHuntCaps(model))fail(capLocked)
  if (!revision && !canWearGoals(model)) fail(locked)
  const category=avatarCategory(model.avatar)
  const classMismatch=playerCategory(model)!==category
  if (!revision) {
    if(classMismatch)fail('Tävlingsklassen måste passa grundfiguren.')
    changes.model={...model,raceClass:category}
    return rows('select=' + fields, 'POST', { ...changes, profile_id: profileId, training_state:{gameId:randomUUID()} })
  }
  // Compare under the same game and revision guard as the write. Older
  // clients may omit the field, but must never erase a saved specialty.
  const guarded = mine + '&revision=eq.' + revision
  const { player } = await rows(guarded)
  if (!player || player.revision !== revision) fail(conflict, 409)
  if (model.avatar !== player.model.avatar) fail('Grundfiguren är låst sedan du skapade din simmare.', 409)
  if (!canWearGoals(model,player.goalCount)) fail(locked)
  if(!canWearHuntCaps(model,player.huntCaps))fail(capLocked)
  if(!canWearTechSuits(model,player.collection))fail(suitLocked)
  const stroke = player.model.favoriteStroke
  if (stroke && model.favoriteStroke && model.favoriteStroke !== stroke) {
    fail('Byt specialsimsätt under Specialträning.', 403)
  }
  const raceClass=player.model.raceClass
  // Existing classes, including older combinations, keep their history.
  if(!raceClass&&classMismatch)fail('Tävlingsklassen måste passa grundfiguren.')
  if(raceClass&&model.raceClass&&model.raceClass!==raceClass)fail('Tävlingsklassen är låst.',403)
  // Keep the player's badge when saving from an older client without a club picker.
  const swimClub=model.swimClub??player.model.swimClub
  changes.model={...model,...(swimClub&&{swimClub}),...(stroke&&{favoriteStroke:stroke}),raceClass:raceClass||category}
  return rows(guarded, 'PATCH', changes)
}
