import { ramp } from './race.js'

// Start in a settled streamline after the wall. Divide out the slower
// practice clock so the swimmer follows exactly the same path at either pace.
const glide=1.32
export function breakoutPose(rules,ms,moves){
  const second=1000*rules.scale
  const rise=glide+rules.targets[3]/second
  const at=i=>glide+(moves[i]??rules.duration)/second
  const origin=moves.length===4?at(3):rise+.35
  const since=glide+ms/second
  // Show the same fraction of the first arm stroke after the final tap.
  // Keep distance on the pool clock so a late tap never adds travel.
  const catchTime=rules.breast?.54:.77
  const strokeTime=moves.length<4?0:catchTime*(ms-moves[3])/(rules.duration-moves[3])
  let pulse=0,loss=0
  for(let i=0;i<moves.length;i++){
    const age=since-at(i)
    // Each tap sends one wave from the chest to the feet. A gap between
    // taps lets the wave decay instead of starting another automatic kick.
    if(i<3)pulse+=2*Math.PI*Math.min(1,age/.65)
    const error=Math.abs(moves[i]-rules.targets[i])/rules.window
    loss+=.19*error*ramp(age,0,.62)
  }
  // Recover the heels during the pull, then drive the legs on tap three.
  const windup=since-glide-rules.targets[2]/second+1.15
  const legPull=Math.min(1.09,windup+.21)+Math.max(0,since-at(2))
  return {since,rise,origin,strokeTime,kickoff:at(0),pull:at(1),legPull,pulse,loss,
    dolphin:ramp(since-at(0),0,.19)*(1-ramp(since-at(2),.49,.78))}
}
