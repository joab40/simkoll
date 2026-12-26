export { standardTechnique } from '../../shared/legends-technique.js'

export const breakoutTime=(avatar,afterTurn)=>afterTurn?2.05:avatar===1?2.055:2.18
export const firstBreathClock=settings=>.61+settings.first*.5
// Give the dolphin kick its own interval with hands still stacked. The
// earliest permitted pull starts after the last ripple reaches the toes.
export const breastKickTime=(turn,s)=>(turn?1.14:1.22)+s.kickAt
export const pulloutTime=(turn,s)=>breastKickTime(turn,s)+.91+s.pull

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

// Locate a phase on the unwarped scrubber, including long glides.
export const breathMarker=(settings,profile)=>phaseTime(firstBreathClock(settings),profile,settings)
export function phaseTime(at,profile,settings){
  if(!profile?.skew && profile?.glide==null)return at
  const transform=profile.skew?strokeClock:breastClock
  let low=at-.12,high=at+.12
  for(let i=0;i<20;i++){
    const mid=(low+high)/2
    if(transform(mid,profile,settings)<at)low=mid
    else high=mid
  }
  return (low+high)/2
}

// Frequency scales the animation clock, never the recorded splits.
// The three target distances share the coach's adjustments.
const rhythms={
  breaststroke:[
    {name:'Sprint',rate:.92,glide:-.16,hint:'Snabb insvepning, kompakt benspark och kort glid.'},
    {name:'Kraft och rytm',rate:.82,glide:.09,hint:'Händerna går fram när fötterna trycker vattnet bakåt.'},
    {name:'Långt glid',rate:.72,glide:.33,hint:'Avsluta bensparken med fötterna ihop och sträck ut före nästa grepp.'},
  ],
  backstroke:[
    {name:'Snabb växling',rate:1.04,roll:.66,hint:'Snabb axelväxling och jämn sextakt under ett stilla huvud.'},
    {name:'Jämn rotation',rate:.94,roll:.71,hint:'Följ axeln upp ur vattnet och lillfingret ned vid isättningen.'},
    {name:'Långt grepp',rate:.86,roll:.76,hint:'Mer tid i greppet och en längre rotation genom axlar och höfter.'},
  ],
  butterfly:[
    {name:'Explosiv',rate:.97,hint:'Snabbt tryck bakåt. Den andra kicken hjälper armarna ut ur vattnet.'},
    {name:'Dubbelkick',rate:.88,hint:'En kick vid isättningen och en när händerna lämnar vattnet.'},
    {name:'Lång våg',rate:.79,hint:'Börja i bröstryggen och följ vågen genom magen, höfterna och fötterna.'},
  ],
}
export function strokeProfile(stroke,meters){
  if(stroke==='freestyle')return freestyleProfile(meters)
  return rhythms[stroke][meters<=50?0:meters<=100?1:2]
}
export const surfaceTempo=(base,profile,s)=>base*(profile.rate??1)*(s.cadence??100)/100
export const firstFlyCycle=s=>s.flyFirst?s.flyFirst-1:s.flyEvery-1
export const flyBreathPhase=.435

// A longer glide slows the hands near full extension, leaving more speed
// for the insweep. Keep the cycle boundaries and monotonicity intact.
const tau=2*Math.PI
export function breastClock(time,profile,s){
  return time-(profile.glide+(s.pause-100)*.012)*Math.sin(tau*time)/tau
}
export function surfaceBreath(stroke,clock,tempo,s){
  const fly=stroke==='butterfly'
  const center=fly?flyBreathPhase:.43
  const delta=clock-center-s.breathAt*tempo
  const index=Math.round(delta)
  // Start butterfly with a low breakout. On two- and three-stroke
  // patterns skip the first breath, including after a turn.
  const first=fly?firstFlyCycle(s):0
  if(index<first || (fly && (index-first)%s.flyEvery))return 0
  const phase=delta-index
  const span=phase<0?.225:fly?.235:.265
  const amount=Math.max(0,1-Math.abs(phase)/span)
  const eased=amount*amount*(3-2*amount)
  // Hold a short forward breath through the push. Even on a late
  // breath the head must lead the hands back into the water.
  return fly?eased*(2-eased):eased
}
