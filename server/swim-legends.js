import { editStudio, replaySettings } from './legends-studio.js'
import { suggestDialogue } from './legends-dialogue.js'
import { avatarMemory,hasChatPilot,manageChatPilot,savedFacts } from './legends-chat-pilot.js'
import { roomAdmin,roomInvitation,roomDay,roomNotebook,runOfflineRoom,setRoomFavorites,setRoomPermission,visitRoom } from './legends-room.js'
import { chatKey,hangoutKey,roomKey,readPilot } from './legends-pilots.js'
import { canHangout,hangoutAdmin } from './legends-hangout.js'
import { liveChat } from './legends-live-chat.js'
import { careerMemory } from './legends-career-memory.js'
import { cupDay } from './legends-cup.js'
import { performanceReport, savePerformance } from './legends-performance.js'
import { manageFeedback, submitFeedback } from './legends-feedback.js'
import { claimInvite, personalInvites, readInvite, swimmerInvite } from './legends-invite.js'
import { queueCategoryPush } from './web-push.js'
import { supabaseRequest } from './supabase.js'
import { careerFilter, coachBetaPlayer, legendsPlayer } from './legends-player.js'
import { coachPlayerCard } from './legends-player-card.js'
import { inBetaGroup } from './legends-room-policy.js'
import { legendsClub,betaVisitors,clubAvatar,betaTeam } from './legends-club.js'
import { challenges } from './legends-challenges.js'
import { championships, coachGroups } from './legends-km.js'
import { getSessionProfile,stockholmDate } from './profile-auth.js'
import { coachFromRequest } from './coach-auth.js'
import { writeAuditLog } from './audit.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { decodeExerciseImage } from './strength-images.js'
import { LEGENDS_CHOICES, LEGENDS_IMAGE_LIMIT, LEGENDS_INTRO, LEGENDS_SUGGESTION_LIMIT } from '../shared/swim-legends.js'

const stale = 'Förhandsvisningen har ändrats. Hämta den igen.'
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
async function db(path, options) {
  const result = await supabaseRequest(path, options)
  check(result.ok, 'Swim Legends kunde inte nås. Kontrollera att SQL 183 är körd.', 503)
  return result.json()
}

const previewPath = 'swim_legends_preview?id=eq.1'
async function configuration(withImages) {
  const [row] = await db(previewPath + '&select=published,revision,description,group_ids' + (withImages ? ',images' : ',image_count'))
  check(row, 'Inställningarna för Swim Legends saknas.', 503)
  return row
}

async function results() {
  const rows = await db('swim_legends_results?select=choice,votes')
  return Object.fromEntries(rows.map(row => [row.choice, Number(row.votes)]))
}

// Keep the poll available during rollout, before SQL 184 has been applied.
async function feedbackRows(query) {
  const response = await supabaseRequest('swim_legends_votes?' + query)
  if (response.ok) return response.json()
  const { code } = await response.json().catch(() => ({}))
  if (code === '42703' || code === 'PGRST204') return null
  check(false, 'Kunde inte hämta förslag. Försök igen.', 503)
}

async function ownVote(profileId) {
  const filter = 'profile_id=eq.' + encodeURIComponent(profileId)
  const rows = await feedbackRows(filter + '&select=choice,suggestion,updated_at')
  if (rows) return { choice: rows[0]?.choice || null, suggestion: rows[0]?.suggestion || '', updatedAt:rows[0]?.updated_at }
  const [vote] = await db('swim_legends_votes?' + filter + '&select=choice,updated_at')
  return { choice: vote?.choice || null, suggestion: null, updatedAt:vote?.updated_at }
}

async function activeGroup(id) {
  const groups = await db('training_groups?active=eq.true&id=eq.' + id + '&select=id')
  return groups.some(group => group.id === id)
}

