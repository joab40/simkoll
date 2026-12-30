import { chatKey,readPilot,storePilot } from './legends-pilots.js'
import { supabaseRequest } from './supabase.js'
import { validBetaProfileId as uuid } from './game-beta.js'
import { memoryError,memoryFacts } from '../shared/legends-chat.js'
import { stockholmDate } from './profile-auth.js'
import { writeAuditLog } from './audit.js'

const conflict='Testet har ändrats. Öppna modulen Swim Legends igen.'
function fail(message,status=403){throw Object.assign(new Error(message),{status})}
async function read(query){
  const res=await supabaseRequest(query)
  if(!res.ok)fail('Kunde inte kontrollera det privata testet.',503)
  return res.json()
}

// Never select a swimmer by name or by an ID supplied by the browser. Before
// the first activation require a single active superadmin or an explicit owner.
export async function manageChatPilot(request,actor){
  if(actor?.role!=='superadmin'||!uuid(actor.sub))fail('Endast superadmin kan hantera det privata testet.')
  const current=await readPilot(chatKey)
  const owner=process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID||current?.owner
  if(owner&&owner!==actor.sub)fail('Testet är reserverat för ett annat tränarkonto.')
  const accounts=await read('coach_accounts?status=eq.active&role=eq.superadmin'+(owner?'&id=eq.'+actor.sub:'')+
    '&select=id,linked_profile_id&limit=2')
  if(!owner&&accounts.length>1)fail('Det finns flera superadmin. Ange ditt tränarkontos ID i SIMKOLL_LEGENDS_CHAT_COACH_ID på servern för att välja testägare.')
  if(accounts.length!==1||accounts[0].id!==actor.sub)fail('Kunde inte verifiera testägaren.')
  const profileId=accounts[0].linked_profile_id
  if(!uuid(profileId)||request.body.profileId!==profileId)fail('Kontrollera kopplingen under Min simmarprofil.',409)
  if(current&&(current?.owner!==actor.sub||current.profileId!==profileId||!uuid(current.revision)))
    fail('Testet är låst till den ursprungliga simmarprofilen.')
  if(request.body.action==='chat-pilot-status')return {enabled:current?.enabled===true,revision:current?.revision??null}
  const {revision,enabled}=request.body
  if(typeof enabled!=='boolean')fail('Välj om testet ska vara på eller av.',400)
  if(revision!==(current?.revision??null))fail(conflict,409)
  if(enabled){
    const [profile]=await read('profiles?id=eq.'+profileId+'&active=eq.true&approval_status=eq.approved&select=id,is_test_profile,assistant_enabled,terms_accepted_at&limit=1')
    if(profile?.id!==profileId||profile.is_test_profile||!profile.terms_accepted_at)fail('Du behöver en aktiv simmarprofil som kan använda Swim Legends.')
    if(profile.assistant_enabled===false)fail('Aktivera Simkoll-assistenten för din profil först.')
  }
  // One fixed database key, with insert-only first activation. Disabling the
  // pilot retains the binding so a later account link cannot inherit access.
  const value=await savePilot(current,{owner:actor.sub,profileId,enabled,...(current?.memory&&{memory:current.memory})},conflict)
  await writeAuditLog(request,{eventType:'legends_chat_pilot',role:'coach',profileId,details:{enabled}})
  return {enabled,revision:value.revision}
}

export async function hasChatPilot(profile,setting,studio){
  if(setting?.enabled!==true||!uuid(setting.owner)||!uuid(setting.revision)||
     !uuid(profile.id)||profile.id!==setting.profileId||profile.assistant_enabled===false||
     studio?.dialogue?.value?.enabled===false)return false
  const owner=process.env.SIMKOLL_LEGENDS_CHAT_COACH_ID
  if(owner&&setting.owner!==owner)return false
  try{
    const [linked]=await read('coach_accounts?id=eq.'+setting.owner+'&status=eq.active&role=eq.superadmin&linked_profile_id=eq.'+
      profile.id+'&select=id,linked_profile_id&limit=1')
    return linked?.id===setting.owner&&linked.linked_profile_id===profile.id
  }catch{return false}
}
async function savePilot(current,fields,stale){
  const value=await storePilot(chatKey,current,fields)
  if(!value)fail(stale,409)
  return value
}

// The pilot is bound to one account. Memories additionally belong to one
// career, so a newly created swimmer never inherits a previous character.
export function savedFacts(pilot,gameId){
  const memo=pilot.memory
  if(!memo||memo.gameId!==(gameId??null)||memoryError(memo.facts))return {}
  return memoryFacts(memo.facts)
}
function personalMemory(pilot,gameId){
  const facts=savedFacts(pilot,gameId)
  return {revision:pilot.revision,facts,
    ...(pilot.memory?.learned===stockholmDate()&&Object.keys(facts).length>0&&{taught:true})}
}

export async function avatarMemory(body,pilot,filter,notebook,career){
  const fields=body.mode==='career'?'club_key,club_group':body.mode==='book'?'club_key,lessons:training_state->techniqueMemory':'profile_id'
  const [player]=await read('swim_legends_players?profile_id=eq.'+pilot.profileId+filter+'&select='+fields+'&limit=1')
  if(!player)fail('Öppna din avatar på nytt.',409)
  if(body.mode==='career')return career(player,body.topic)
  if(body.mode==='book')return {...personalMemory(pilot,body.gameId),today:stockholmDate(),...await notebook(player)}
  if(body.mode==='load')return personalMemory(pilot,body.gameId)
  if(body.mode!=='save')fail('Välj vad avataren ska minnas.',400)
  const stale='Minnet har ändrats. Öppna Mitt minne igen.'
  if(body.revision!==pilot.revision)fail(stale,409)
  const error=memoryError(body.facts)
  if(error)fail(error,400)
  const facts=memoryFacts(body.facts)
  const {owner,profileId,enabled}=pilot
  const previous=savedFacts(pilot,body.gameId)
  const learned=Object.entries(facts).some(([k,v])=>previous[k]!==v)?stockholmDate():pilot.memory?.learned
  const memory=Object.keys(facts).length?{gameId:body.gameId??null,facts,learned}:null
  const saved=await savePilot(pilot,{owner,profileId,enabled,...(memory&&{memory})},stale)
  return personalMemory(saved,body.gameId)
}
