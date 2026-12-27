import { practiceLane } from './start-scene.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { finishPose } from './finish.js'

export function finishScene(canvas,model,stroke,technique,fail){
  const race=practiceLane(model,stroke,technique,'Målgången')
  const p=race.winner
  race.practiceCamera=(camera,m,target)=>{
    const close=ramp(p.finishDrill.distance,3.8,0)
    const x=m.x-.42+.34*close
    const depth=3.15
    const span=Math.max(2.15,(4.55-.42*close)/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(x+mix(-.44,1.24,close),mix(1.34,2.52,close),m.z+depth)
    target.set(x,-.1,m.z)
  }
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[]),fail)
  function render(rules,ms,moves,elapsed){
    p.finishDrill=finishPose(rules,ms,moves)
    return viewport.render(p.finish-p.finishDrill.until,4,elapsed)
  }
  return {render,dispose:viewport.dispose}
}
