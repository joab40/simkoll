import { getRole, sendJson, supabaseRequest } from './supabase.js'
import { getSessionProfile } from './profile-auth.js'
import { coachFromRequest } from './coach-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { normalizeLicense, licenseHint } from '../shared/competition-license.js'
import { analyticsRows } from './analytics-rows.js'
import { writeAuditLog } from './audit.js'
import { queueCategoryPush } from './web-push.js'
import { relayChanges } from '../shared/relay-changes.js'
import { readRelayPhoto } from './swim-relay-photo.js'

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const meetFields = 'id,title,city,course,start:start_date,end:end_date,events,source,revision,updated_at'
const startFields = 'no:event_no,team,leg,time:seed,pool,changed_at'
const check = (condition,message,status=400) => {
  if (!condition) throw Object.assign(new Error(message), {status})
}
async function rows(query) {
  const result = await analyticsRows(query)
  check(result.ok && !result.truncated, 'Kunde inte hämta hela tävlingsunderlaget. Kontrollera SQL 179 och försök igen.',503)
  return result.json()
}
const validDate = s => typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s
function field(value,max,required=false) {
  check(typeof value==='string' && value.length<=max && (!required || value.trim()), 'Kontrollera tävlingens textfält.')
  return value.trim()
}
export function meetMeta(input) {
  check(input && validDate(input.start) && validDate(input.end) && input.start<=input.end,'Kontrollera tävlingsdatumen.')
  check(['lef','pdf','manual'].includes(input.source) && Array.isArray(input.events) && input.events.length && input.events.length<=500,'Kontrollera grenprogrammet.')
  const numbers = new Set()
  const events=input.events.map(e=>{
    check(Number.isInteger(e?.no) && e.no>0 && e.no<=99999 && !numbers.has(e.no) && Number.isInteger(e.legs) && e.legs>=1 && e.legs<=20,'Kontrollera grennummer och antal sträckor.')
    numbers.add(e.no)
    check(e.day==='' || (validDate(e.day) && e.day>=input.start && e.day<=input.end),'En gren ligger utanför tävlingens datum.')
    return {no:e.no,legs:e.legs,day:e.day,label:field(e.label,140,true),session:field(e.session,30)}
  })
  return {title:field(input.title,160,true),city:field(input.city,100),course:field(input.course,15),start:input.start,end:input.end,source:input.source,events}
}
export function meetStarts(starts,events,allowed,editing) {
  check(Array.isArray(starts) && starts.length && starts.length<=8000,'Välj minst en start och högst 8 000.')
  const people=new Set(), teams=new Map()
  const result=starts.map(s=>{
    const event=events.find(e=>e.no===s?.no)
    check(event && allowed.has(s.profileId),'Kontrollera profil och gren för varje start.')
    const key=s.profileId+'-'+s.no
    check(!people.has(key),'Samma simmare förekommer flera gånger i gren '+s.no+'.')
    people.add(key)
    const team=field(s.team,70).replace(/^lag\s*(\d+)$/i,'$1')
    if(event.legs>1){
      check(team && Number.isInteger(s.leg) && s.leg>0 && s.leg<=event.legs,'Kontrollera lag och sträcka.')
      const id=s.no+'-'+team
      if(!teams.has(id))teams.set(id,{legs:new Set(),count:event.legs})
      const positions=teams.get(id).legs
      check(!positions.has(s.leg),'Flera simmare är valda för samma sträcka.')
      positions.add(s.leg)
    }else check(!editing && !team && s.leg===0,'Här kan bara lagkapper ändras.')
    return {profile_id:s.profileId,event_no:s.no,team,leg:s.leg,seed:editing?'':field(s.time,20),pool:editing?'':field(s.pool,12)}
  })
  if(editing)for(const {legs,count} of teams.values())check(legs.size===count,'Välj en simmare på varje sträcka.')
  return result
}

