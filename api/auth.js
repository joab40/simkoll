import { handleCoachInvitations, temporaryLogin } from '../server/coach-invitations.js'
import { assignedNavigation, personalNavigation } from '../shared/coach-navigation.js'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { getRole, isDatabaseConfigured, sendJson, supabaseRequest } from '../server/supabase.js'
import { logRememberedSwimmerLogin, writeAuditLog } from '../server/audit.js'
import { coachFromRequest, countCoaches, createCoach, createCoachToken, findCoach, verifyCoachPassword, readCoachToken } from '../server/coach-auth.js'
import { getSessionDays } from '../server/session-settings.js'
import { clearSessionCookie, createSession, deleteCurrentSession, getSessionProfile, normalizeUsername, publicProfile, validPin, verifyPin } from '../server/profile-auth.js'
import { readCoachCardLayout, saveCoachCardCategory, saveCoachViewCategory } from '../server/coach-card-categories.js'
import { handleCoachRecovery } from '../server/coach-recovery.js'

const getCookie = (request, name) => { const match = String(request.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`)); return match ? decodeURIComponent(match.slice(name.length + 1)) : null }
const setCookie = (response, name, value, maxAge) => response.setHeader('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax${maxAge ? `; Max-Age=${maxAge}` : ''}`)

export default async function handler(request, response) {
  if (!await guardCoachSession(request, response)) return
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed' })
  if (!isDatabaseConfigured()) return sendJson(response, 503, { error: 'Databasen är inte konfigurerad.' })

  const action = request.body?.action
  if (await handleCoachInvitations(request, response)) return
  if (await handleCoachRecovery(request, response)) return
  if (action === 'restore') {
    const coachToken = getCookie(request, 'simkoll_coach_session')
    const groupCode = getCookie(request, 'simkoll_group_code')
    const restoredCode = coachToken || groupCode || ''
    const role = getRole(restoredCode)
    if (role === 'coach') { await deleteCurrentSession(request); clearSessionCookie(response); const account = readCoachToken(coachToken); return sendJson(response, 200, { role, accountRole: account?.role || 'coach', code: restoredCode, displayName: account?.name || '' }) }
    if (role === 'swimmer') {
      const profile = await getSessionProfile(request)
      if (profile) {
        if (request.body.includeProfile === true) {
          await logRememberedSwimmerLogin(request, profile)
          return sendJson(response, 200, { role, code: restoredCode, profile: publicProfile(profile) })
        }
        return sendJson(response, 200, { role, code: restoredCode })
      }
    }
    return sendJson(response, 200, { role: null })
  }
  if (action === 'logout') { await deleteCurrentSession(request); response.setHeader('Set-Cookie', ['simkoll_coach_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0', 'simkoll_group_code=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0', 'simkoll_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0']); return sendJson(response, 200, { ok: true }) }
  if (action === 'coach-bootstrap-status') {
    return sendJson(response, 200, { available: (await countCoaches()) === 0 })
  }
  if (action === 'coach-bootstrap') {
    const { email, displayName, password, bootstrapToken, acceptedTerms } = request.body || {}
    if (!process.env.SIMKOLL_COACH_BOOTSTRAP_TOKEN || bootstrapToken !== process.env.SIMKOLL_COACH_BOOTSTRAP_TOKEN) return sendJson(response, 403, { error: 'Bootstrap-koden är inte giltig.' })
    if (await countCoaches() > 0) return sendJson(response, 409, { error: 'Det finns redan ett tränarkonto.' })
    if (acceptedTerms !== true) return sendJson(response, 400, { error: 'Du måste läsa och godkänna tränarvillkoren.' })
    if (!String(email || '').includes('@') || String(password || '').length < 10 || String(displayName || '').trim().length < 2) return sendJson(response, 400, { error: 'Ange namn, e-post och ett lösenord med minst 10 tecken.' })
    const account = await createCoach({ email, displayName, password, role: 'superadmin', status: 'active', termsAccepted: true })
    await writeAuditLog(request, { eventType: 'coach_account_bootstrap', role: 'coach', details: { actorEmail: account.email, actorName: account.display_name, role: account.role } })
    const token = createCoachToken(account, (await getSessionDays('coach')) * 86400)
    setCookie(response, 'simkoll_coach_session', token, (await getSessionDays('coach')) * 86400)
    return sendJson(response, 201, { role: 'coach', accountRole: account.role, code: token, displayName: account.display_name })
  }

  if (action === 'coach-login') {
    const account = await findCoach(request.body?.email || '')
    if (account?.status === 'invited') return temporaryLogin(request, response, account)
    if (!account || account.status !== 'active' || !(await verifyCoachPassword(request.body?.password || '', account.password_salt, account.password_hash))) {
      await writeAuditLog(request, { eventType: 'coach_login', role: 'coach', status: 'failure', details: { login: 'personal-account', email: String(request.body?.email || '').slice(0, 120) } })
      return sendJson(response, 401, { error: 'E-post eller lösenord stämmer inte.' })
    }
    try {
      await supabaseRequest('coach_accounts?id=eq.' + encodeURIComponent(account.id) + '&status=eq.active', {
        method: 'PATCH', body: JSON.stringify({ last_login_at: new Date().toISOString() }),
      })
    } catch { /* Last login is informational. */ }
    await writeAuditLog(request, { eventType: 'coach_login', role: 'coach', profileId: null, details: { targetAccountId: account.id, login: 'personal-account', actorEmail: account.email, actorName: account.display_name, role: account.role } })
    const days = await getSessionDays('coach')
    const token = createCoachToken(account, days * 86400)
    setCookie(response, 'simkoll_coach_session', token, request.body?.remember === false ? undefined : days * 86400)
    return sendJson(response, 200, { role: 'coach', accountRole: account.role, code: token, displayName: account.display_name })
  }

  if (action === 'coach-register') {
    const { email, displayName, password, acceptedTerms } = request.body || {}
    if (!String(email || '').includes('@') || String(password || '').length < 10 || String(displayName || '').trim().length < 2) return sendJson(response, 400, { error: 'Ange namn, e-post och ett lösenord med minst 10 tecken.' })
    if (acceptedTerms !== true) return sendJson(response, 400, { error: 'Du måste läsa och godkänna tränarvillkoren.' })
    if (await findCoach(email)) return sendJson(response, 409, { error: 'Det finns redan ett konto med den e-postadressen.' })
    await createCoach({ email, displayName, password, role: 'coach', status: 'pending', termsAccepted: true })
    await writeAuditLog(request, { eventType: 'coach_account_registration', role: 'coach', details: { email: String(email).slice(0, 120), displayName: String(displayName).slice(0, 80) } })
    return sendJson(response, 201, { pending: true })
  }

  const actor = coachFromRequest(request)
  if (action === 'coach-card-layout') return readCoachCardLayout(request, response, actor)
  if (action === 'coach-set-card-category') return saveCoachCardCategory(request, response, actor)
  if (action === 'coach-group-defaults') {
    if (!actor?.sub) return sendJson(response, 403, { error: 'Tränarsession saknas.' })
    const ids = request.body.managedGroups
    if (!Array.isArray(ids) || ids.length > 50 || ids.some(id => typeof id !== 'string' || (!/^[a-z0-9_]{1,48}$/.test(id) && !(ids.length === 1 && id === UNASSIGNED)))) {
      return sendJson(response, 400, { error: 'Kontrollera gruppvalet.' })
    }
    const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(actor.sub)}&select=managed_groups`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ managed_groups: [...new Set(ids)] }),
    })
    if (!result.ok || !(await result.json()).length) return sendJson(response, 503, { error: 'Gruppvalet kunde inte sparas.' })
    return sendJson(response, 200, { saved: true })
  }
  const profileFields = 'id,email,display_name,role,status,managed_groups,personal_settings_enabled,personal_settings,linked_profile_id,navigation_assignment'
  const listFields = 'id,email,display_name,role,status,view_category,created_at,approved_at,last_login_at,navigation_assignment,invite_mode,invite_until'
  const navigationError = () => sendJson(response, 503, { error: 'Kunde inte läsa eller spara menyvalen. Kontrollera att SQL 172 är körd och försök igen.' })
  if (action === 'coach-list' && actor?.role === 'head_coach') {
    const result = await supabaseRequest('coach_accounts?role=eq.coach&select=id,display_name,role,status,navigation_assignment&order=display_name.asc&limit=200')
    if (!result.ok) return navigationError()
    return sendJson(response, 200, { accounts: await result.json() })
  }
  if (action === 'coach-assign-navigation') {
    if (!['head_coach', 'superadmin'].includes(actor?.role)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin får tilldela menyval.' })
    const { accountId, navigation } = request.body
    const isMap = value => value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(flag => typeof flag === 'boolean')
    if (!accountId || typeof accountId !== 'string' || accountId === actor.sub || !isMap(navigation?.coach) || !isMap(navigation?.overview) || !Array.isArray(navigation?.overviewOrder)) {
      return sendJson(response, 400, { error: 'Kontrollera tränarkontot och menyvalen.' })
    }
    const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(accountId)}&role=eq.coach&select=id,navigation_assignment`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ navigation_assignment: assignedNavigation(navigation) }),
    })
    if (!result.ok) return navigationError()
    const [account] = await result.json()
    if (!account) return sendJson(response, 404, { error: 'Kontot saknas eller har bytt roll. Ladda om tränarkontona.' })
    await writeAuditLog(request, { eventType: 'coach_navigation_assignment', role: 'coach', details: { actorName: actor.name, targetAccountId: accountId } })
    return sendJson(response, 200, { account })
  }
  if (action === 'coach-profile') {
    if (!actor?.sub) return sendJson(response, 403, { error: 'Tränarsession saknas.' })
    const path = `coach_accounts?id=eq.${encodeURIComponent(actor.sub)}&select=${profileFields}`
    const result = await supabaseRequest(path + '&limit=1')
    if (!result.ok) return navigationError()
    const account = (await result.json())[0]
    if (!account) return sendJson(response, 404, { error: 'Tränarkontot hittades inte.' })
    if (request.body?.update) {
      const restricted = actor.role === 'coach'
      if (restricted && request.body.managedGroups !== undefined) return sendJson(response, 403, { error: 'Använd gruppmenyn för att spara ett förval.' })
      const groups = Array.isArray(request.body.managedGroups) ? [...new Set(request.body.managedGroups.map(String))].slice(0, 50) : undefined
      const requested = request.body.personalSettings || {}
      const personalSettings = restricted ? personalNavigation(account.navigation_assignment, requested) : requested
      const save = await supabaseRequest(path, {
        method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ managed_groups: groups, personal_settings_enabled: request.body.personalSettingsEnabled === true, personal_settings: personalSettings }),
      })
      if (!save.ok) return navigationError()
      return sendJson(response, 200, { account: (await save.json())[0] })
    }
    let linkedProfile = null
    if (account.linked_profile_id) {
      const linked = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(account.linked_profile_id)}&select=id,display_name,emoji,training_group,active,approval_status&limit=1`)
      if (linked.ok) {
        const [profile] = await linked.json()
        if (profile?.active && profile?.approval_status === 'approved') linkedProfile = { id: profile.id, displayName: profile.display_name, emoji: profile.emoji, trainingGroup: profile.training_group || null }
      }
    }
    return sendJson(response, 200, { account, linkedProfile })
  }
  if (action === 'coach-link-swimmer-profile' || action === 'coach-unlink-swimmer-profile' || action === 'coach-enter-own-swimmer' || action === 'coach-exit-own-swimmer') {
    if (!actor || !['head_coach', 'superadmin'].includes(actor.role)) return sendJson(response, 403, { error: 'Endast huvudtränare och superadmin kan koppla och öppna sin egen simmarprofil.' })
    const accountResult = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(actor.sub)}&status=eq.active&select=id,role,linked_profile_id&limit=1`)
    if (!accountResult.ok) throw new Error(`Coach profile lookup failed: ${accountResult.status}`)
    const [account] = await accountResult.json()
    if (!account || account.role !== actor.role) return sendJson(response, 403, { error: 'Tränarkontot kunde inte verifieras.' })

    if (action === 'coach-unlink-swimmer-profile') {
      const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(actor.sub)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ linked_profile_id: null }) })
      if (!result.ok) throw new Error(`Coach profile unlink failed: ${result.status}`)
      return sendJson(response, 200, { linkedProfile: null })
    }

    if (action === 'coach-exit-own-swimmer') {
      await deleteCurrentSession(request)
      clearSessionCookie(response)
      return sendJson(response, 200, { ok: true })
    }

    if (action === 'coach-link-swimmer-profile') {
      const username = normalizeUsername(request.body?.username || '')
      const pin = String(request.body?.pin || '')
      if (!/^[a-z0-9._-]{3,24}$/.test(username) || !validPin(pin)) return sendJson(response, 400, { error: 'Ange simmarprofilens användarnamn och fyrsiffriga PIN.' })
      const profileResult = await supabaseRequest(`profiles?username=eq.${encodeURIComponent(username)}&select=id,username,display_name,emoji,training_group,pin_hash,pin_salt,failed_attempts,locked_until,active,approval_status&limit=1`)
      if (!profileResult.ok) throw new Error(`Swimmer profile lookup failed: ${profileResult.status}`)
      const [profile] = await profileResult.json()
      const genericError = 'Användarnamn eller PIN stämmer inte, eller så är profilen inte aktiv.'
      if (!profile || !profile.active || profile.approval_status !== 'approved') return sendJson(response, 401, { error: genericError })
      if (profile.locked_until && new Date(profile.locked_until) > new Date()) return sendJson(response, 429, { error: 'För många försök. Vänta 15 minuter och försök igen.' })
      if (!(await verifyPin(pin, profile.pin_salt, profile.pin_hash))) {
        const attempts = Number(profile.failed_attempts || 0) + 1
        await supabaseRequest(`profiles?id=eq.${encodeURIComponent(profile.id)}`, { method: 'PATCH', body: JSON.stringify({ failed_attempts: attempts >= 5 ? 0 : attempts, locked_until: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null }) })
        return sendJson(response, 401, { error: genericError })
      }
      const otherLink = await supabaseRequest(`coach_accounts?linked_profile_id=eq.${encodeURIComponent(profile.id)}&select=id&limit=1`)
      if (!otherLink.ok) throw new Error(`Swimmer profile link lookup failed: ${otherLink.status}`)
      const [existingLink] = await otherLink.json()
      if (existingLink && existingLink.id !== actor.sub) return sendJson(response, 409, { error: 'Den här profilen är redan kopplad till ett tränarkonto.' })
      const saved = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(actor.sub)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ linked_profile_id: profile.id }) })
      if (!saved.ok) throw new Error(`Coach profile link failed: ${saved.status}`)
      await supabaseRequest(`profiles?id=eq.${encodeURIComponent(profile.id)}`, { method: 'PATCH', body: JSON.stringify({ failed_attempts: 0, locked_until: null }) })
      return sendJson(response, 200, { linkedProfile: { id: profile.id, displayName: profile.display_name, emoji: profile.emoji, trainingGroup: profile.training_group || null } })
    }

    if (!account.linked_profile_id) return sendJson(response, 404, { error: 'Ingen egen simmarprofil är kopplad ännu. Koppla den under Mitt tränarkonto.' })
    if (!process.env.SIMKOLL_SWIMMER_CODE) return sendJson(response, 503, { error: 'Simmarinloggningen är inte konfigurerad.' })
    const profileResult = await supabaseRequest(`profiles?id=eq.${encodeURIComponent(account.linked_profile_id)}&active=eq.true&approval_status=eq.approved&select=*&limit=1`)
    if (!profileResult.ok) throw new Error(`Linked swimmer lookup failed: ${profileResult.status}`)
    const [profile] = await profileResult.json()
    if (!profile) return sendJson(response, 404, { error: 'Den kopplade simmarprofilen är inte längre aktiv.' })
    const days = await getSessionDays('swimmer')
    await createSession(response, profile.id, days)
    await writeAuditLog(request, { eventType: 'coach_own_swimmer_mode', role: 'coach', profileId: profile.id, details: { actorName: actor.name, action: 'enter' } })
    return sendJson(response, 200, { code: process.env.SIMKOLL_SWIMMER_CODE, profile: publicProfile(profile) })
  }
  if (action === 'coach-list' || action === 'coach-approve' || action === 'coach-reject' || action === 'coach-set-role' || action === 'coach-set-view-category') {
    if (!actor || actor.role !== 'superadmin') return sendJson(response, 403, { error: 'Endast superadmin kan hantera tränarkonton.' })
    if (action === 'coach-list') {
      const result = await supabaseRequest('coach_accounts?select=' + listFields + '&order=created_at.asc&limit=200')
      if (!result.ok) return navigationError()
      return sendJson(response, 200, { accounts: await result.json() })
    }
    const accountId = String(request.body.accountId || '')
    if (!accountId) return sendJson(response, 400, { error: 'Tränarkonto saknas.' })
    if (action === 'coach-set-view-category') return saveCoachViewCategory(request, response, actor, accountId)
    if (action === 'coach-reject') {
      const targetResult = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(accountId)}&status=eq.pending&select=id,email,display_name,status&limit=1`)
      if (!targetResult.ok) throw new Error(`Coach rejection lookup failed: ${targetResult.status}`)
      const [target] = await targetResult.json()
      if (!target) return sendJson(response, 409, { error: 'Endast en väntande tränaransökan kan tas bort.' })
      const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(accountId)}&status=eq.pending`, { method: 'DELETE' })
      if (!result.ok) throw new Error(`Coach rejection failed: ${result.status}`)
      await writeAuditLog(request, { eventType: 'coach_account_rejection', role: 'coach', details: { actorName: actor.name, targetAccountId: accountId, targetEmail: target.email, targetName: target.display_name } })
      return sendJson(response, 200, { removed: true, accountId })
    }
    if (action === 'coach-approve') {
      const status = request.body.approved === false ? 'suspended' : 'active'
      if (accountId === actor.sub && status === 'suspended') return sendJson(response, 400, { error: 'Du kan inte stänga av ditt eget superadmin-konto.' })
      const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(accountId)}&status=neq.invited&select=${listFields}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status, approved_at: status === 'active' ? new Date().toISOString() : null }) })
      if (!result.ok) throw new Error(`Coach approval failed: ${result.status}`)
      const [account] = await result.json()
      if (!account) return sendJson(response, 409, { error: 'Kontot saknas eller väntar på aktivering via inbjudan.' })
      await writeAuditLog(request, { eventType: 'coach_account_access_change', role: 'coach', details: { actorName: actor.name, targetAccountId: accountId, status } })
      return sendJson(response, 200, { account })
    }
    const requestedRole = String(request.body.role || '')
    const role = ['coach', 'head_coach', 'superadmin'].includes(requestedRole) ? requestedRole : 'coach'
    if (accountId === actor.sub && role !== 'superadmin') return sendJson(response, 400, { error: 'Du kan inte ta bort superadmin-behörigheten från ditt eget konto.' })
    const status = request.body.approved === true ? 'active' : undefined
    const result = await supabaseRequest(`coach_accounts?id=eq.${encodeURIComponent(accountId)}&status=neq.invited&select=${listFields}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ role, ...(status ? { status, approved_at: new Date().toISOString() } : {}) }) })
    if (!result.ok) throw new Error(`Coach role update failed: ${result.status}`)
    const [account] = await result.json()
    if (!account) return sendJson(response, 409, { error: 'Kontot saknas eller väntar på aktivering via inbjudan.' })
    await writeAuditLog(request, { eventType: 'coach_account_role_change', role: 'coach', details: { actorName: actor.name, targetAccountId: accountId, role } })
    return sendJson(response, 200, { account })
  }

  const role = getRole(String(request.body?.code || ''))
  if (!role) {
    await writeAuditLog(request, { eventType: 'group_code_verified', status: 'failure', details: { login: 'group-code' } })
    return sendJson(response, 401, { error: 'Koden stämmer inte. Försök igen.' })
  }
  // A group code only opens the profile-login gate. It is not an anonymous
  // swimmer login, so keep this event separate from profile_login in the audit log.
  await writeAuditLog(request, { eventType: 'group_code_verified', role, details: { login: 'group-code', profileLoginRequired: role === 'swimmer' } })
  setCookie(response, 'simkoll_group_code', String(request.body.code), request.body?.remember === false ? undefined : (await getSessionDays(role)) * 86400)
  return sendJson(response, 200, { role })
}
import { guardCoachSession } from '../server/coach-session.js'
