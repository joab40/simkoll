import { apiRequest } from './api-request.js'

// Anonymous answers are sent without the profile cookie or the coach header.
// Only explicit signatures require an authenticated request.
export async function submitEvaluation(code,{ticket,id,version},answers,signComments=false) {
  const payload={ticket,id,version,answers}
  if (signComments) return saveEvaluation(code,'submit',{...payload,signComments:true})
  const res = await fetch('/api/community',{
    credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,action:'evaluation-submit'}),
  })
    .catch(()=>{throw new Error('Kontrollera din uppkoppling och försök igen.')})
  const data = await res.json().catch(()=>null)
  if (!res.ok || !data) throw new Error(data?.error||'Enkäten kunde inte nås. Försök igen.')
  return data
}

export const loadEvaluation = (code, view, id) => apiRequest('/api/community?evaluation='+view+
  (id ? '&id='+encodeURIComponent(id) : ''),code,{retry:false})
export const saveEvaluation = (code, action, data) => apiRequest('/api/community',code,{
  method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,action:'evaluation-'+action}),
})
export const evaluationDate = date => date && new Date(date+'T12:00:00Z').toLocaleDateString('sv-SE',{
  day:'numeric', month:'short',year:'numeric',timeZone:'Europe/Stockholm',
})
