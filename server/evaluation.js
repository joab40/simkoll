import { coachFromRequest } from './coach-auth.js'
import { hashToken, profileSessionToken } from './profile-auth.js'
import { sendJson, supabaseRequest } from './supabase.js'
import { evaluationAnswers, evaluationTemplate, evaluationNotes, evaluationVersion, minimumAnswers } from '../shared/evaluation.js'

const reads = ['status','manage','report','comments','recipients','invitation']
const writes = ['submit','close','purge','notes','send-test','stop-test','save-template','open-selected','delete']
const validId = value => typeof value==='string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
const validIds = ids => Array.isArray(ids) && ids.length<=300 && ids.every(validId) && new Set(ids).size===ids.length
function validDate(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0,10)===value
}

export const isEvaluationRequest = req => req.query?.evaluation !== undefined ||
  String(req.body?.action || '').startsWith('evaluation-')

export async function handleEvaluation(request, response, role) {
  const send = (status, data) => sendJson(response,status,data)
  const bad = () => send(400,{error:['open-selected','send-test','stop-test','save-template'].includes(action)
    ? 'Kontrollera frågorna, mottagarna och datumen. Uppdatera sidan om urvalet har ändrats.'
    : 'Kontrollera svaren, datumen och enkätens version.'})
  const denied = () => send(403,{error:'Du har inte behörighet till den här utvärderingen.'})
  const unavailable = () => send(503,{error:'Utvärderingen kunde inte nås just nu. Försök igen.'})
  const post = request.method==='POST'
  const input = (post ? request.body : request.query) || {}
  const action = post ? String(input.action).replace(/^evaluation-/,'') : input.evaluation
  if (post ? !writes.includes(action) || input.action!=='evaluation-'+action : request.method!=='GET' || !reads.includes(action)) return bad()
  const params = {p_action:action}
  // Old public landing pages must never expose an invitation.
  if (action==='status') return send(200,{open:false})
  const byTicket = action==='submit'
  if (byTicket) {
    if (typeof input.ticket!=='string' || !/^[a-f0-9]{64}$/.test(input.ticket)) return bad()
    params.p_token=hashToken(input.ticket)
    if (input.signComments!==undefined && typeof input.signComments!=='boolean') return bad()
    if (input.signComments===true) {
      // Only an explicit opt-in attaches a session. SQL verifies the ticket's
      // owner and reads their display name rather than accepting a client name.
      const actor=role==='coach' && coachFromRequest(request)
      const session=role==='swimmer' && profileSessionToken(request)
      if (actor?.sub) {params.p_coach=actor.sub;params.p_ver=actor.ver??0}
      else if (session) params.p_session=hashToken(session)
      else return denied()
      params.p_sign=true
    }
  } else if (action==='invitation') {
    // Identify the recipient from the session alone. No client-supplied profile ID.
    const actor=role==='coach' && coachFromRequest(request)
    const session=role==='swimmer' && profileSessionToken(request)
    if (actor?.sub) {params.p_coach=actor.sub;params.p_ver=actor.ver??0}
    else if (session) params.p_token=hashToken(session)
    else return send(200,{})
  } else {
    const actor = role==='coach' && coachFromRequest(request)
    if (!actor?.sub || actor.role!=='superadmin') return denied()
    params.p_coach=actor.sub
    params.p_ver=actor.ver??0
  }
  const opening=action==='open-selected'
  if (['submit','report','comments','notes','close','purge','delete'].includes(action) ||
      (opening && input.id!==null) || (action==='recipients' && input.id!==undefined)) {
    if (!validId(input.id)) return bad()
    params.p_id=input.id
  }
  if (post && input.version!==evaluationVersion) return bad()
  if (opening && (input.confirm!==true || ![input.from,input.to,input.until].every(validDate)
      || input.from>input.to || input.to>input.until)) return bad()
  if (['save-template','open-selected','send-test'].includes(action)) {
    params.p_payload=evaluationTemplate(input)
    if (!params.p_payload) return bad()
  }
  if (action==='send-test'||action==='stop-test') {
    if (input.confirm!==true || !validIds(input.ids) || !input.ids.length || (action==='send-test' && input.ids.length>3)) return bad()
    params.p_payload={...params.p_payload,ids:input.ids,confirm:true}
  } else if (action==='open-selected') {
    const {from,to,until,targets,usage}=input
    for (const [key,min] of Object.entries(minimumAnswers)) {
      const ids=targets?.[key]
      if (!validIds(ids) || (ids.length>0 && ids.length<min)) return bad()
    }
    const {swimmer,coach}=targets
    if ((!swimmer.length && !coach.length) || typeof usage!=='boolean') return bad()
    Object.assign(params.p_payload,{from,to,until,targets:{swimmer,coach},usage,confirm:true})
  } else if (action==='delete') {
    const {seq,revision,confirm}=input
    if (confirm!==true || !Number.isSafeInteger(seq) || seq<1 || !Number.isSafeInteger(revision) || revision<0) return bad()
    params.p_payload={seq,revision,confirm}
  } else if (action==='submit') {
    // Both roles have the same schema. The database takes the role solely from the ticket.
    params.p_payload = evaluationAnswers('swimmer',input.answers)
    if (!params.p_payload || (params.p_sign && ![21,22,23].some(id=>params.p_payload[id]))) return bad()
  } else if (action==='notes') {
    const {revision,notes} = input
    const keys = evaluationNotes.map(([id])=>id)
    if (!Number.isSafeInteger(revision) || revision<0 || !notes || typeof notes!=='object' || Array.isArray(notes)
      || Object.entries(notes).some(([k,v])=>!keys.includes(k) || typeof v!=='string' || v.length>300 || v.includes('\0'))) return bad()
    params.p_payload = {revision,notes}
  } else if (post && !byTicket && action!=='save-template' && input.confirm!==true) return bad()
  try {
    const rpc=(suffix)=>supabaseRequest('rpc/simkoll_evaluation'+suffix,{method:'POST',body:JSON.stringify(params)})
    let res=await rpc('_app')
    if (!res.ok && (await res.clone().json().catch(()=>({}))).code==='PGRST202') {
      // Keep the existing archive accessible during deployment. New invitations
      // and submissions always require the scoped, session-aware RPC in 211.
      if (action==='invitation') return send(200,{})
      if (action==='manage') res=await rpc('_delivery')
      else if (['close','report','comments','notes','purge'].includes(action)) res=await rpc('')
      else return send(503,{error:'Utvärderingen behöver SQL 211. Inget har skickats.'})
    }
    if (res.ok) return send(200,await res.json())
    const {code} = await res.json().catch(()=>({}))
    if (code==='42501') return byTicket ? send(403,{error:'Inbjudan gäller inte längre. Öppna enkäten från din startsida igen.'}) : denied()
    if (code==='P0001') return send(409,{error:action==='submit'?'Enkäten är stängd.':'Utvärderingen har ändrats. Uppdatera sidan och kontrollera läget.'})
    if (code==='P0002') return send(404,{error:'Enkäten hittades inte.'})
    if (['22023','22007','22008','23514','23502'].includes(code)) return bad()
    if (['PGRST202','42883'].includes(code)) {
      if (action==='manage') return send(200,{installationRequired:true,rounds:[]})
    }
    return unavailable()
  } catch { return unavailable() }
}