async function personal(request,setting,action,body){
  const me=await getSessionProfile(request)
  check(me && !me.is_test_profile,'Logga in med din simmarprofil.',401)
  requireModule('meets',setting,me.training_group)
  if(action==='list'){
    // Older clients and explicit relay links still need access to the full list.
    const scope=request.query?.meetWindow
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})
    const filter=scope==='past'?'&meet.end_date=lt.'+today:scope==='current'?'&meet.end_date=gte.'+today:''
    const relation=filter?'meet:swim_meets!inner':'meet:swim_meets'
    const starts=await rows('swim_meet_starts?profile_id=eq.'+me.id+'&select='+startFields+','+relation+'('+meetFields+')'+filter+'&order=meet_id,event_no')
    const byId=new Map()
    for(const {meet,...start} of starts){
      if(!byId.has(meet.id))byId.set(meet.id,{...meet,events:[],starts:[]})
      const entry=byId.get(meet.id)
      entry.events.push(meet.events.find(e=>e.no===start.no))
      entry.starts.push(start)
    }
    return {meets:[...byId.values()].sort((a,b)=>a.start.localeCompare(b.start))}
  }
  const path='swimmer_license_proposals?profile_id=eq.'+me.id
  if(action==='proposal')return {proposal:(await rows(path+'&select=license_code&order=profile_id'))[0]?.license_code || ''}
  check(action==='propose','Åtkomst saknas.',403)
  const value=normalizeLicense(body.license)
  check(body.license===null || value,licenseHint)
  const result=await (value ? supabaseRequest('swimmer_license_proposals?on_conflict=profile_id',{
    method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({profile_id:me.id,license_code:value})
  }) : supabaseRequest(path,{method:'DELETE'}))
  check(result.ok,'Kunde inte spara förslaget.',503)
  return {proposal:value}
}

