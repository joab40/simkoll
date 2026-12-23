export { standardTechnique } from '../../shared/legends-technique.js'

export const breakoutTime=(avatar,afterTurn)=>afterTurn?2.05:avatar===1?2.055:2.18
export const firstBreathClock=settings=>.61+settings.first*.5
export const pulloutTime=(afterTurn,settings)=>(afterTurn?.92:1.04)+settings.pull

// Index the breath by recovering arm. The second arm is half a cycle
// behind the first. Odd intervals switch sides without a phase jump.
export function crawlBreath(clock,settings,interval=settings.interval){
  const first=firstBreathClock(settings)
  const n=Math.max(0,Math.round((clock-first)*2/interval))
  const side=n*interval%2?-settings.side:settings.side
  const delta=clock-first-n*interval*.5
  const u=Math.max(0,1-Math.abs(delta)/(delta<0?.245:.205))
  return {side,amount:u*u*(3-2*u)}
}

// These are visual presets for the game. A relay uses the swimmer's own
// leg distance. The long-distance profile keeps the original stroke.
const sprint={id:'sprint',name:'Shoulder driven',roll:.76,hipDamping:.78,incline:.044,skew:0,
  hint:'Axlarna växlar i jämn takt. Tidigt grepp och ett något högre bröstläge.'}
const gallop={id:'gallop',name:'Galopp',interval:2,roll:.69,hipDamping:.7,incline:.021,skew:.083,
  hint:'Lång–kort rytm. Andning på samma sida vartannat armtag och sex jämna bensparkar per cykel.'}
const distance={id:'catchup',name:'Catch-up',roll:.63,hipDamping:.63,incline:0,skew:0,
  hint:'Längre sträckning framåt. Den främre handen väntar in nästa armtag.'}
export const freestyleProfile=meters=>meters<=50?sprint:meters<=200?gallop:distance

// A smooth monotone re-timing with fixed endpoints. One cycle still takes
// exactly the same time. Mirror the accent with the first breathing arm.
export function strokeClock(cycles,profile,settings){
  if(!profile?.skew)return cycles
  const bias=settings.first%2?-profile.skew:profile.skew
  return cycles+bias*Math.sin(Math.PI*cycles)**2
}

// Locate the breath marker on the unwarped scrubber in the coach preview.
export function breathMarker(settings,profile){
  const at=firstBreathClock(settings)
  if(!profile?.skew)return at
  let low=at-profile.skew,high=at+profile.skew
  for(let i=0;i<20;i++){
    const mid=(low+high)/2
    if(strokeClock(mid,profile,settings)<at)low=mid
    else high=mid
  }
  return (low+high)/2
}
