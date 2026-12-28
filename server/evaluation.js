import { coachFromRequest } from './coach-auth.js'
import { hashToken } from './profile-auth.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { evaluationAnswers, evaluationNotes, evaluationVersion, cleanTicket, validTicket, minimumAnswers } from '../shared/evaluation.js'

const reads = ['status','manage','report','comments']
const writes = ['open','redeem','submit','close','purge','notes']
const validId = value => typeof value==='string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
function validDate(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0,10)===value
}

export const isEvaluationRequest = req => req.query?.evaluation !== undefined ||
  String(req.body?.action || '').startsWith('evaluation-')

export async function handleEvaluation(request, response, role) {
  const send = (status, data) => sendJson(response,status,data)
  const bad = () => send(400,{error:'Kontrollera svaren, datumen och enkätens version.'})
  const denied = () => send(403,{error:'Du har inte behörighet till den här utvärderingen.'})
  const unavailable = () => send(503,{error:'Utvärderingen kunde inte nås just nu. Försök igen.'})
  const post = request.method==='POST'
  const input = (post ? request.body : request.query) || {}
  const action = post ? String(input.action).replace(/^evaluation-/,'') : input.evaluation
  if (post ? !writes.includes(action) || input.action!=='evaluation-'+action : request.method!=='GET' || !reads.includes(action)) return bad()
  const params = {p_action:action}
  const byTicket = action==='submit' || action==='redeem'
  if (byTicket) {
    const ticket=cleanTicket(input.ticket)
    if (!validTicket(ticket)) return bad()
    params.p_token=hashToken(ticket)
  } else if (action!=='status') {
    const actor = role==='coach' && coachFromRequest(request)
    if (!actor?.sub || actor.role!=='superadmin') return denied()
    params.p_coach=actor.sub
    params.p_ver=actor.ver??0
  }
  if (!['manage','status','redeem'].includes(action)) {
    if (action!=='open' || input.id!==null) {
      if (!validId(input.id)) return bad()
      params.p_id = input.id
    }
  }
  if (post && input.version!==evaluationVersion) return bad()
  if (action==='submit') {
    // Both roles have the same schema. The database takes the role solely from the ticket.
    params.p_payload = evaluationAnswers('swimmer',input.answers)
    if (!params.p_payload) return bad()
  } else if (action==='open') {
    const {from,to,until,groups,tickets} = input
    if (input.confirm!==true || ![from,to,until].every(validDate) || from>to || to>until) return bad()
    if (!Array.isArray(groups) || groups.length>100 || new Set(groups).size!==groups.length
      || groups.some(g=>typeof g!=='string' || !g || g.length>100)) return bad()
    for (const [key,min] of Object.entries(minimumAnswers)) {
      const codes=tickets?.[key]
      if (!Array.isArray(codes) || codes.length<min || codes.length>300 ||
        codes.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))) return bad()
    }
    const hashes=[...tickets.swimmer,...tickets.coach]
    if (new Set(hashes).size!==hashes.length) return bad()
    params.p_payload = {from,to,until,groups,tickets:{swimmer:tickets.swimmer,coach:tickets.coach}}
  } else if (action==='notes') {
    const {revision,notes} = input
    const keys = evaluationNotes.map(([id])=>id)
    if (!Number.isSafeInteger(revision) || revision<0 || !notes || typeof notes!=='object' || Array.isArray(notes)
      || Object.entries(notes).some(([k,v])=>!keys.includes(k) || typeof v!=='string' || v.length>300 || v.includes('\0'))) return bad()
    params.p_payload = {revision,notes}
  } else if (post && !byTicket && input.confirm!==true) return bad()
  try {
    const res = await supabaseRequest('rpc/simkoll_evaluation',{method:'POST',body:JSON.stringify(params)})
    if (res.ok) return send(200,await res.json())
    const {code} = await res.json().catch(()=>({}))
    if (code==='42501') return byTicket ? send(403,{error:'Koden är ogiltig eller redan använd.'}) : denied()
    if (code==='P0001') return send(409,{error:action==='submit'?'Enkäten är stängd.':'Utvärderingen har ändrats. Uppdatera sidan och kontrollera läget.'})
    if (code==='P0002') return send(404,{error:'Enkäten hittades inte.'})
    if (['22023','22007','22008','23514','23502'].includes(code)) return bad()
    if (['PGRST202','42883'].includes(code)) {
      if (action==='status') return send(200,{open:false})
      if (action==='manage') return send(200,{installationRequired:true,rounds:[]})
    }
    return unavailable()
  } catch { return unavailable() }
}
