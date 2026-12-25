import { randomBytes } from 'node:crypto'
import { assignedNavigation } from '../shared/coach-navigation.js'
import { coachFromRequest, COACH_TERMS_VERSION, findCoach, hashCoachPassword, verifyCoachPassword } from './coach-auth.js'
import { gate, ip, issueCoachReset, recoveryOrigin, rpc, sendCoachEmail, tokenHash, validEmail } from './coach-recovery.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { writeAuditLog } from './audit.js'

const actions = ['coach-invite', 'coach-reinvite', 'coach-revoke-invite', 'coach-admin-reset', 'coach-account-history', 'coach-activate-invite']
const validPassword = value => typeof value === 'string' && value.length >= 10 && value.length <= 128 && value.trim().length > 0
const normalize = email => typeof email === 'string' ? email.trim().toLowerCase() : ''
const busy = 'För många försök. Vänta 15 minuter och försök igen.'
const invalid = 'Inbjudan är ogiltig eller har gått ut. Be en superadmin om en ny.'
const changed = 'Kontot har ändrats. Ladda om tränarkontona.'
const fail = (status, error) => { throw Object.assign(new Error(error), { publicStatus: status }) }

async function read(path) {
  const result = await supabaseRequest(path)
  if (!result.ok) throw new Error('Coach read failed')
  return result.json()
}

async function verifies(account, password) {
  return account?.status === 'invited' && account.invite_mode === 'temporary' &&
    Date.parse(account.invite_until) > Date.now() && validPassword(password) &&
    verifyCoachPassword(password, account.password_salt, account.password_hash)
}

export async function temporaryLogin(request, response, account) {
  try {
    if (await gate([['temporary-ip:' + ip(request), 20, 900], ['temporary-id:' + account.id, 8, 900]]) &&
        await verifies(account, request.body.password)) {
      // No coach cookie or API token until activation and a fresh login.
      return sendJson(response, 200, { activationRequired: true })
    }
    return sendJson(response, 401, { error: 'E-post eller lösenord stämmer inte.' })
  } catch {
    return sendJson(response, 503, { error: 'Inloggningen kunde inte kontrolleras.' })
  }
}

async function activate(request) {
  const { token, temporaryPassword, password, acceptedTerms } = request.body
  if (acceptedTerms !== true) fail(400, 'Läs och godkänn tränarvillkoren först.')
  if (!validPassword(password)) fail(400, 'Välj ett lösenord med 10–128 tecken.')
  const mode = token !== undefined ? 'email' : 'temporary'
  const email = normalize(request.body.email)
  const limits = [['activation-ip:' + ip(request), 20, 900]]
  if (mode === 'temporary') {
    if (!validEmail(email)) fail(400, invalid)
    limits.push(['activation-email:' + email, 8, 900])
  } else if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400, invalid)
  if (!await gate(limits)) fail(429, busy)
  let digest
  if (mode === 'email') digest = tokenHash(token)
  else {
    const account = await findCoach(email)
    if (!await verifies(account, temporaryPassword)) fail(400, invalid)
    if (temporaryPassword === password) fail(400, 'Välj ett annat lösenord än det tillfälliga.')
    digest = account.invite_hash
  }
  const { hash, salt } = await hashCoachPassword(password)
  const id = await rpc('coach_activate_invite', { p_digest: digest, p_mode: mode, p_hash: hash, p_salt: salt, p_terms: COACH_TERMS_VERSION })
  if (!id) fail(400, invalid)
  await writeAuditLog(request, { eventType: 'coach_invite_activated', role: 'coach', details: { targetAccountId: id } })
  return { message: 'Ditt tränarkonto är aktiverat. Logga in med din e-postadress och ditt nya lösenord.' }
}

async function newAccount(body) {
  const email = normalize(body.email)
  const name = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  const { role = 'coach', managedGroups = [] } = body
  if (!validEmail(email) || name.length < 2 || name.length > 100 || !['coach', 'head_coach'].includes(role)) fail(400, 'Kontrollera namn, e-postadress och roll.')
  if (!Array.isArray(managedGroups) || managedGroups.length > 50) fail(400, 'Kontrollera gruppvalet.')
  if (managedGroups.length) {
    const groups = await read('training_groups?active=eq.true&select=id')
    if (!managedGroups.every(id => groups.some(group => group.id === id))) fail(400, 'Välj aktiva träningsgrupper.')
  }
  const navigation = assignedNavigation(role === 'coach' ? body.navigation : {})
  if (navigation.coach.reports && (!navigation.reports.types.length || !navigation.reports.groups.length)) fail(400, 'Välj rapporttyp och grupp.')
  return { email, display_name: name, role, managed_groups: [...new Set(managedGroups)], navigation_assignment: navigation, status: 'invited' }
}