async function validateSwimmers(ids, setting, requiredGroup = null) {
  check(Array.isArray(ids) && ids.length && ids.every(id => typeof id === 'string' &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)), 'Välj minst en simmare.')
  const selected = [...new Set(ids)]
  const trainingGroups = new Map()
  const groups = await db('training_groups?active=eq.true&select=id')
  const active = new Set(groups.map(group => group.id))
  // Keep the ID filter within the URL limit even for a large selection.
  for (let i = 0; i < selected.length; i += 75) {
    const batch = selected.slice(i, i + 75)
    const rows = await db('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&terms_accepted_at=not.is.null&select=id,training_group&id=in.(' + batch.join(',') + ')')
    const eligible = new Set(rows.filter(row => moduleAllowsGroup(setting, row.training_group) &&
      (!requiredGroup || trainingGroupId(row.training_group) === requiredGroup) &&
      (!row.training_group || active.has(trainingGroupId(row.training_group)))).map(row => row.id))
    check(batch.every(id => eligible.has(id)), 'Någon vald simmare kan inte delta. Uppdatera sidan och kontrollera urvalet.')
    for (const row of rows) trainingGroups.set(row.id, row.training_group)
  }
  return { selected, trainingGroups }
}

async function recordGroups(action,setting,betaGroupId,invited){
  if(betaGroupId||!['club-monitor','club-records'].includes(action))return
  return (await coachGroups(setting,betaGroupId,invited)).map(g=>g.id)
}

