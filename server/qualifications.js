import { matchQualificationClass } from './qualification-tempus.js'
import { getRole, sendJson, supabaseRequest } from './supabase.js'
import { getSessionProfile } from './profile-auth.js'
import { coachFromRequest } from './coach-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { analyticsRows } from './analytics-rows.js'
import { checkedMeet, compareQualification, qualificationClasses } from '../shared/qualifications.js'
import { isTimeId } from '../shared/swim-times.js'
import { writeAuditLog } from './audit.js'
import { readTempusSync } from './tempus-results.js'

function check(test, message, status=400) {
  if (!test) throw Object.assign(new Error(message), {status})
}

async function rows(query, maxRows) {
  const result = await analyticsRows(query, supabaseRequest, { maxRows })
  check(result.ok && !result.truncated, 'Kunde inte läsa hela kvalunderlaget. Kontrollera SQL 180 och försök igen.', 503)
  return result.json()
}

async function classData(profiles) {
  const linked = profiles.filter(p=>p.tempus_id)
  const data = new Map()
  for (let i=0;i<linked.length;i+=50) {
    const group = linked.slice(i,i+50)
    const result = await supabaseRequest('qualification_tempus?profile_id=in.('+group.map(p=>p.id).join(',')+
      ')&select=profile_id,tempus_id,birth_year,division')
    check(result.ok,'Kunde inte läsa klassuppgifterna. Kontrollera SQL 181.',503)
    for (const row of await result.json()) {
      if (group.some(p=>p.id===row.profile_id && String(p.tempus_id)===row.tempus_id)) data.set(row.profile_id,row)
    }
  }
  return data
}

async function resultsFor(ids) {
  const byId = new Map()
  // PB needs all seasons. Only read assigned swimmers, in bounded parallel
  // batches. The response to the client contains just the two best finishes.
  async function readGroup(group) {
    const results = await rows('competition_results?source=eq.tempus&profile_id=in.('+group.join(',')+
      ')&select=profile_id,event,pool,swim_time,result_time,result_date,competition_name,source&order=result_date.desc,id', 50000)
    for (const result of results) {
      if (!group.includes(result.profile_id)) continue
      if (!byId.has(result.profile_id)) byId.set(result.profile_id,[])
      byId.get(result.profile_id).push(result)
    }
  }
  const groups = []
  for (let i=0; i<ids.length; i+=10) groups.push(ids.slice(i,i+10))
  for (let i=0; i<groups.length; i+=4) await Promise.all(groups.slice(i,i+4).map(readGroup))
  return byId
}

const fields = 'id,title,season,starts,ends,standards'
async function personal(request, setting) {
  check(request.method==='GET','Endast tränare kan ändra Kvalkollen.',403)
  const me = await getSessionProfile(request)
  check(me?.terms_accepted_at && !me.is_test_profile,'Logga in med din simmarprofil.',403)
  requireModule('qualifications',setting,me.training_group)
  const links = await rows('qualification_classes?profile_id=eq.'+me.id+'&visible=eq.true&select=profile_id,visible,category,meet:qualification_meets('+fields+')&order=meet_id')
  const visible = links.filter(({visible,profile_id,meet,category}) =>
    visible && profile_id===me.id && meet && qualificationClasses(meet.standards).includes(category))
  const results = visible.length ? (await resultsFor([me.id])).get(me.id) || [] : []
  const meets = visible.map(({meet,category}) => {
    const {id,title,season,starts,ends} = meet
    return {id,title,season,starts,ends,category,events:compareQualification(meet,category,results)}
  })
  return {meets:meets.sort((a,b)=>b.ends.localeCompare(a.ends))}
}