async function coachData(request,setting,action,body){
  const actor=coachFromRequest(request)
  check(actor?.sub,'Logga in med tränarkonto.',403)
  requireModule('meets',setting)
  const lead=['head_coach','superadmin'].includes(actor.role)
  if(!lead){
    const [account]=await rows('coach_accounts?id=eq.'+encodeURIComponent(actor.sub)+'&status=eq.active&role=eq.coach&select=navigation_assignment&order=id')
    check(account?.navigation_assignment?.coach?.meets===true,'Simtävlingar är inte tilldelat ditt konto.',403)
    check(['list','read','update'].includes(action),'Endast huvudtränare och superadmin kan hantera importen.',403)
  }
  const active=await rows('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select=id,display_name,training_group,ai_analysis_status&order=id')
  const roster=active.filter(p=>moduleAllowsGroup(setting,p.training_group))
    .map(p=>({id:p.id,name:p.display_name,group:p.training_group,ai:p.ai_analysis_status==='approved'}))
  const allowed=new Set(roster.map(p=>p.id))
  if(action==='list'){
    const [meets,proposals]=await Promise.all([
      rows('swim_meets?select='+meetFields+'&order=start_date.desc,id'),
      lead ? rows('swimmer_license_proposals?select=profile_id,license_code&order=profile_id') : []
    ])
    const selected=meets.find(m=>m.id===request.query.meetId) || meets.findLast(m=>m.end>=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Stockholm'})) || meets[0]
    check(!request.query.meetId || request.query.meetId===selected?.id,'Tävlingen finns inte kvar. Ladda om vyn.',409)
    const starts=selected ? await rows('swim_meet_starts?meet_id=eq.'+selected.id+'&select=profileId:profile_id,'+startFields+'&order=event_no,profile_id') : []
    return {lead,roster,meets,selected:selected?.id,starts:starts.filter(s=>allowed.has(s.profileId)),proposals:proposals.filter(p=>allowed.has(p.profile_id))}
  }
  if(action==='match'){
    check(Array.isArray(body.licenses) && body.licenses.length<=2000,'Ogiltig licenslista.')
    const [records,proposals]=await Promise.all([
      rows('swimmer_competition_licenses?select=profile_id,license_code,verified_at&order=profile_id'),
      rows('swimmer_license_proposals?select=profile_id,license_code&order=profile_id'),
    ])
    const lookup=new Map(records.map(r=>[r.license_code,r]))
    const pending=new Set(proposals.filter(r=>allowed.has(r.profile_id)).map(r=>r.license_code))
    const activeIds=new Set(active.map(p=>p.id))
    const matches=body.licenses.map(value=>{
      const license=normalizeLicense(value)
      if(!license)return {reason:'invalid'}
      const record=lookup.get(license)
      if(!record)return {reason:pending.has(license)?'pending':'missing'}
      if(!activeIds.has(record.profile_id))return {reason:'inactive'}
      if(!allowed.has(record.profile_id))return {reason:'group'}
      if(!record.verified_at)return {reason:'unverified',reviewId:record.profile_id}
      return {id:record.profile_id}
    })
    return {ids:matches.map(m=>m.id || ''),issues:matches.map(m=>m.reason?m:null),roster}
  }
  if(action==='read')return readRelayPhoto(request,roster)
  check(['publish','update','delete'].includes(action),'Okänd tävlingsåtgärd.')
  const editing=action!=='publish'
  if(editing)check(typeof body.id==='string' && uuid.test(body.id) && Number.isSafeInteger(body.revision),'Välj en tävling.')
  const stale='Tävlingen har ändrats. Ladda om och kontrollera den senaste uppställningen.'
  let id=body.id
  if(action==='delete'){
    const r=await supabaseRequest('swim_meets?id=eq.'+id+'&revision=eq.'+body.revision+'&select=id',{method:'DELETE',headers:{Prefer:'return=representation'}})
    check(r.ok && (await r.json()).length,stale,409)
  }else{
    const meta=editing ? {id,revision:body.revision} : meetMeta(body.meta)
    let events=meta.events
    if(editing){
      const [current]=await rows('swim_meets?id=eq.'+id+'&revision=eq.'+body.revision+'&select='+meetFields+'&order=id')
      check(current,stale,409)
      events=current.events
      if(body.addEvents?.length){
        check(Array.isArray(body.addEvents) && body.addEvents.every(e=>e?.legs>1 && body.starts?.some(s=>s.no===e.no)),'Lägg bara till nya lagkappsgrenar med full uppställning.')
        events=meetMeta({...current,events:[...current.events,...body.addEvents]}).events
        meta.add_events=events.slice(current.events.length)
      }
    }
    const starts=meetStarts(body.starts,events,allowed,editing)
    // The RPC rejects stale revisions, so this snapshot only generates alerts if
    // nobody else has published in the meantime. Never trust a client recipient list.
    let changes
    if(editing){
      const previous=await rows('swim_meet_starts?meet_id=eq.'+id+'&leg=gt.0&select=profileId:profile_id,no:event_no,team,leg&order=event_no,profile_id')
      changes=relayChanges(previous,starts.map(s=>({profileId:s.profile_id,no:s.event_no,team:s.team,leg:s.leg})))
      if(!changes.size)return {id,unchanged:true}
    }
    const r=await supabaseRequest('rpc/save_swim_meet',{method:'POST',body:JSON.stringify({p_meta:meta,p_starts:starts,p_allowed:[...allowed]})})
    const data=await r.json()
    if(!r.ok){
      check(data.code!=='PT409',stale,409)
      check(data.code!=='PT403','En sträcka tillhör en simmare utanför aktiva grupper. Kontakta huvudtränaren.',403)
      check(data.code!=='23505',editing?'En simmare finns i ett annat lag i samma gren. Ändra båda lagen tillsammans.':'Tävlingen är redan publicerad. Ändra lagkapperna i den befintliga tävlingen.',409)
      check(false,'Kunde inte spara. Kontrollera underlaget och försök igen.',503)
    }
    id=data
    if(changes?.size)queueCategoryPush({category:'relayChanges',id,changes})
  }
  await writeAuditLog(request,{eventType:'swim_meet_'+action,role:'coach',details:{coachAccountId:actor.sub,meetId:id}})
  return {id}
}

export async function handleSwimMeets(request,response){
  try{
    const role=getRole(request.headers['x-simkoll-code'])
    check(role==='coach' || role==='swimmer','Logga in igen.',401)
    const body=request.body || {}
    const action=request.method==='GET' ? 'list' : request.method==='POST' && String(body.action).replace(/^swim-meet-/,'')
    check(action && (request.method==='GET' || (action!=='list' && String(body.action).startsWith('swim-meet-'))),'Ogiltigt anrop.',405)
    const {modules}=await loadClubSettings()
    const result=await (role==='swimmer'?personal:coachData)(request,modules.meets,action,body)
    return sendJson(response,200,result)
  }catch(error){
    return sendJson(response,error.status || 503,{error:error.status ? error.message : 'Kunde inte läsa tävlingsinformationen. Försök igen.'})
  }
}