async function coach(request, setting, betaGroupId, betaProfileIds, studio, social) {
  const actor = coachFromRequest(request)
  check(actor?.sub, 'Logga in med ditt tränarkonto.', 403)
  let calendar=true
  if (!['head_coach','superadmin'].includes(actor.role)) {
    const [account] = await db('coach_accounts?id=eq.' + encodeURIComponent(actor.sub) + '&status=eq.active&role=eq.coach&select=navigation_assignment')
    calendar=account?.navigation_assignment?.coach?.['competition-calendar']===true
    check(actor.role === 'coach' && account?.navigation_assignment?.coach?.legends === true, 'Swim Legends är inte tilldelat ditt konto.', 403)
  }
  if (request.method==='POST' && request.body?.action==='performance-report') return performanceReport(request.body)
  if (request.method === 'POST' && ['feedback-list','feedback-status'].includes(request.body?.action)) {
    return manageFeedback(request.body)
  }
  if (request.method==='POST' && typeof request.body?.action==='string' && request.body.action.startsWith('km-')) {
    return replaySettings(await championships({setting,betaGroupId,invited:betaProfileIds,body:request.body,studio,social}),studio)
  }
  if (request.method==='POST' && request.body?.action==='studio-suggest-dialogue') return suggestDialogue(request,actor)
  if (request.method==='POST' && request.body?.action?.startsWith?.('studio-')) return editStudio(actor,request.body)
  if (request.query.club !== undefined) {
    const group=request.query.club
    check(typeof group==='string' && trainingGroupId(group)===group && moduleAllowsGroup(setting,group) &&
      (betaGroupId ? group===betaGroupId : betaProfileIds.length>0),'Välj en aktiv betagrupp.',403)
    const body=request.method==='GET'?{action:'club-open',offset:Number(request.query.offset||0)}:request.body||{}
    return replaySettings(await legendsClub({group,body,calendar,social,scope:await recordGroups(body.action,setting,betaGroupId,betaProfileIds),invited:betaGroupId?null:betaProfileIds,studio}),studio)
  }
  if (request.query.tester !== undefined) {
    const id = request.query.tester
    check(betaGroupId || betaProfileIds.includes(id), 'Simmaren ingår inte i betatestet.', 403)
    if(request.query.member!==undefined){
      const {group,member}=request.query
      check(typeof group==='string'&&trainingGroupId(group)===group&&(!betaGroupId||betaGroupId===group),'Kontrollera spelarens grupp.',403)
      const {trainingGroups}=await validateSwimmers([id],setting,group)
      return coachPlayerCard(request,id,group,member,actor.sub,trainingGroups.get(id),studio?.levels?.value)
    }
    await validateSwimmers([id], setting, betaGroupId)
    const result = await coachBetaPlayer(request, id)
    if (result.added) {
      await writeAuditLog(request, { eventType:result.giftEnergy?'swim_legends_energy':'swim_legends_coins', role:'coach', profileId:id,
        details:{ coachAccountId:actor.sub, amount:result.added } })
    }
    if (result.reset) {
      await writeAuditLog(request, { eventType:'swim_legends_reset', role:'coach', profileId:id, details:{ coachAccountId:actor.sub } })
    }
    return result
  }
  if (request.method === 'POST' && request.body?.action === 'beta') {
    const { groupId, profileIds } = request.body
    check(groupId === null || profileIds === undefined, 'Välj antingen en grupp eller enskilda simmare.')
    if (groupId !== null) {
      check(typeof groupId === 'string' && trainingGroupId(groupId) === groupId &&
        moduleAllowsGroup(setting, groupId) && await activeGroup(groupId), 'Välj en aktiv grupp som har Swim Legends.')
    }
    const selected = profileIds === undefined ? [] : (await validateSwimmers(profileIds, setting)).selected
    const saved = await supabaseRequest('app_settings?on_conflict=setting_key', {
      method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=minimal' },
      body:JSON.stringify({setting_key:'swim_legends_beta',setting_value:{groupId, profileIds:selected},updated_at:new Date().toISOString()}),
    })
    check(saved.ok, 'Kunde inte spara betatestet. Försök igen.', 503)
    return { betaGroupId:groupId, betaProfileIds:selected }
  }
  if (request.method === 'POST' && ['announce','announce-one'].includes(request.body?.action)) {
    const { revision, push, action, profileId } = request.body
    check(typeof push === 'boolean' && Number.isSafeInteger(revision) && revision > 0, 'Kontrollera notisvalet.')
    // An empty or invalid single-recipient selection must never become a broadcast.
    const personal = action === 'announce-one'
    check(request.body.profileIds === undefined && (personal || profileId === undefined), 'Välj en mottagare.')
    if (personal) await validateSwimmers([profileId], setting)
    const row = await configuration(false)
    check(row.published && row.revision === revision, stale, 409)
    const invite = await claimInvite(revision, push, profileId)
    if (push) queueCategoryPush({ category:'legends', id:revision, profileId })
    return { invite }
  }
  let row
  if (request.method === 'GET') row = await configuration(true)
  else {
    const { action, revision, description, groupIds, images } = request.body || {}
    check(Number.isSafeInteger(revision) && revision > 0 && ['publish','hide'].includes(action), 'Ogiltig ändring.')
    const update = { published: action === 'publish', revision: revision + 1, updated_at: new Date().toISOString() }
    if (update.published) {
      check(typeof description === 'string' && description.trim() && description.length <= 180, 'Skriv en presentation på högst 180 tecken.')
      check(Array.isArray(groupIds) && groupIds.length <= 100 && groupIds.every(id =>
        typeof id === 'string' && trainingGroupId(id) === id && moduleAllowsGroup(setting, id)), 'Kontrollera valda grupper.')
      const ids = [...new Set(groupIds)]
      if (ids.length) {
        const groups = await db('training_groups?active=eq.true&id=in.(' + ids.join(',') + ')&select=id')
        check(ids.every(id => groups.some(group => group.id === id)), 'Välj aktiva grupper.')
      }
      check(Array.isArray(images) && images.length <= 3, 'Välj högst tre bilder.')
      for (const image of images) {
        let decoded
        try { decoded = decodeExerciseImage(image) } catch { check(false, 'Välj en giltig bild.') }
        check(decoded.bytes.length <= LEGENDS_IMAGE_LIMIT, 'Bilden är för stor.')
      }
      Object.assign(update, { description: description.trim(), group_ids: ids, images })
    }
    const saved = await db(previewPath + '&revision=eq.' + revision, {
      method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify(update),
    })
    check(saved.length, stale, 409)
    row = saved[0]
  }
  const [tally, feedback, invite, individualInvites] = await Promise.all([
    results(), feedbackRows('select=suggestion&suggestion=not.is.null&order=updated_at.desc'),
    row.published ? readInvite(row.revision) : null,
    row.published ? personalInvites(row.revision) : [],
  ])
  return { ...(actor.role==='superadmin'&&{canManageHangout:true}), ...(studio&&{studio}), betaGroupId, betaProfileIds, invite, individualInvites, published: row.published, revision: row.revision, description: row.description || LEGENDS_INTRO,
    groupIds: row.group_ids, images: row.images, results: tally, suggestions: feedback?.map(item => item.suggestion) ?? null }
}

