import { defaultSpecial,speedDefaults,strokes,totalStroke } from './legends-special.js'

// Fixed game targets in hundredths, before the class offset. Editing a
// record, changing age band or choosing a goal never changes the race clock.
const reference={
  freestyle:{50:[1990,2088],100:[4464,4640],200:[9842,10200],400:[21181,21996],800:[44046,45212],1500:[84688,86679]},
  breaststroke:{50:[2495,2595],100:[5478,5688],200:[11952,12483]},
  butterfly:{50:[2128,2227],100:[4768,4945],200:[10630,11034]},
  backstroke:{50:[2202,2355],100:[4789,5160],200:[10440,11192]},
  medley:{100:[4928,0],200:[10698,11269],400:[23223,24250]},
}
const growth=x=>-Math.expm1(-x)

// The bonus closes a share of the remaining gap to elite pace. This avoids
// stacking fixed discounts on top of a veteran's already fast race.
export function speedProfile({special,conditioning,strokeCurve:curve=defaultSpecial.curve}={},event,pool,stroke){
  if(!special&&!conditioning)return null
  const {speed=speedDefaults}=curve
  const {gym=0,land=0}=conditioning||{}
  const distance=event.distance
  const sprint=Math.min(1,100/distance)
  const dry=(.38+.62*sprint)*(.16*growth(gym/380)*speed.gym+.15*growth(land/340)*speed.land)/100
  const others=strokes.reduce((sum,id)=>id===stroke?sum:sum+totalStroke(special,id),0)
  const transfer=speed.transfer/100*growth(others/900)
  const skill=special?.[stroke]
  const dose=part=>Math.log1p((skill?.[part]||0)*curve.pace/100000)
  // A turn is only credited to lengths that start with a push-off.
  const start=.20*Math.min(1,50/distance)
  const main=start*dose('start')+.18*dose('under')+.22*dose('kick')+(.40-start)*dose('timing')
  const focus=5.55*speed.focus/100*curve[stroke]/100*(.78+.22*sprint)
  const target=reference[event.relay?stroke:event.stroke]?.[Math.max(distance,50)]?.[pool===50?1:0]
  if(!target)return null
  const limit=.96*target*pool/Math.max(50,distance)
  const fraction=turn=>growth(dry+transfer+focus*(main+(turn ? .2*dose('turn') : 0)))
  return {limit,first:fraction(false),next:fraction(true)}
}
