import { pooled } from '../shared/legends-training.js'

// Both coach tools credit the same reserve. Keep the start revision so
// a round in progress can finish even after several consecutive grants.
export function creditPlayer(state,revision,{coins,energy}){
  const next={...state}
  if(coins)next.giftCoins=(state.giftCoins??0)+coins
  if(energy){
    next.reserve={shared:pooled(state.reserve)+energy}
    next.giftEnergy=(state.giftEnergy??0)+energy
  }
  if(![next.giftCoins??0,next.giftEnergy??0,pooled(next.reserve)].every(Number.isSafeInteger)){
    throw Object.assign(new Error('Kontrollera spelarens saldo.'),{status:409})
  }
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return next
}
