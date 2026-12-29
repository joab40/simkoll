import { randomUUID } from 'node:crypto'
import { supabaseRequest } from './supabase.js'
import { validBetaProfileId as uuid } from './game-beta.js'

export const chatKey='swim_legends_chat_pilot'
export const hangoutKey='swim_legends_hangout'
export const roomKey='swim_legends_room_ai'
const table='swim_legends_pilots'
const path=key=>table+'?setting_key=eq.'+key

function unavailable(status){
  const message=status===404?'Kör SQL 215 för de privata testerna i Swim Legends.':'Kunde inte läsa eller spara det privata testet.'
  throw Object.assign(new Error(message),{status:503})
}

// Fail closed for the opt-in pilots without blocking the base game.
export async function readPilot(key,optional=false){
  try{
    const res=await supabaseRequest(path(key)+'&select=setting_value&limit=1')
    if(!res.ok)unavailable(res.status)
    return (await res.json())[0]?.setting_value
  }catch(e){
    if(optional)return undefined
    if(e.status===503)throw e
    unavailable()
  }
}

// Insert once, then compare-and-swap. No stale request can reopen a disabled
// pilot, overwrite newly saved preferences or restore a closed meeting.
export async function storePilot(key,previous,fields){
  if(previous&&!uuid(previous.revision))unavailable()
  const value={...fields,revision:randomUUID()}
  const res=await supabaseRequest(previous?path(key)+'&setting_value->>revision=eq.'+previous.revision:table,{
    method:previous?'PATCH':'POST',headers:{Prefer:'return=representation'},
    body:JSON.stringify({...(previous?{}:{setting_key:key}),setting_value:value,updated_at:new Date().toISOString()}),
  })
  if(res.status===409)return null
  if(!res.ok)unavailable(res.status)
  return (await res.json()).length?value:null
}
