import { practiceLane } from './start-scene.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { flipTurn } from '../../shared/legends-turn.js'
import { turnPoses } from '../legends-quick-turn.js'

export function turnScene(canvas,model,stroke,technique,guide,fail){
  const race=practiceLane(model,stroke,technique,'Vändningsjakten')
  const p=race.winner
  const [approach,,plant,,end]=turnPoses(flipTurn(stroke))
  race.practiceCamera=(camera,m,target)=>{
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
  return {render,dispose:viewport.dispose}
}
