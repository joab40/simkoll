import { readPoolFile } from '../shared/swim-file.js'
import { sendJson } from './supabase.js'
import { getSessionProfile } from './profile-auth.js'

const origin='https://personal.connectapi.garmin.com'
const fallback='Det gick inte att läsa från Garmin Connect. Försök igen eller öppna en FIT-fil i Passreplay.'
class ImportError extends Error {}

// One manual request, one swimmer. Neither credential, the activity list nor
// the original file should be persisted, logged, cached or sent to the client.
async function latestSwim(key) {
  const signal=AbortSignal.timeout(18000)
  async function request(path,authorization,method='GET') {
    const response=await fetch(origin+path,{
      method,headers:{Authorization:authorization},redirect:'error',cache:'no-store',signal,
    })
    if(response.status===401||response.status===403)throw new ImportError('Garmin nekade åtkomst. Kontrollera din personliga API-nyckel och dess giltighetstid.')
    if(response.status===429)throw new ImportError('Garmin har fått för många förfrågningar. Vänta en stund innan du försöker igen.')
    if(!response.ok)throw new ImportError(fallback)
    return response
  }
  const auth=await request('/personalapitoken-service/personal-api/personal-api-key/token','ApiKey '+key,'POST')
  const token=(await auth.text()).trim()
  if(!/^[a-zA-Z0-9._~-]+$/.test(token))throw new ImportError(fallback)
  const bearer='Bearer '+token
  const activities=await request('/activitylist-service/activities/search/activities?activityType=swimming&activitySubType=lap_swimming&sortOrder=desc&limit=1',bearer)
  const rows=await activities.json()
  if(!Array.isArray(rows))throw new ImportError(fallback)
  if(!rows.length)throw new ImportError('Anslutningen fungerar. Garmin hittade inga synkade bassängpass.')
  const {activityId,startTimeLocal,activityType}=rows[0]
  if(!/^\d{1,19}$/.test(String(activityId))||activityType?.typeKey!=='lap_swimming')throw new ImportError('Garmin hittade inget läsbart bassängpass.')
  const file=await request('/download-service/files/activity/'+activityId,bearer)
  const chunks=[]
  let size=0
  for await (const chunk of file.body) {
    size+=chunk.length
    if(size>5*1024*1024)throw new ImportError('Garmin-filen är större än 5 MB.')
    chunks.push(chunk)
  }
  const date=/^\d{4}-\d{2}-\d{2}/.exec(startTimeLocal)?.[0]
  const workout=await readPoolFile(new Blob(chunks)).catch(()=>{
    throw new ImportError('Anslutningen fungerar, men det senaste passet saknar läsbara längdtider i en 25- eller 50-metersbassäng.')
  })
  return {date,...workout}
}

export async function testGarmin(request,response,role) {
  if(role!=='swimmer')return sendJson(response,403,{error:'Testet kräver din egen simmarprofil.'})
  const profile=await getSessionProfile(request)
  if(!profile?.terms_accepted_at || request.body.profileId!==profile.id)return sendJson(response,403,{error:'Logga in på din egen simmarprofil och godkänn villkoren.'})
  const {key}=request.body
  if(typeof key!=='string'||!/^[!-~]{1,2048}$/.test(key))return sendJson(response,400,{error:'Ange din personliga Garmin-nyckel.'})
  try {
    const workout=await latestSwim(key)
    return sendJson(response,200,{workout})
  } catch(error) {
    return sendJson(response,502,{error:error instanceof ImportError?error.message:fallback})
  }
}
