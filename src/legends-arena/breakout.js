import { ramp } from './race.js'
import { underwaterProfile } from '../../shared/legends-underwater.js'
import { waterFlow,waterGain } from './underwater.js'

// Start in a settled streamline after the wall. Divide out the slower
// practice clock so the swimmer follows exactly the same path at either pace.
const glide=1.32
export function ghostPose(rules,ms,moves,level,settings){
  if(!moves)return null
  return breakoutPose(rules,ms,moves.filter(t=>t<=ms),level,settings)
}

export function drillFlow(rules,moves,level,settings){
  const profile=underwaterProfile(level,settings)
  const second=1000*rules.scale
  const error=i=>Math.abs(moves[i]-rules.targets[i])/rules.window
  const impulses=moves.slice(0,3).map((ms,i)=>({at:ms/second,span:.2,share:(1-.85*error(i))/3}))
  const last=rules.targets[2]/second+.47
  const tap=Math.max(last,(moves[3]??rules.targets[3])/second)
  const flow=waterFlow(profile,1.76,impulses,last,rules.targets[3]/second,moves.length===4?error(3):0)
  return {...flow,profile,tap}
}

export function breakoutPose(rules,ms,moves,level,settings){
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
  const flow=level==null?null:drillFlow(rules,moves,level,settings)
  return {since,rise,origin,strokeTime,kickoff:at(0),pull:at(1),legPull,pulse,loss,
    profile:flow?.profile,distance:flow?2.85+1.76*ms/second+waterGain(flow,ms/second):undefined,
    dolphin:ramp(since-at(0),0,.19)*(1-ramp(since-at(2),.49,.78))}
}
