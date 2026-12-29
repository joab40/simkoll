import { dialogueError } from '../shared/legends-dialogue.js'
import { CLUB_MODULES, moduleActive, moduleAllowsGroup, trainingGroupId } from '../shared/club-modules.js'
import { writeAuditLog } from './audit.js'
import { supabaseRequest } from './supabase.js'

const settingKeys = {
  talks: 'module_development_talks',
  'flight-record': 'module_flight_record',
  games: 'module_weekly_games',
  legends: 'module_swim_legends',
  meeting: 'module_weekly_meeting',
  trends: 'module_group_trends',
  competition: 'module_competition_results',
  quiz: 'module_quiz',
  followup: 'module_followup',
  reports: 'module_reports',
  evaluation: 'module_evaluation',
  qualifications: 'module_qualifications',
  meets: 'module_meets',
  jump: 'module_jump',
}
export const MODULE_SETTING_KEYS = ['development_talks', ...Object.values(settingKeys)]
const fail = (status, message) => Object.assign(new Error(message), { status })

function parseModuleSetting(value) {
  if (!['off', 'groups', 'all'].includes(value?.scope)) throw fail(400, 'Välj hur modulen ska aktiveras.')
  if (value.scope !== 'groups') return { scope: value.scope, groupIds: [] }
  const { groupIds } = value
  if (!Array.isArray(groupIds) || !groupIds.length || groupIds.length > 100
    || !groupIds.every(id => typeof id === 'string' && id === trainingGroupId(id))) {
    throw fail(400, 'Välj minst en giltig träningsgrupp.')
  }
  return { scope: 'groups', groupIds: [...new Set(groupIds)] }
}

export function resolveClubModules(rows) {
  const settings = new Map(rows.map(row => [row.setting_key, row.setting_value]))
  return Object.fromEntries(Object.entries(settingKeys).map(([id, key]) => {
    if (settings.has(key)) {
      try { return [id, parseModuleSetting(settings.get(key))] }
      catch { return [id, { scope: 'off', groupIds: [] }] }
    }
    const disabled = ['legends','qualifications','meets','jump','reports','evaluation','followup','quiz'].includes(id)
      || (id === 'talks' && settings.get('development_talks')?.enabled === false)
    return [id, { scope: disabled ? 'off' : 'all', groupIds: [] }]
  }))
}

export async function loadClubSettings({ includeWebapp = false, includeLegendsBeta = false, includeLegendsRecords = false, includeLegendsDialogue = false } = {}) {
  const keys = [...MODULE_SETTING_KEYS]
  if (includeWebapp) keys.push('webapp')
  if (includeLegendsBeta) keys.push('swim_legends_beta','swim_legends_social','swim_legends_technique','swim_legends_shop','swim_legends_tour','swim_legends_goals','swim_legends_energy','swim_legends_special','swim_legends_levels','swim_legends_gym')
  if (includeLegendsRecords) keys.push('swim_legends_records')
  if (includeLegendsDialogue) keys.push('swim_legends_dialogue')
  const response = await supabaseRequest(`app_settings?setting_key=in.(${keys.join(',')})&select=setting_key,setting_value`)
  if (!response.ok) throw fail(503, 'Klubbens inställningar kunde inte hämtas. Försök igen.')
  const rows = await response.json()
  const studio = Object.fromEntries(['technique','shop','tour','goals','energy','records','special','levels','gym','dialogue'].flatMap(kind=>{
    const item=rows.find(row=>row.setting_key==='swim_legends_'+kind)?.setting_value
    if(kind==='dialogue'&&item&&dialogueError(item.value))return []
    return item?.revision&&item.value?[[kind,item]]:[]
  }))
  const beta = includeLegendsBeta && rows.find(row => row.setting_key === 'swim_legends_beta')?.setting_value
  return {
    modules: resolveClubModules(rows),
    ...(includeLegendsBeta && {
      ...(Object.keys(studio).length && {studio}),
      ...(rows.some(row=>row.setting_key==='swim_legends_social'&&row.setting_value?.version===215)&&{legendsSocial:true}),
      ...(rows.some(row=>row.setting_key==='swim_legends_social'&&row.setting_value?.together===216)&&{legendsTogether:true}),
      ...(rows.some(row=>row.setting_key==='swim_legends_social'&&row.setting_value?.technique===217)&&{legendsLearning:true}),
      betaGroupId: trainingGroupId(beta?.groupId),
      betaProfileIds: Array.isArray(beta?.profileIds) && beta.groupId === null ? beta.profileIds : [],
    }),
    webapp: rows.find(row => row.setting_key === 'webapp')?.setting_value ?? {},
  }
}

export function requireModule(id, setting, ...group) {
  if (!moduleActive(setting)) throw fail(403, `Modulen ${CLUB_MODULES[id]} är avstängd för klubben.`)
  if (group.length && !moduleAllowsGroup(setting, group[0])) {
    throw fail(403, `Modulen ${CLUB_MODULES[id]} är inte aktiv för den här träningsgruppen.`)
  }
}

export async function saveClubModule(request, actor) {
  if (actor?.role !== 'superadmin') throw fail(403, 'Endast superadmin kan aktivera och stänga av moduler.')
  const { module, setting } = request.body
  if (typeof module !== 'string' || !Object.hasOwn(settingKeys, module)) throw fail(400, 'Välj en modul.')
  const config = parseModuleSetting(setting)
  if (config.scope === 'groups') {
    const result = await supabaseRequest(`training_groups?id=in.(${config.groupIds.join(',')})&active=eq.true&select=id`)
    if (!result.ok) throw fail(502, 'Träningsgrupperna kunde inte kontrolleras.')
    const groups = new Set((await result.json()).map(row => row.id))
    if (config.groupIds.some(id => !groups.has(id))) throw fail(400, 'Välj aktiva träningsgrupper.')
  }
  const saved = await supabaseRequest('app_settings?on_conflict=setting_key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ setting_key: settingKeys[module], setting_value: config, updated_at: new Date().toISOString() }),
  })
  if (!saved.ok && module === 'evaluation') {
    const error = await saved.json().catch(() => null)
    if (error?.code === 'P0001') {
      throw fail(409, 'Stäng först den pågående enkäten under Utvärdering av Simkoll. Rapporten sparas i arkivet.')
    }
    if (/DELETE requires a WHERE clause/i.test(error?.message || '')) {
      throw fail(503, 'Databasen stoppade rensningen av testkort. Kör SQL 212 och spara aktiveringen igen.')
    }
    // Surface only a short error code to the superadmin, never database details.
    const code = typeof error?.code === 'string' && /^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(error.code) ? error.code : saved.status
    throw fail(502, 'Kunde inte spara aktiveringen för Utvärdering av Simkoll (felkod ' + code + ').')
  }
  if (!saved.ok) throw fail(502, 'Modulinställningen kunde inte sparas. Försök igen.')
  await writeAuditLog(request, { eventType: 'club_module_settings', role: 'coach', details: { module, ...config, coachAccountId: actor.sub } })
  return { module, setting: config }
}
