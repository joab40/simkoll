// These are visual controls, in arm strokes, degrees, percent, seconds
// and kicks per second. They never enter swimRace or the saved results.
export const standardTechnique=Object.freeze({
  first:2, interval:3, side:1, head:74, tuck:85, glide:0, kick:1.9, pull:0,
})

export const breakoutTime=(avatar,afterTurn)=>afterTurn?2.05:avatar===1?2.055:2.18
export const firstBreathClock=settings=>.61+settings.first*.5
export const pulloutTime=(afterTurn,settings)=>(afterTurn?.92:1.04)+settings.pull

// Index the breath by recovering arm. The second arm is half a cycle
// behind the first. Odd intervals switch sides without a phase jump.
export function crawlBreath(clock,settings){
  const first=firstBreathClock(settings)
  const n=Math.max(0,Math.round((clock-first)*2/settings.interval))
  const side=n*settings.interval%2?-settings.side:settings.side
  const delta=clock-first-n*settings.interval*.5
  const u=Math.max(0,1-Math.abs(delta)/(delta<0?.245:.205))
  return {side,amount:u*u*(3-2*u)}
}
