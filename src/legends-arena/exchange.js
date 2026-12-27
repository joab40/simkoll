import { driveMs } from '../../shared/legends-exchange.js'

// Seconds relative to the incoming touch. Advance the backswing before
// the tap, then hold the loaded pose until the swimmer starts pushing.
// The normal relay skeleton releases the front foot at t === reaction.
export function exchangePose(rules,ms,tap){
  const t=(ms-rules.touch)/1000
  const push=Math.min(ms,tap??ms)-rules.touch
  return {
    t,
    incoming:t<0?t*2500/rules.touch:t,
    reaction:(Math.max(rules.first-rules.touch,push)+driveMs)/1000,
  }
}
