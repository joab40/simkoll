import { practiceLane } from './practice-lane.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { flipTurn,turnProfile } from '../../shared/legends-turn.js'
import { turnPoses } from '../legends-quick-turn.js'

export function turnScene(canvas,model,stroke,technique,guide,fail,review=false){
  const race=practiceLane(model,stroke,technique,'Vändningsjakten')
  const p=race.winner
  race.turnCutaway=true
  const flip=flipTurn(stroke)
  let approach,plant,end
  function lock(settings,level){
    p.technique=settings
    p.turnLevel=level
    ;[approach,,plant,,end]=turnPoses(flip,turnProfile(flip,level,settings))
  }
  lock(technique,0)
  race.practiceCamera=(camera,m,target)=>{
    if(review){
      // Reference the pad, so a quicker drive is visible when switching
      // levels at a paused instant. Follow only once clear of the wall.
      const x=Math.min(race.pool-1.86,m.x-.21)
      const depth=3.1,span=Math.max(2.16,4.24/camera.aspect)
      const y=mix(-.39,-.65,ramp(m.wall,flip?0:.55,flip?.55:1.04))
      camera.fov=Math.atan(span/(2*depth))*360/Math.PI
      camera.position.set(x,y,m.z+depth)
      target.set(x,y,m.z)
      return
    }
    const side=ramp(m.wall,plant-.1,plant+.27)
    const exit=ramp(m.wall,plant+.08,end)
    // See the tiled wall during the fold, then look squarely across
    // the lane so the angle ruler is parallel to the swimmer's plane.
    const x=Math.min(m.x-.15-.49*exit,race.pool-1.35)
    const y=mix(-.43,Math.min(-.63,m.y-.05),exit)
    const depth=3
    const span=Math.max(1.84,(3.65+.65*exit)/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(x-1.32*(1-side),y-.46*(1-side),m.z+depth)
    target.set(x,y,m.z)
  }
  const guides={current(camera,time,view,[pose]){
    if(review){
      const hip=pose.center.clone().project(camera)
      guide.style.left=50*(1+hip.x)+'%'
      guide.style.top=50*(1-hip.y)+'%'
      return
    }
    if(Math.abs(time-p.split-end)>.001)return
    const tip=pose.limbs[0].arm.tip.clone().applyQuaternion(pose.trunk)
      .multiplyScalar(pose.scale).add(pose.center).project(camera)
    guide.style.left=50*(1+tip.x)+'%'
    guide.style.top=50*(1-tip.y)+'%'
  }}
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[],guides),fail)
  function render(relative,result,elapsed){
    p.turnDrill=result
    return viewport.render(p.split+relative,4,elapsed)
  }
  if(!render(approach,null,0))return null
  return {render,lock,dispose:viewport.dispose}
}