async function swimmer(request, profile, setting, betaGroupId, betaProfileIds, studio, chatPilot, hangout, social, competition) {
  check(profile?.terms_accepted_at && !profile.is_test_profile, 'Logga in med din simmarprofil.', 403)
  requireModule('legends', setting, profile.training_group)
  const voting = request.method === 'POST'
  const imageRevision = request.query.images
  // The beta is opt-in. Unlike the poll, an empty audience never means everyone.
  const group = trainingGroupId(profile.training_group)
  const invited = betaGroupId ? betaGroupId === group : betaProfileIds.includes(profile.id)
  const playerRequest = request.query.player !== undefined
  // Resolve the public poll and membership together. Only read player data
  // once the session, module and beta checks have all passed.
  const pollRequest=!playerRequest&&(voting||request.query.studio!=='true')
  let groupCheck
  const active=()=>!profile.training_group||(group&&(groupCheck??=activeGroup(group)))
  const [eligible,row]=await Promise.all([
    (!voting||playerRequest)&&!imageRevision&&invited&&active(),
    pollRequest?configuration(!voting&&Boolean(imageRevision)):null,
  ])
  const beta=Boolean(eligible)
  if (playerRequest) {
    check(beta, 'Betatestet är inte öppet för dig.', 403)
    if(voting&&request.body?.action==='performance-samples'){
      check(request.query.player===profile.id,'Öppna din simmarprofil.',403)
      return savePerformance(request.body)
    }
    if(voting&&['room-visit','room-permission','room-favorites'].includes(request.body?.action)){
      const permission=request.body.action==='room-permission'
      const favorites=request.body.action==='room-favorites'
      const revoking=permission&&request.body.enabled===false||favorites&&!Object.keys(request.body.values||{}).length
      check(social&&group&&request.query.player===profile.id&&(revoking||profile.assistant_enabled!==false&&studio?.dialogue?.value?.enabled!==false),
        'Avatarsamtal är avstängda.',403)
      if(permission)return setRoomPermission(request,profile,group,careerFilter(request.body.gameId))
      if(favorites)return setRoomFavorites(request,profile,group,careerFilter(request.body.gameId))
      return visitRoom(request,profile,group,careerFilter(request.body.gameId),setting,betaGroupId,betaProfileIds)
    }
    if (voting && request.body?.action === 'beta-feedback') {
      check(request.query.player === profile.id, 'Öppna spelet igen med rätt simmarprofil.', 403)
      return submitFeedback(profile.id, request.body)
    }
    if (voting && typeof request.body?.action==='string' && request.body.action.startsWith('km-')) {
      check(group&&request.query.player===profile.id,'Öppna spelet igen med rätt simmarprofil.',403)
      return replaySettings(await championships({setting,betaGroupId,invited:betaProfileIds,body:request.body,profile,group,studio,social,filter:careerFilter(request.body.gameId)}),studio)
    }
    if (voting && typeof request.body?.action==='string' && request.body.action.startsWith('club-')) {
      check(request.query.player===profile.id,'Öppna spelet igen med rätt simmarprofil.',403)
      check(group,'Du behöver en träningsgrupp för Klubbrummet.')
      const club=await legendsClub({group,profile,social,body:request.body,scope:await recordGroups(request.body.action,setting,betaGroupId,betaProfileIds),filter:careerFilter(request.body.gameId),invited:betaGroupId?null:betaProfileIds,studio})
      if(social&&club.me&&club.people){
        const room=await social.room()
        if(inBetaGroup(room,club.me)){
          club.betaAcross=true
          if(!club.betaTogether){
            const extra=await betaVisitors(room,club.me,group,betaGroupId?null:betaProfileIds,social,club.people)
            club.people.push(...extra.map(p=>({...clubAvatar(p),group:p.club_group})))
          }
        }
        const offer=roomInvitation(room,club.me)
        if(offer&&profile.assistant_enabled!==false&&studio?.dialogue?.value?.enabled!==false)club.roomAI=offer
        else if(offer?.offline?.until>Date.now()||offer?.offline?.managed&&!offer.offline.paused||
          Object.keys(offer?.favorites?.values||{}).length)club.roomAI={...offer,pauseOnly:true}
      }
      if(club.betaTogether||canHangout(hangout,group,club.me,club.people))club.canHangout=true
      return replaySettings(club,studio)
    }
    const chatAccess=chatPilot&&request.query.player===profile.id&&hasChatPilot(profile,chatPilot,studio)
    if(voting&&['live-chat','avatar-memory'].includes(request.body?.action)){
      check(await chatAccess,'Fri chatt är inte tillgänglig för den här profilen.',403)
      const filter=careerFilter(request.body.gameId)
      const notebook=async player=>{
        const [room,manual]=social&&player.club_key
          ?await Promise.all([social.room(),readPilot(hangoutKey,true)]):[]
        return roomNotebook(room,player,setting,betaGroupId,betaProfileIds,manual)
      }
      const career=(player,topic)=>careerMemory({profile,filter,group,setting,competition,betaGroupId,invited:betaProfileIds,studio,social},player,topic)
      if(request.body.action==='avatar-memory')return avatarMemory(request.body,chatPilot,filter,notebook,career)
      return liveChat(request,profile.id,filter,savedFacts(chatPilot,request.body.gameId),notebook,career)
    }
    if(social&&profile.assistant_enabled!==false&&studio?.dialogue?.value?.enabled!==false){
      social.day=async (id,techniqueMemory)=>{
        const today=stockholmDate()
        const [room,manual,cup]=await Promise.all([social.room(),readPilot(hangoutKey,true),cupDay(id,today).catch(()=>null)])
        const game=Object.values(room?.games||{}).find(g=>g.config===room.config&&g.pair?.includes(id)&&g.metOn===today)
        const team=game&&await social.team?.(id)
        const pair=team&&game.pair.every(k=>team.has(k))?game:manual
        const met=pair?.enabled&&pair.pair?.includes(id)&&pair.metOn===today
        const memories=await roomDay(room,id,setting,betaGroupId,betaProfileIds,techniqueMemory).catch(()=>({}))
        return {...memories,...(cup&&{cup}),...(met&&{met:true,gesture:pair.gestures?.[pair.pair.indexOf(id)]})}
      }
    }
    const [game,canChat]=await Promise.all([
      legendsPlayer(request, profile.id, profile.training_group,studio,betaGroupId?null:betaProfileIds,hangout,social),
      chatAccess,
    ])
    if(canChat&&game.card){
      game.card.liveChat=true
      const facts=savedFacts(chatPilot,game.card.gameId)
      if(chatPilot.memory?.learned===stockholmDate()&&Object.keys(facts).length)
        game.card.myDay={...game.card.myDay,taught:true}
      if(game.result?.action==='card-feed'&&facts.food)
        game.result.reaction='Tack för äpplet! Gissa vad jag drömmer om nu … '+facts.food+'!'
    }
    if(canChat&&!voting&&game.player)game.liveChat=true
    if(!voting&&studio&&request.query.card!=='1')return {...game,studio}
    return request.body?.action?.startsWith?.('trial-')?replaySettings(game,studio):game
  }
  if (!voting && request.query.studio === 'true') {
    check(beta, 'Betatestet är inte öppet för dig.', 403)
    return { beta:true }
  }
  const inGroup = !row.group_ids.length || row.group_ids.includes(group)
  // A personal invitation grants access to this published poll only.
  // The optional inbox doesn't depend on poll results. Its failures must
  // never block the game, and it may finish after the poll queries.
  const notices=!voting&&beta&&group&&request.query.duels==='1'
    ? challenges(profile.id,group,{action:'challenge-badge'},'',betaGroupId?null:betaProfileIds,social)
      .then(badge=>badge?.count?{duelCount:badge.count}:{}).catch(()=>({}))
    : {}
  const invite = row.published && (!inGroup || (!voting && !imageRevision))
    ? await swimmerInvite(row.revision,profile.id,inGroup) : null
  const allowed = row.published && (inGroup || (invite?.personal && await active()))
  if (!voting && !allowed) return { preview:null, beta, ...await notices }
  if (imageRevision && !voting) {
    check(String(row.revision) === imageRevision, stale, 409)
    return { images:row.images }
  }
  if (voting) {
    const { choice, revision, action } = request.body || {}
    check(allowed && revision === row.revision, stale, 409)
    if (action === 'suggest') {
      const { suggestion } = request.body
      check(typeof suggestion === 'string' && suggestion.length <= LEGENDS_SUGGESTION_LIMIT && !suggestion.includes('\0'),
        'Skriv högst ' + LEGENDS_SUGGESTION_LIMIT + ' tecken.')
      const text = suggestion.trim()
      const saved = await db('rpc/suggest_swim_legends', { method:'POST', body:JSON.stringify({
        p_profile_id:profile.id, p_revision:revision, p_suggestion:text || null,
      }) })
      check(saved === true, 'Hämta omröstningen igen och kontrollera att du har röstat.', 409)
      return { suggestion:text }
    }
    check(action === 'vote' && typeof choice === 'string' && Object.hasOwn(LEGENDS_CHOICES, choice), 'Välj ett svar.')
    const ok = await db('rpc/vote_swim_legends', { method:'POST', body:JSON.stringify({
      p_profile_id:profile.id, p_revision:revision, p_choice:choice,
    }) })
    check(ok === true, stale, 409)
    return { choice }
  }
  const [{updatedAt,...own}, tally] = await Promise.all([ownVote(profile.id), results()])
  const total = Object.values(tally).reduce((sum, votes) => sum + votes, 0)
  const showInvite = invite && (!own.choice || (invite.personal && Date.parse(invite.at) > Date.parse(updatedAt)))
  return { beta, ...await notices, preview: { total, description:row.description, revision:row.revision, imageCount:row.image_count, ...own,
    ...(showInvite ? { inviteAt:invite.at, ...(invite.personal && {personalInvite:true}) } : {}) } }
}

