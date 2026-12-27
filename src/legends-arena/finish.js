import { finishLoss,rhythmScore } from '../../shared/legends-rhythm.js'
import { ramp } from './race.js'

// Seekable five-metre clip. A mistimed pull costs speed from that tap
// onward. Keep the final approach moving all the way to the contact plane.
export function finishPose(rules,ms,moves){
  const {scale,targets,duration}=rules
  const t=ms/scale
  const [pull,reach]=moves.map(time=>time/scale)
  const [idealPull,idealReach]=targets.map(time=>time/scale)
  const base=duration/scale
  const pullLoss=moves.length?10*finishLoss(100+rhythmScore(rules,[moves[0]]).score):0
  const totalLoss=moves.length===2?10*finishLoss(rhythmScore(rules,moves).score):pullLoss
  const end=base+totalLoss
  const taken=(pull==null?0:pullLoss*ramp(t,pull,end))+
    (reach==null?0:(totalLoss-pullLoss)*ramp(t,reach,end))
  const remaining=Math.max(0,(base-t)+taken)
  const distance=5*remaining/base

  // Complete the current recovery, take the last pull, then drive
  // the lead arm (or both arms) forward when the second tap arrives.
  const rate=rules.both?.00082:.001
  const catchAt=time=>2+Math.min(0,time-idealPull)*rate
  const press=time=>Math.min(2.78,catchAt(pull)+(time-pull)*.76/(idealReach-idealPull))
  let cycle=catchAt(t),extension=0
  if(pull!=null)cycle=press(t)
  if(reach!=null){
    extension=ramp(t,reach,reach+.84*(end-reach))
    cycle=press(reach)+(2.99-press(reach))*extension
  }
  return {distance,until:remaining/1000,cycle,extension,kicks:t/1000}
}
