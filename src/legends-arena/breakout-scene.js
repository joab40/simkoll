import { practiceLane } from './start-scene.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { breakoutPose } from './breakout.js'

export function breakoutScene(canvas,model,stroke,technique,fail){
  const race=practiceLane(model,stroke,technique,'Uppgången')
  const p=race.winner
  race.practiceCamera=(camera,m,target)=>{
    const surface=ramp(m.since,p.breakoutDrill.rise-.34,p.breakoutDrill.rise+.36)
    const x=m.x-.24+.12*surface
    const y=mix(m.y-.03,-.12,surface)
    const depth=3
    const span=Math.max(1.82,3.98/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(x-.72-.44*surface,mix(y-.14,1.05,surface),m.z+depth)
    target.set(x,y,m.z)
  }
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[]),fail)
  function render(rules,ms,moves,elapsed,level,settings=technique){
    p.technique=settings
    p.breakoutDrill=breakoutPose(rules,ms,moves,level,settings)
    return viewport.render(p.split+p.breakoutDrill.since,4,elapsed)
  }
  return {render,dispose:viewport.dispose}
}