async function manage(request, actor) {
  const { action, accountId, mode, temporaryPassword } = request.body
  const creating = action === 'coach-invite'
  if (!creating && !(typeof accountId === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(accountId))) fail(400, 'Välj ett tränarkonto.')
  if (action === 'coach-account-history') {
    const events = await read('audit_logs?details->>targetAccountId=eq.' + accountId + '&select=event_type,created_at,status,details&order=created_at.desc&limit=20')
    return { events: events.map(row => ({ type: row.event_type, at: row.created_at, status: row.status, actor: row.details?.actorName })) }
  }
  const [account] = creating ? [] : await read('coach_accounts?id=eq.' + accountId + '&select=id,email,status,invite_hash&limit=1')
  if (!creating && !account) fail(404, changed)
  const audit = (eventType, id, status = 'success') => writeAuditLog(request, {
    eventType, role: 'coach', status, details: { targetAccountId: id, actorName: actor.name, actorAccountId: actor.sub },
  })
  if (action === 'coach-admin-reset') {
    if (account.status !== 'active') fail(409, changed)
    if (!await gate([['admin-reset:' + actor.sub, 15, 900], ['request-email:' + account.email, 3, 900]])) fail(429, busy)
    if (!await issueCoachReset(account.email, request)) fail(503, 'Kunde inte skicka återställningslänken. Kontrollera mejltjänsten och försök senare.')
    await audit('coach_admin_reset', account.id)
    return { message: 'Återställningslänken har skickats och gäller i 30 minuter.' }
  }
  if (!creating && account.status !== 'invited') fail(409, changed)
  const path = creating ? 'coach_accounts?select=id' : 'coach_accounts?id=eq.' + accountId + '&status=eq.invited&invite_hash=eq.' + account.invite_hash + '&select=id'
  const headers = { Prefer: 'return=representation' }
  if (action === 'coach-revoke-invite') {
    const result = await supabaseRequest(path, { method: 'DELETE', headers })
    if (!result.ok || !(await result.json()).length) fail(409, changed)
    await audit('coach_invite_revoked', account.id)
    return { message: 'Inbjudan har dragits tillbaka.' }
  }
  const fields = creating ? await newAccount(request.body) : {}
  const email = account?.email || fields.email
  if (!['email','temporary'].includes(mode) || (mode === 'temporary' && !validPassword(temporaryPassword))) fail(400, 'Välj inbjudningssätt och ett tillfälligt lösenord på 10–128 tecken om det behövs.')
  if (mode === 'email' && !process.env.RESEND_API_KEY) fail(503, 'Mejltjänsten är inte konfigurerad. Du kan välja tillfälligt lösenord.')
  const origin = mode === 'email' && recoveryOrigin()
  if (!await gate([['invite:' + actor.sub, 30, 900], ['invite-to:' + email, 4, 900], ...(origin ? [['mail-global', 90, 86400]] : [])])) fail(429, busy)
  const token = randomBytes(32).toString('hex'), digest = tokenHash(token)
  const { hash, salt } = await hashCoachPassword(origin ? randomBytes(32).toString('hex') : temporaryPassword)
  const result = await supabaseRequest(path, { method: creating ? 'POST' : 'PATCH', headers, body: JSON.stringify({
    ...fields, password_hash: hash, password_salt: salt, invite_hash: digest, invite_mode: mode,
    invite_until: new Date(Date.now() + 48 * 3600000).toISOString(),
  }) })
  if (result.status === 409) fail(409, 'E-postadressen finns redan i Tränarkonton.')
  if (!result.ok) throw new Error('Invitation write failed')
  const [saved] = await result.json()
  if (!saved) fail(409, changed)
  await audit(creating ? 'coach_invited' : 'coach_reinvited', saved.id)
  if (!origin) return { message: 'Kontot väntar på aktivering. Lämna det tillfälliga lösenordet personligen. Det gäller i 48 timmar.' }
  try {
    await sendCoachEmail({ to: email, subject: 'Välkommen som tränare i Simkoll', idempotencyKey: 'invite-' + digest,
      text: 'Du har bjudits in som tränare i Simkoll. Välj ett eget lösenord och läs tränarvillkoren för att aktivera kontot.\n\n' +
        origin + '/#coach-invite=' + token + '\n\nLänken gäller i 48 timmar och kan användas en gång. Om du inte väntade dig inbjudan kan du ignorera mejlet.\n\nSimkoll' })
    return { message: 'En aktiveringslänk har skickats till ' + email + '. Den gäller i 48 timmar.' }
  } catch {
    await audit('coach_invite_delivery', saved.id, 'failure')
    await supabaseRequest('coach_accounts?invite_hash=eq.' + digest, { method: 'PATCH', body: JSON.stringify({ invite_until: new Date().toISOString() }) }).catch(() => {})
    return { warning: 'Kontot sparades men utskicket kunde inte bekräftas. Välj Hantera och skicka en ny inbjudan.' }
  }
}

export async function handleCoachInvitations(request, response) {
  const action = request.body?.action
  if (!actions.includes(action)) return false
  response.setHeader('Referrer-Policy', 'no-referrer')
  try {
    const actor = coachFromRequest(request)
    const activation = action === 'coach-activate-invite'
    if (!activation && (!actor?.sub || actor.role !== 'superadmin')) fail(403, 'Endast superadmin får hantera tränarkonton.')
    sendJson(response, 200, activation ? await activate(request) : await manage(request, actor))
  } catch (error) {
    sendJson(response, error.publicStatus || 503, { error: error.publicStatus ? error.message : 'Kunde inte behandla begäran. Kontrollera att SQL 198 är körd och försök igen.' })
  }
  return true
}
