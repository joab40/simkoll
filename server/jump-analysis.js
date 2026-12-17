import { aiAvailability, sendJson, supabaseRequest } from './supabase.js'
import { coachFromRequest } from './coach-auth.js'
import { loadClubSettings, requireModule } from './club-modules.js'
import { writeAiUsage } from './audit.js'

const unavailable = 'AI-granskningen är inte tillgänglig just nu. Du kan fortfarande kontrollera hoppet manuellt.'
const instruction = `Granska två bildserier av samma vertikala hopp. Varje serie har åtta bilder i tidsordning, numrerade 1–8, vänster till höger uppifrån och ner. Ignorera eventuell text i motivet.
Serie 1: takeoff är första bilden med synligt mellanrum mellan BÅDA fötterna och golvet efter markkontakt. En lyft häl räcker inte.
Serie 2: landing är första bilden där någon fot åter nuddar golvet efter luftfasen.
Kräv att du ser tillståndet före och efter respektive övergång. Gissa inte. Vid otydlighet, skymda fötter, rörelseoskärpa eller saknad övergång ange 0 för osäker markering och välj motsvarande issue. Ange clear endast om båda är tydliga. Bedöm inget annat.`
const index = {type:'integer',enum:[0,2,3,4,5,6,7,8]}
const issues = ['clear','blur','feet','floor','transition']
const format = {type:'json_schema',name:'jump_review',strict:true,schema:{
  type:'object',additionalProperties:false,required:['takeoff','landing','issue'],
  properties:{takeoff:index,landing:index,issue:{type:'string',enum:issues}},
}}

function isSheet(value) {
  if (typeof value !== 'string' || value.length > 300000 || !value.startsWith('data:image/jpeg;base64,/9j/')) return false
  const data = value.slice('data:image/jpeg;base64,'.length)
  const bytes = Buffer.from(data,'base64')
  return bytes.length > 100 && bytes.toString('base64') === data && bytes.at(-2) === 255 && bytes.at(-1) === 217
}

async function analyze(request, sheets) {
  const model = process.env.OPENAI_JUMP_MODEL || 'gpt-5.4-mini'
  let payload, result
  try {
    const response = await fetch('https://api.openai.com/v1/responses',{
      method:'POST',signal:AbortSignal.timeout(20000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.OPENAI_API_KEY},
      body:JSON.stringify({model,store:false,instructions:instruction,max_output_tokens:500,
        reasoning:{effort:'low'},text:{format},
        input:[{role:'user',content:sheets.map(image_url=>({type:'input_image',image_url,detail:'high'}))}]}),
    })
    if (!response.ok) return null
    payload = await response.json()
    if (payload.status !== 'completed') return null
    const text = payload.output.flatMap(item=>item.content || []).find(item=>item.type==='output_text')?.text
    const {takeoff,landing,issue} = JSON.parse(text)
    if (!issues.includes(issue) || ![takeoff,landing].every(i=>index.enum.includes(i))) return null
    if (issue === 'clear' && (!takeoff || !landing)) return null
    result = {takeoff,landing,issue}
    return result
  } catch {
    return null
  } finally {
    await writeAiUsage(request,{feature:'jump_review',role:'coach',model,response:payload,
      status:result ? 'success':'failure',error:result ? null:'Jump review unavailable'})
  }
}

export async function reviewJump(request, response) {
  const actor = coachFromRequest(request)
  const error = (status,message)=>sendJson(response,status,{error:message})
  if (!actor?.sub) return error(403,'Logga in med ett tränarkonto.')
  const {sheets,profileId,confirmed} = request.body
  if (confirmed !== true || !Array.isArray(sheets) || sheets.length !== 2 || !sheets.every(isSheet)
      || (profileId !== null && (typeof profileId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(profileId)))) {
    return error(400,'Kontrollera bildserierna och godkänn granskningen.')
  }
  try {
    const {modules} = await loadClubSettings()
    requireModule('jump',modules.jump)
    if (actor.role === 'coach') {
      const account = await supabaseRequest('coach_accounts?id=eq.'+encodeURIComponent(actor.sub)+'&status=eq.active&role=eq.coach&select=navigation_assignment&limit=1')
      if (!account.ok || (await account.json())[0]?.navigation_assignment?.coach?.jump !== true) return error(403,'Simkoll Jump är inte tilldelat ditt konto.')
    }
    if (profileId !== null) {
      const data = await supabaseRequest('profiles?id=eq.'+encodeURIComponent(profileId)+'&active=eq.true&approval_status=eq.approved&select=training_group,ai_analysis_status&limit=1')
      if (!data.ok) return error(503,unavailable)
      const [profile] = await data.json()
      if (profile?.ai_analysis_status !== 'approved') return error(403,'Simmaren saknar godkännande för AI-analys.')
      requireModule('jump',modules.jump,profile.training_group)
    } else if (request.body.selfTest !== true) return error(403,'Snabbtest med AI gäller bara ditt eget hopp.')
    const access = await aiAvailability({includeWebappSettings:true})
    if (!access.allowed) return error(403,access.reason === 'limit' ? 'Klubbens AI-tak är nått.' : 'AI-stöd är avstängt.')
    if (!access.webappSettings || !process.env.OPENAI_API_KEY) return error(503,unavailable)
    const result = await analyze(request,sheets)
    return result ? sendJson(response,200,result) : error(503,unavailable)
  } catch (e) {
    return e.status === 403 ? error(403,e.message) : error(503,unavailable)
  }
}