async function coach(request, setting) {
  const actor = coachFromRequest(request)
  check(actor?.sub,'Logga in med ditt tränarkonto.',403)
  const lead = ['superadmin','head_coach'].includes(actor.role)
  if (!lead) {
    const [account] = await rows('coach_accounts?id=eq.'+encodeURIComponent(actor.sub)+'&status=eq.active&role=eq.coach&select=navigation_assignment&order=id')
    check(actor.role==='coach' && account?.navigation_assignment?.coach?.qualifications===true,'Kvalkollen är inte tilldelad ditt konto.',403)
  }
  const body = request.body || {}
  const read = request.method==='GET'
  const action = read ? 'list' : body.action
  check(read || request.method==='POST' && ['qualification-create','qualification-delete','qualification-class','qualification-visibility'].includes(action),'Ogiltig åtgärd.')
  const {meetId,profileId} = read ? request.query : body
  const audit = () => writeAuditLog(request,{eventType:action,role:'coach',details:{coachAccountId:actor.sub,meetId,profileId}})
  if (action==='qualification-create') {
    check(lead,'Endast huvudtränare och superadmin kan skapa kvaltävlingar.',403)
    check(body.reviewed===true,'Kontrollera kvaltider och period innan du sparar.')
    let data
    try { data = checkedMeet(body.meet) } catch (error) { check(false,error.message) }
    const result = await supabaseRequest('qualification_meets?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(data)})
    check(result.status!==409,'Tävlingen finns redan för det året.',409)
    check(result.ok,'Kunde inte spara tävlingen. Kontrollera SQL 180.',503)
    const [saved] = await result.json()
    await audit()
    return {id:saved.id}
  }
  check(read && meetId===undefined || isTimeId(meetId),'Välj en tävling.')
  if (action==='qualification-delete') {
    check(lead,'Endast huvudtränare och superadmin kan ta bort kvaltävlingar.',403)
    const result = await supabaseRequest('qualification_meets?id=eq.'+meetId,{method:'DELETE'})
    check(result.ok,'Kunde inte ta bort tävlingen.',503)
    await audit()
    return {ok:true}
  }
  check(read && profileId===undefined || isTimeId(profileId),'Välj en simmare.')
  const [roster,meets] = await Promise.all([
    rows('profiles?active=eq.true&approval_status=eq.approved&is_test_profile=eq.false&select=id,training_group,tempus_id'+(profileId?'&id=eq.'+profileId:'')+'&order=id'),
    rows('qualification_meets?select='+fields+'&order=season.desc,ends.desc,id'),
  ])
  const allowed = new Set(roster.filter(p=>moduleAllowsGroup(setting,p.training_group)).map(p=>p.id))
  if (profileId) check(allowed.has(profileId),'Kvalkollen är inte aktiv för den här simmaren.',403)
  const meet = meetId ? meets.find(m=>m.id===meetId) : meets[0]
  check(!meetId || meet,'Tävlingen finns inte kvar. Uppdatera vyn.',409)
  if (read) {
    const summary = meets.map(({standards,...m})=>({...m,classes:qualificationClasses(standards)}))
    if (!meet) return {lead,meets:[],links:[]}
    const candidates = roster.filter(p=>allowed.has(p.id) && (!profileId || p.id===profileId))
    const [saved,details,sync] = await Promise.all([
      rows('qualification_classes?select=profile_id,meet_id,category,visible&'+
        (profileId?'profile_id=eq.'+profileId:'meet_id=eq.'+meet.id)+'&order=profile_id,meet_id'),
      classData(candidates),
      profileId ? null : readTempusSync(supabaseRequest).catch(() => null),
    ])
    const links = []
    const overrides = new Map(saved.map(l=>[l.profile_id+'/'+l.meet_id,l]))
    for (const entry of (profileId ? meets : [meet])) {
      for (const p of candidates) {
        const override = overrides.get(p.id+'/'+entry.id)
        const autoClass = matchQualificationClass(entry,details.get(p.id))
        if (override || autoClass) links.push({
          profile_id:p.id,meet_id:entry.id,autoClass,automatic:!override,
          category:override ? override.category : autoClass,visible:override?.visible===true,
        })
      }
    }
    if (profileId) {
      // The coach can compare saved results with the actual periods and limits
      // for this swimmer. Use the same class overrides as the qualification board.
      if (request.query.periods === 'true') {
        return { meets: meets.map(entry => {
          const category = links.find(link => link.meet_id === entry.id)?.category
          const standards = entry.standards.filter(s => s.category === category && !s.event.includes('×'))
          return { id: entry.id, title: entry.title, season: entry.season, starts: entry.starts, ends: entry.ends, category, standards }
        }) }
      }
      return { meets: summary, links }
    }
    const results = await resultsFor(links.filter(l=>l.category).map(l=>l.profile_id))
    const batch = sync?.batch
    const covered = batch?.complete && batch.profileCount > 0 &&
      candidates.every(p => !p.tempus_id || moduleAllowsGroup(batch,p.training_group))
    const historyStatus = sync?.complete === false || batch?.complete === false ? 'partial' : covered ? 'checked' : 'unverified'
    return {lead,meets:summary,meet,historyStatus,links:links.map(link=>({...link,events:compareQualification(meet,link.category,results.get(link.profile_id)||[])}))}
  }
  const {category,visible} = body
  const filter = 'qualification_classes?meet_id=eq.'+meet.id+'&profile_id=eq.'+profileId
  let result
  if (action==='qualification-class' && category==='') {
    // Restore automatic selection, withdrawing any earlier publication.
    result = await supabaseRequest(filter,{method:'DELETE'})
  } else {
    check((action==='qualification-class' && category===null) || qualificationClasses(meet.standards).includes(category),'Välj en individuell klass från kvaltabellen.')
    if (action==='qualification-class') {
      // An explicit choice (including no class) always wins over a sync.
      result = await supabaseRequest('qualification_classes?on_conflict=meet_id,profile_id',{method:'POST',
        headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({meet_id:meet.id,profile_id:profileId,category,visible:false})})
    } else if (body.automatic===true) {
      // Confirm the exact class reviewed by the coach. Never silently publish a changed match.
      const current = await classData(roster.filter(p=>p.id===profileId))
      check(visible===true && matchQualificationClass(meet,current.get(profileId))===category,'Tempus-klassen har ändrats. Uppdatera simmarkortet.',409)
      result = await supabaseRequest('qualification_classes',{method:'POST',
        body:JSON.stringify({meet_id:meet.id,profile_id:profileId,category,visible:true})})
      check(result.status!==409,'Klassen har redan ändrats. Uppdatera simmarkortet.',409)
    } else {
      check(typeof visible==='boolean','Välj synlighet.')
      result = await supabaseRequest(filter+'&category=eq.'+encodeURIComponent(category),{method:'PATCH',
        headers:{Prefer:'return=representation'},body:JSON.stringify({visible})})
      if (result.ok) check((await result.json()).length===1,'Klassen har ändrats. Ladda om simmarkortet.',409)
    }
  }
  check(result.ok,'Kunde inte spara inställningen.',503)
  await audit()
  return {ok:true}
}

export async function handleQualifications(request,response) {
  try {
    const role = getRole(request.headers['x-simkoll-code'])
    check(role==='coach' || role==='swimmer','Logga in igen.',401)
    const {modules} = await loadClubSettings()
    requireModule('qualifications', modules.qualifications)
    return sendJson(response,200,await (role==='coach'?coach:personal)(request,modules.qualifications))
  } catch (error) {
    return sendJson(response,error.status || 503,{error:error.status ? error.message : 'Kvalkollen kunde inte laddas. Försök igen.'})
  }
}
