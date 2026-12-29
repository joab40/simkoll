import { pairError,scenes,speechLimits } from '../shared/legends-dialogue.js'
import { aiAvailability } from './supabase.js'
import { writeAiUsage } from './audit.js'

function fail(message,status=400){throw Object.assign(new Error(message),{status})}
const pair={type:'object',additionalProperties:false,required:['coach','avatar'],
  properties:{coach:{type:'string'},avatar:{type:'string'}}}
const format={type:'json_schema',name:'swim_legends_dialogue',strict:true,
  schema:{type:'object',additionalProperties:false,required:['first','second'],properties:{first:pair,second:pair}}}
const instruction=[
  'Skriv två olika korta replikskiften för barn och ungdomar i simspelet Swim Legends. Skriv naturlig svenska.',
  'Tränaren är en lugn och uppmuntrande spelfigur. Skriv högst '+speechLimits.coach+' tecken.',
  'Avataren svarar i jagform med varm humor, gärna ett skämt om simhallen. Högst '+speechLimits.avatar+' tecken.',
  'Båda replikerna ska också fungera var för sig. Håll dig till den givna spelhändelsen. Hitta inte på resultat eller funktioner.',
  'Inga verkliga träningsråd, kostråd, kroppsvärderingar, medicinska råd, namn, kontaktuppgifter eller privata frågor.',
  'Inga uppmaningar att spela oftare, skuldkänslor, hot, hån, press eller köp. Ingen ska känna sig saknad eller övervakad.',
  'Använd bara bokstäver, mellanslag och enkla skiljetecken. Inga siffror, förkortningar, länkar, emoji, poäng eller belöningar.',
].join(' ')

export async function legendsAI(reserve=0){
  const {allowed,reason,limit,used}=await aiAvailability({failClosed:true})
  if(!allowed){
    if(reason==='unavailable')fail('Kunde inte kontrollera AI-budgeten. Försök igen senare.',503)
    fail(reason==='limit'?'Klubbens månadstak för AI är nått.':'AI-stöd är avstängt i Simkoll.',403)
  }
  if(limit&&used+reserve>limit)fail('Det finns för få tokens kvar i klubbens månadsbudget.',403)
  const key=process.env.OPENAI_API_KEY
  if(!key)fail('Servern saknar OpenAI-nyckel. De färdiga replikerna fungerar fortfarande.',503)
  return {key,model:process.env.OPENAI_LEGENDS_MODEL||'gpt-5.4-mini'}
}

// The studio sends only static event descriptions, never edits or player data.
// Free text is handled separately after verifying the private pilot.
export async function suggestDialogue(request,actor){
  if(!['superadmin','head_coach'].includes(actor.role))fail('Endast huvudtränare och administratörer kan skapa AI-förslag.',403)
  const {kind,scene}=request.body
  if(kind!=='dialogue'||typeof scene!=='string'||!Object.hasOwn(scenes,scene))fail('Välj en spelhändelse.')
  const {key,model}=await legendsAI()
  let response,ok=false
  try{
    const reply=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify({model,store:false,max_output_tokens:1200,instructions:instruction,
        ...(model.startsWith('gpt-5')&&{reasoning:{effort:'low'}}),
        input:'Spelhändelse i simhallen · '+scenes[scene].label,text:{format}}),
    })
    if(!reply.ok)fail('Kunde inte skapa förslag. Kontrollera klubbens AI-inställningar.',502)
    response=await reply.json()
    const content=response.output?.filter(row=>row.type==='message').flatMap(row=>row.content)
    if(response.status!=='completed'||content?.length!==1||content[0].type!=='output_text')throw new Error()
    const {first,second}=JSON.parse(content[0].text)
    const proposals=[first,second].filter(p=>!pairError(p))
    if(!proposals.length)fail('Förslagen följde inte textreglerna. Prova igen eller skriv egna repliker.',422)
    ok=true
    return {scene,proposals}
  }catch(error){
    if([502,422].includes(error.status))throw error
    fail('AI-förslaget kunde inte läsas. Dina repliker är oförändrade.',502)
  }finally{
    await writeAiUsage(request,{feature:'legends_dialogue',role:'coach',model:response?.model||model,
      response,status:ok?'success':'error',error:ok?null:'Kunde inte skapa repliker'})
  }
}
