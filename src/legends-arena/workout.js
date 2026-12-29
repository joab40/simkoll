import { raceFromHeat } from './race.js'
import { trialHeat } from './trial.js'
import { beginTrial, trialEvents } from '../../shared/legends-trials.js'
import { lengthsFor } from '../../shared/legends-km-engine.js'

// A watch records splits, not the takeoff, joints or underwater phase.
// Start at a wall and switch clocks on the same rig between sets.
const simulatedStroke = stroke => !stroke || stroke === 'drill' ? 'freestyle' : stroke
export function poolReplay(person,pool,first,techniques) {
  const heat = trialHeat({distance:first.distance,stroke:simulatedStroke(first.strokes[0])},pool,person,
    {...first,reactions:[0],techniques})
  const race = raceFromHeat(heat)
  race.review = true
  const swimmer = race.swimmers[0]
  let current
  function select(set) {
    if (set === current) return
    current = set
    let t = 0
    const strokes = set.strokes.map(simulatedStroke)
    // At t = 0 we are already past the rig's block animation (2.8 s).
    // A wall mark at zero starts the push-off on the actual watch clock.
    Object.assign(swimmer,{
      reaction:-3,
      marks:[0,...set.times.map(time => (t+=time)/100)],strokes:[strokes[0],...strokes],
      finish:set.total/100,fromFar:set.first%2===0,strokeMeters:set.stroke==='medley'?set.distance/4:set.distance,
      tempo:Math.max(.7,Math.min(1.12,60*set.distance/set.total)),
    })
  }
  select(first)
  race.practiceCamera = (camera,m,target,view) => {
    const above = view === 'surface'
    const x = Math.max(.85,Math.min(pool-.85,m.x))
    const y = above ? -.12 : Math.min(-.24,m.y)
    camera.fov = 43
    camera.position.set(x+(above?.62:0),above?2.45:y-.18,m.z+Math.max(3,4.7/camera.aspect))
    target.set(x,y,m.z)
  }
  return {race,select}
}

// The imported clock is a local opponent, never a PB or a qualifying time.
export function matchingEvent(pool,set) {
  return trialEvents(pool).find(event => event.distance===set.distance &&
    lengthsFor(event,pool).every((stroke,i)=>stroke===set.strokes[i]))
}
export function watchTrial(event,pool,set,model,progress,techniques) {
  const attempt = beginTrial({...event,pool},model,progress,{},'watch',Date.now())
  return {...attempt,techniques,ghost:{times:set.times,total:set.total,reactions:[75]}}
}
