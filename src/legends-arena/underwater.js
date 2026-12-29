// Integrate a smooth change of horizontal velocity. A closed form keeps
// distance identical when stepping, replaying or skipping frames.
function integrated(t,a,b){
  if(t<=a)return 0
  if(t>=b)return t-(a+b)/2
  const u=(t-a)/(b-a)
  return (b-a)*u*u*u*(1-u/2)
}

const kickBoost=(base,drive)=>.11*base+drive

// Each impulse contributes some speed. The last kick blends into the
// first catch. The practice clock supplies only taps already made.
export function waterFlow(profile,base,impulses,last,catchAt,miss=0){
  const boost=kickBoost(base,profile.drive)
  const gained=boost*impulses.reduce((sum,p)=>sum+p.share,0)
  const kickSpeed=base+gained
  const drop=kickSpeed*profile.loss
  const penalty=kickSpeed*.20*miss
  const firstSpeed=kickSpeed-drop-penalty
  return {impulses,boost,last,catchAt,drop,penalty,kickSpeed,firstSpeed,
    kept:Math.round(100*firstSpeed/kickSpeed)}
}

export function waterGain(flow,t){
  const {impulses,boost,last,catchAt,drop,penalty}=flow
  let d=0
  for(const p of impulses)d+=boost*p.share*integrated(t,p.at,p.at+p.span)
  return d-drop*integrated(t,last,catchAt)-
    (penalty?penalty*integrated(t,flow.tap,flow.tap+.1):0)
}

// Fix the number of kicks across levels, allowing room for the fastest
// swimmer at the 2.6 Hz limit. Integrating equal kicks up to the catch
// gives extra distance = period * (beats * boost + coast * extra) / 2.
// Solve for the earlier catch directly, without rounding away a whole
// kick when the same swimmer gets faster.
const strokeFraction=.45
export function dolphinTiming(profile,base,target,release,count,rate){
  const span=target-release
  const coast=1-strokeFraction
  const maxGain=kickBoost(base,profile.maxDrive)/(2*base)
  const limit=Math.floor((span*2.6-coast*maxGain)/(1+maxGain))
  const beats=Math.max(1,Math.min(count,limit))
  const boost=kickBoost(base,profile.drive)
  const extra=boost-(base+boost)*profile.loss
  const gain=(beats*boost+coast*extra)/(2*base)
  const period=Math.min(1/rate,span/(beats+gain))
  const origin=Math.max(2.8,target-period*gain)
  const hz=Math.max(rate,beats/(origin-release))
  return {origin,beats,hz,kickoff:origin-beats/hz}
}

// The race score already includes the athlete's training. Distribute
// that split across kicks and surface swimming without moving either wall.
export function raceFlow(profile,base,origin,kickoff,beats,hz,pull,returnAt){
  const pulses=pull?[kickoff,pull,pull+1.12]:Array.from({length:beats},(_,i)=>kickoff+i/hz)
  const span=pull?.32:strokeFraction/hz
  const impulses=pulses.map(at=>({at,span,share:1/pulses.length}))
  const last=pulses.at(-1)+span
  const flow=waterFlow(profile,base,impulses,last,origin)
  // Ease back to the athlete's surface pace, then smoothly absorb the
  // displacement by the five-metre flags, before the next approach.
  const settle=Math.min(origin+.84,returnAt-.01)
  const extra=flow.firstSpeed-base
  const carry=waterGain(flow,origin)+extra*(settle-origin)/2
  return {...flow,extra,carry,settle,returnAt}
}

export function raceGain(flow,t){
  if(t<=flow.impulses[0].at||t>=flow.returnAt)return 0
  if(t<flow.settle)return waterGain(flow,t)-flow.extra*integrated(t,flow.catchAt,flow.settle)
  const u=(t-flow.settle)/(flow.returnAt-flow.settle)
  return flow.carry*(1-u*u*(3-2*u))
}