export async function swimLegends(request, role) {
  check(['GET','POST'].includes(request.method), 'Metoden stöds inte.', 405)
  check(role === 'coach' || role === 'swimmer', 'Logga in för att fortsätta.', 403)
  const action=request.body?.action
  if(action==='performance-report')check(role==='coach'&&request.method==='POST','Endast för tränare.',403)
  if(action==='performance-samples')check(role==='swimmer'&&request.method==='POST'&&request.query.player!==undefined,'Öppna din simmarprofil.',403)
  if(action==='room-run'||action==='room-run-pair'){
    check(role==='coach'&&request.method==='POST'&&coachFromRequest(request)?.role==='superadmin',
      'Endast superadmin kan starta dagens samtal.',403)
    // A distinct action also prevents an older server from ignoring a pair
    // selection and silently matching someone else during a deployment.
    return runOfflineRoom(request.body.config??null,action==='room-run-pair'?(request.body.pair??null):request.body.pair)
  }
  if (['chat-pilot-status','chat-pilot-set'].includes(action)) {
    check(role==='coach'&&request.method==='POST','Endast för tränare.',403)
    return manageChatPilot(request,coachFromRequest(request))
  }
  const manageRoom=['room-options','room-set'].includes(action)
  if(manageRoom)check(role==='coach'&&request.method==='POST','Endast för tränare.',403)
  const manageHangout=['hangout-options','hangout-set'].includes(action)
  if(manageHangout)check(role==='coach'&&request.method==='POST','Endast för tränare.',403)
  if(['live-chat','avatar-memory','world-hangout','room-visit','room-permission','room-favorites'].includes(action))check(role==='swimmer'&&request.method==='POST'&&request.query.player!==undefined,'Öppna din simmarprofil.',403)
  if (['feedback-list','feedback-status'].includes(action)||action?.startsWith?.('studio-')) check(role === 'coach', 'Endast för tränare.', 403)
  if (request.body?.action === 'beta-feedback') check(role === 'swimmer' && request.query.player !== undefined, 'Öppna spelet med din simmarprofil.', 403)
  if (request.query.club !== undefined) check(role==='coach' && request.query.tester===undefined,'Endast tränare kan bygga lag.',403)
  if (request.query.tester !== undefined || request.query.member !== undefined || ['reset-player','add-coins','add-energy','adjust-player'].includes(request.body?.action)) {
    check(role === 'coach' && request.query.tester !== undefined, 'Endast behöriga tränare kan hantera betaspelare.', 403)
  }
  if (request.query.player !== undefined) check(role === 'swimmer', 'Logga in med din simmarprofil.', 403)
  const chatCheck=role==='swimmer'&&request.query.player!==undefined&&
    (request.method==='GET'||['live-chat','avatar-memory','card-train','card-feed'].includes(action))
  const hangoutCheck=manageHangout||role==='swimmer'&&['world-open','world-hangout','club-open','club-join','club-visibility','club-finish'].includes(action)
  const settings=loadClubSettings({
    includeLegendsBeta:true,
    includeLegendsDialogue:chatCheck||['club-open','club-join','club-visibility','club-finish','room-visit','room-permission','room-favorites'].includes(action)||role==='coach'&&(request.method==='GET'||['publish','hide'].includes(action)),
    // Club News and race entry both use the published lines, never draft edits.
    includeLegendsRecords:request.body?.action==='club-news'||(role==='coach'
      ? request.query.club===undefined&&request.query.tester===undefined&&(request.method==='GET'||['publish','hide'].includes(request.body?.action))
      : request.query.player!==undefined&&(request.method==='GET'&&request.query.card!=='1'||
        request.body?.action==='trial-start'&&!!(request.body.meetId||request.body.chase))),
  })
  const [{modules:{legends,competition},betaGroupId,betaProfileIds,studio,legendsSocial,legendsTogether,legendsLearning},chatPilot,hangout,profile]=await Promise.all([
    settings,
    chatCheck?readPilot(chatKey,!['live-chat','avatar-memory'].includes(action)):null,
    hangoutCheck?readPilot(hangoutKey,!manageHangout&&action!=='world-hangout'):null,
    role==='swimmer'?getSessionProfile(request):null,
  ])
  if(!(['hangout-set','room-set'].includes(action)&&request.body.enabled===false))requireModule('legends', legends)
  if(manageRoom)return roomAdmin(request,coachFromRequest(request),legends,betaGroupId,betaProfileIds,legendsSocial&&legendsTogether,legendsLearning)
  if(manageHangout)return hangoutAdmin(request,coachFromRequest(request),legends,betaGroupId,betaProfileIds,hangout,legendsSocial&&legendsTogether&&!betaGroupId)
  // Resolve the pilot once per request. No client-supplied group or key grants access.
  let groups,room,roster
  const social=legendsSocial?{
    groups:()=>groups??=coachGroups(legends,betaGroupId,betaProfileIds),
    room:()=>room??=readPilot(roomKey,true),
  }:null
  if(social&&legendsTogether&&!betaGroupId&&betaProfileIds?.length){
    social.team=async me=>{
      const state=await social.room()
      if(!state?.betaTogether||!inBetaGroup(state,me==='coach'?state.allowed?.[0]:me))return null
      const team=await (roster??=betaTeam(state,betaProfileIds,social))
      return team.size>=2&&(me==='coach'||team.has(me))?team:null
    }
  }
  return role === 'coach' ? coach(request, legends, betaGroupId, betaProfileIds,studio,social) : swimmer(request, profile, legends, betaGroupId, betaProfileIds,studio,chatPilot,hangout,social,competition)
}
