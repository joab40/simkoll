import { cleanExpiredInfoUploads } from './coach-info-images.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { readPushSettings, sendDevicePush, vapidDetails } from './web-push.js'
import { buildBriefing, loadBriefing } from './coach-briefing.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { trainingGroupId } from '../shared/club-modules.js'

export async function deliverCoachDigest(request, response) {
  if (request.method !== 'GET' || !process.env.CRON_SECRET ||
      request.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET) {
    return sendJson(response, 401, { error: 'Unauthorized' })
  }
  await cleanExpiredInfoUploads().catch(() => console.warn('coach_info_images/expired_cleanup_failed'))
  try {
    if (!vapidDetails() || !(await readPushSettings()).enabled) return sendJson(response, 200, { sent: 0 })
    const today = stockholmActivityDay()
    const due = 'profile_id=is.null&briefing_groups=neq.{}&or=(briefing_sent.is.null,briefing_sent.lt.' + today + ')'
    const result = await supabaseRequest('push_subscriptions?' + due +
      '&select=id,coach_id,subscription,briefing_groups,updated_at,coach_accounts!inner(status)&coach_accounts.status=eq.active')
    if (!result.ok) throw new Error()
    const devices = await result.json()
    if (!devices.length) return sendJson(response, 200, { sent: 0 })
    const { data, settings } = await loadBriefing(today, true)
    if (!settings || Object.values(data).some(rows => !rows)) throw new Error()
    if (settings.webapp.aiEnabled === false) return sendJson(response, 200, { sent: 0 })
    let sent = 0
    const scopes = new Map()
    for (const device of devices) {
      const groups = device.briefing_groups.map(trainingGroupId).filter(Boolean).sort()
      if (!groups.length) continue
      const key = groups.join(',')
      if (!scopes.has(key)) scopes.set(key, buildBriefing(today, new Set(groups), settings.modules, data).alerts)
      if (!scopes.get(key).length) continue
      // Claim once even if two scheduled calls overlap. Don't claim a rebound or edited device.
      const claim = await supabaseRequest('push_subscriptions?' + due + '&id=eq.' + device.id +
        '&coach_id=eq.' + device.coach_id + '&updated_at=eq.' + encodeURIComponent(device.updated_at), {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ briefing_sent: today }),
      })
      if (!claim.ok) throw new Error()
      if (!(await claim.json()).length) continue
      if (await sendDevicePush(device, {
        title: 'Simkoll · Tränarassistenten', body: 'Det finns något att följa upp. Öppna dagens översikt.',
        screen: 'coach-briefing', tag: 'simkoll-coach-briefing-' + today,
      })) sent++
    }
    return sendJson(response, 200, { sent })
  } catch {
    return sendJson(response, 503, { error: 'Kunde inte köra dagens sammanställning.' })
  }
}
