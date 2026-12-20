import { getRole, sendJson, supabaseRequest } from '../server/supabase.js'
import { getSessionProfile } from '../server/profile-auth.js'
import { presentTrainerMessage } from '../server/trainer-private-threads.js'
import { loadNewTestRaces, loadSwimmerMilestones } from '../server/swimmer-achievements.js'
import { loadFeaturedGamePublication } from '../server/game-schedule.js'
import { loadClubSettings } from '../server/club-modules.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { loadSwimmerQuizCards } from '../server/club-quizzes.js'
import { activityNames, quizNotificationId } from '../shared/quiz.js'
import pushHandler from '../server/push-api.js'

const GROUP_TEMPLATES = {
  group_energy: 'Bra energi på träningen idag! ⚡',
  group_fun: 'Kul att simma med er! 🌊',
  group_great_job: 'Grymt jobbat allihop! 💪',
  group_thanks: 'Tack för ett bra pass! 🙌',
  group_spirit: 'Härlig stämning idag! 😊',
}

const KUDOS_TEMPLATES = {
  great_job: 'Grymt jobbat idag! 💪',
  great_energy: 'Bra energi! ⚡',
  nice_technique: 'Snygg teknik! 🌊',
  thanks: 'Tack för peppen! 🙌',
  fun_together: 'Kul att träna med dig! 😊',
  strong_effort: 'Stark insats! 🔥',
}

const sinceDate = () => new Date(Date.now() - 14 * 86400000).toISOString()

