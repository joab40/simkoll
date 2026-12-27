import { waitMs } from './legends-academy.js'

// Game clock in simulated milliseconds. Slow practice stretches playback
// and input together. Only the server-issued round id determines the approach.
export const driveMs=320
export const cleanExchange=80
export const nextStroke={
  freestyle:'freestyle',backstroke:'breaststroke',breaststroke:'butterfly',butterfly:'freestyle',
}
export function exchangeRules(id,{stroke,calm}){
  const touch=2220+(waitMs(id)*157)%620
  return {stroke,touch,scale:calm?1.5:1,first:touch-850,last:touch+550}
}
export const exchangeRecord=({stroke,calm,guide})=>
  'exchange-'+stroke+(calm?'-calm':'')+(guide?'-guide':'')

export function exchangeResult({touch},tap){
  const release=tap+driveMs
  const gap=release-touch
  return {release,gap,clean:gap>=0&&gap<=cleanExchange,end:Math.max(touch+450,release+920)}
}

// A negative gap is a false start. It never consumes energy or sets a best.
export function scoreExchange(round,moves,elapsed){
  if(!Array.isArray(moves)||moves.length!==1||!Number.isInteger(moves[0]))return null
  const rules=exchangeRules(round.id,round.exchange)
  const [tap]=moves
  if(tap<rules.first||tap>rules.last)return null
  const {gap,clean,end}=exchangeResult(rules,tap)
  if(gap<0||!(elapsed>=end*rules.scale-100&&elapsed<7200000))return null
  return {score:1000-gap,hits:Number(clean),saves:0,gap}
}
