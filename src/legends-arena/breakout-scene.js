import { practiceLane } from './start-scene.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { breakoutPose,ghostPose } from './breakout.js'

export function breakoutScene(canvas,model,stroke,technique,fail){
  const race=practiceLane(model,stroke,technique,'Uppgången')
  const p=race.winner
  // Keep the second lane mounted through retries and rewinds. Its clock
  // follows the same wall split and sees only the taps already made.
  const ghost={...p,lane:p.lane+1,z:p.z-2.5,ghost:true,hidden:true,rematch:true}
  race.rematch=ghost
  race.swimmers.push(ghost)
  race.practiceCamera=(camera,m,target)=>{
    const surface=ramp(m.since,p.breakoutDrill.rise-.34,p.breakoutDrill.rise+.36)
    if(!ghost.hidden){
      const gap=p.breakoutDrill.distance-ghost.breakoutDrill.distance
      const x=m.x+gap/2-.23
      const y=mix(m.y,-.13,surface)
      const span=Math.max(3.75,(4.1+Math.abs(gap))/camera.aspect)
      camera.fov=Math.atan(span/12)*360/Math.PI
      camera.position.set(x,y+4.8,3.6)
      target.set(x,y-.07,0)
      return
    }
    const x=m.x-.24+.12*surface
    const y=mix(m.y-.03,-.12,surface)
    const depth=3
    const span=Math.max(1.82,3.98/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(x-.72-.44*surface,mix(y-.14,1.05,surface),m.z+depth)
    target.set(x,y,m.z)
  }
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[]),fail)
  function render(rules,ms,moves,elapsed,level,settings=technique,previous){
    p.technique=settings
    p.breakoutDrill=breakoutPose(rules,ms,moves,level,settings)
    ghost.technique=settings
    ghost.hidden=!previous
    ghost.breakoutDrill=ghostPose(rules,ms,previous,level,settings)??p.breakoutDrill
    return viewport.render(p.split+p.breakoutDrill.since,4,elapsed)
  }
  return {render,dispose:viewport.dispose}
}