async function profilesById() {
  const result = await supabaseRequest('profiles?select=id,display_name,emoji&active=eq.true')
  if (!result.ok) throw new Error(`Notification profiles failed: ${result.status}`)
  return Object.fromEntries((await result.json()).map((item) => [item.id, { displayName: item.display_name, emoji: item.emoji }]))
}

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  if (request.query?.cron === 'coach-digest') {
    const { deliverCoachDigest } = await import('../server/coach-digest.js')
    return deliverCoachDigest(request, response)
  }
  if (request.query?.push === 'true') return pushHandler(request, response)
  const role = getRole(String(request.headers['x-simkoll-code'] || ''))
  if (request.method !== 'GET' || role !== 'swimmer') return sendJson(response, 403, { error: 'Notiser visas bara för inloggade simmare.' })

  try {
    const profile = await getSessionProfile(request)
    if (!profile) return sendJson(response, 403, { error: 'Logga in på din profil för att se nya händelser.' })
    const since = sinceDate()
    const moduleSettings = loadClubSettings().then(result => result.modules).catch(() => null)
    const [profiles, postsResult, groupResult, kudosResult, goalsResult, artifactsResult, messagesResult, milestones, testRaces, gameRelease, quizzes] = await Promise.all([
      profilesById(),
      supabaseRequest(`community_posts?deleted_at=is.null&created_at=gte.${encodeURIComponent(since)}&select=id,content,created_at&order=created_at.desc&limit=30`),
      supabaseRequest(`group_pep?created_at=gte.${encodeURIComponent(since)}&select=id,sender_profile_id,template_key,content,created_at&order=created_at.desc&limit=30`),
      supabaseRequest(`kudos?recipient_profile_id=eq.${profile.id}&created_at=gte.${encodeURIComponent(since)}&select=id,sender_profile_id,template_key,content,created_at&order=created_at.desc&limit=30`),
      supabaseRequest(`development_goals?profile_id=eq.${profile.id}&archived_at=is.null&updated_at=gte.${encodeURIComponent(since)}&select=id,title,created_at,updated_at,swimmer_seen_at&order=updated_at.desc&limit=30`),
      supabaseRequest(`profile_artifacts?profile_id=eq.${profile.id}&created_at=gte.${encodeURIComponent(since)}&select=id,created_at,artifact_catalog(name,emoji,description)&order=created_at.desc&limit=30`),
      supabaseRequest(`private_messages?recipient_profile_id=eq.${profile.id}&recipient_role=eq.swimmer&sender_role=eq.coach&created_at=gte.${encodeURIComponent(since)}&select=id,content,created_at,sender_role,recipient_role,recipient_profile_id,reply_to_open_chat_id,important&order=created_at.desc&limit=30`),
      moduleSettings.then(modules => loadSwimmerMilestones(profile.id, since, {
        includePersonalBests: moduleAllowsGroup(modules?.competition, profile.training_group),
      })).catch(() => []),
      loadNewTestRaces(profile.id, since).catch(() => []),
      moduleSettings.then(modules => moduleAllowsGroup(modules?.games, profile.training_group)
        ? loadFeaturedGamePublication() : null).catch(() => null),
      moduleSettings.then(modules => profile.terms_accepted_at && moduleAllowsGroup(modules?.quiz, profile.training_group)
        ? loadSwimmerQuizCards(profile) : []).catch(() => []),
    ])
    if (![postsResult, groupResult, kudosResult, goalsResult, artifactsResult, messagesResult].every((result) => result.ok)) throw new Error('Notification lookup failed')
    const goals = await goalsResult.json()
    const updatesResult = goals.length
      ? await supabaseRequest(`goal_updates?goal_id=in.(${goals.map((item) => item.id).join(',')})&author_role=eq.coach&created_at=gte.${encodeURIComponent(since)}&select=id,goal_id,content,created_at&order=created_at.desc&limit=30`)
      : { ok: true, json: async () => [] }
    if (!updatesResult.ok) throw new Error('Goal notification lookup failed')

    const notifications = []
    for (const item of await postsResult.json()) notifications.push({ id: `coach-${item.id}`, type: 'coach', icon: '📣', title: 'Nytt från tränarna', text: item.content, createdAt: item.created_at })
    for (const item of await groupResult.json()) {
      const sender = profiles[item.sender_profile_id]
      const text = item.content || GROUP_TEMPLATES[item.template_key]
      if (sender && text) notifications.push({ id: `group-${item.id}`, type: 'group', icon: sender.emoji, title: `${sender.displayName} skrev i öppna kanalen`, text, createdAt: item.created_at })
    }
    for (const item of await kudosResult.json()) {
      const sender = profiles[item.sender_profile_id]
      const text = item.content || KUDOS_TEMPLATES[item.template_key]
      if (sender && text) notifications.push({ id: `kudos-${item.id}`, type: 'private', icon: sender.emoji, title: `${sender.displayName} skickade privat pepp`, text, createdAt: item.created_at })
    }
    const goalTitles = Object.fromEntries(goals.map((item) => [item.id, item.title]))
    for (const item of goals) {
      const isNew = Math.abs(new Date(item.updated_at) - new Date(item.created_at)) < 60000
      if (isNew && item.swimmer_seen_at) continue
      notifications.push({ id: `goal-${item.id}-${item.updated_at}`, type: 'goal', icon: '🎯', title: isNew ? 'Nytt utvecklingsmål från tränaren' : 'Ett mål har uppdaterats', text: item.title, createdAt: item.updated_at })
    }
    for (const item of await updatesResult.json()) notifications.push({ id: `goal-update-${item.id}`, type: 'goal', icon: '🎯', title: 'Tränaren har skickat feedback', text: `${goalTitles[item.goal_id] || 'Ditt mål'} · ${item.content}`, createdAt: item.created_at })
    for (const item of await artifactsResult.json()) if (item.artifact_catalog) notifications.push({ id: `artifact-${item.id}`, type: 'artifact', icon: item.artifact_catalog.emoji, title: 'Du har fått en ny artefakt!', text: `${item.artifact_catalog.name} · ${item.artifact_catalog.description}`, createdAt: item.created_at })
    for (const item of await messagesResult.json()) {
      if (item.recipient_profile_id !== profile.id || item.sender_role !== 'coach' || item.recipient_role !== 'swimmer') continue
      notifications.push({ id: `message-${item.id}`, type: 'message', icon: '✉️', ...(item.important ? { important:true } : {}),
        title: 'Privat meddelande från tränarna', text: item.content, createdAt: item.created_at, thread: presentTrainerMessage(item).thread })
    }
    for (const quiz of quizzes) {
      const createdAt = quiz.reminder?.sentAt || quiz.publishedAt
      if (quiz.status !== 'open' || quiz.submittedAt || Date.parse(createdAt) < Date.parse(since)) continue
      notifications.push({ id: quizNotificationId(quiz.id, quiz.reminder?.id), type: 'quiz', icon: '❔',
        title: quiz.kind ? (quiz.reminder ? 'Påminnelse · ' : 'Från tränarna · ') + activityNames[quiz.kind]
          : quiz.reminder ? 'Påminnelse om quiz' : quiz.liveMode ? 'Gå med i tränarnas livequiz' : 'Nytt quiz från tränarna',
        text: quiz.title, quizId: quiz.id, createdAt, ...(quiz.reminder ? { reminderId: quiz.reminder.id } : {}) })
    }
    notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    const newestTrainerMessage = notifications.find(item => item.type === 'message')
    const items = notifications.slice(0, 20)
    if (newestTrainerMessage && !items.includes(newestTrainerMessage)) items[19] = newestTrainerMessage
    const highlights = [...milestones, ...testRaces]
    if (gameRelease) highlights.push({ ...gameRelease, type: 'game-release', createdAt: `${gameRelease.startDate}T12:00:00Z` })
    highlights.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    return sendJson(response, 200, { notifications: items, highlights })
  } catch (error) {
    console.error(error)
    return sendJson(response, 500, { error: 'Kunde inte hämta dina nya händelser.' })
  }
}
import { guardCoachSession } from '../server/coach-session.js'
