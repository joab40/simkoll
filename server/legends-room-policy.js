import { roomCapacity,roomReserve } from '../shared/legends-room.js'
import { validBetaProfileId as uuid } from './game-beta.js'

export const validLimits=({perPlayer,tokens})=>Number.isSafeInteger(perPlayer)&&perPlayer>=1&&perPlayer<=4&&
  Number.isSafeInteger(tokens)&&tokens>=roomReserve&&tokens<=50000

// Only opaque keys on a current, bounded pilot roster. A swimmer's normal
// club visibility and PB permissions are independent of this temporary scope.
export function roomMember(state,id){
  const ids=state?.allowed
  return state?.enabled===true&&validLimits(state)&&uuid(state.config)&&Array.isArray(ids)&&
    ids.length>=2&&ids.length<=roomCapacity&&ids.every(uuid)&&new Set(ids).size===ids.length&&ids.includes(id)
}
export const inBetaGroup=(state,id)=>state?.betaAcross===true&&roomMember(state,id)
export const mutual=(state,a,b)=>a&&b&&(a.club_group===b.club_group||
  a.club_friends===true&&b.club_friends===true||inBetaGroup(state,a.club_key)&&inBetaGroup(state,b.club_key))

export function permission(state,id){
  if(state?.offline!==true||!roomMember(state,id))return null
  const grant=state.grants?.[id]
  // SQL 215 rotates the configuration when another member leaves. A pause
  // must survive that change, but a seven-day permission must never do so.
  return grant?.config===state.config||grant?.until===0?grant:null
}

// A trainer-managed test is not a swimmer grant. Do not write an approval on
// anyone's behalf. An explicit pause wins, including over a later budget edit.
export function permitted(state,id,now){
  if(state?.offline!==true||!roomMember(state,id))return false
  const choice=permission(state,id)
  return state.betaAutomatic===true?choice?.until!==0:choice?.until>now
}
export function keepPauses(state,allowed,config){
  const paused=allowed.filter(id=>state?.grants?.[id]?.until===0)
  return paused.length?{grants:Object.fromEntries(paused.map(id=>[id,{...state.grants[id],config}]))}:{}
}
