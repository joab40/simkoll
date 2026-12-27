import { initial,presets } from '../../shared/legends-player.js'
import { nextStroke } from '../../shared/legends-exchange.js'
import { practiceLane } from './start-scene.js'
import { buildScene } from './scene.js'
import { mountViewport } from './viewport.js'
import { mix,ramp } from './race.js'
import { skeleton } from './skeleton.js'
import { exchangePose } from './exchange.js'

// A simulated teammate and the player's race outfit share lane four.
// Both use the same wall, rig and time origin as a full relay.
export function exchangeScene(canvas,model,stroke,technique,fail,markers){
  const partner={...initial,...presets[model.avatar===0?3:0],cap:2}
  const race=practiceLane(partner,stroke,technique,'Växlingsjakten')
  const lane=race.winner
  const incoming={...lane}
  const outgoing=practiceLane(model,nextStroke[stroke],undefined,'Växlingsjakten').winner
  outgoing.start=incoming.finish
  outgoing.exchange=true
  outgoing.exchangeDrill=true
  lane.legs=[incoming,outgoing]
  let relative=0
  race.practiceCamera=(camera,m,target)=>{
    const close=ramp(relative,-2.5,-.32)
    const follow=ramp(relative-outgoing.reaction,.08,.92)
    const x=mix(2.62,.92,close)+1.55*follow
    const y=mix(.81,.52,follow)
    const depth=5.1
    const span=Math.max(3.12-.29*close,(8.38-3.46*close+.62*follow)/camera.aspect)
    camera.fov=Math.atan(span/(2*depth))*360/Math.PI
    camera.position.set(x+1.12,y+1.12,m.z+depth)
    target.set(x,y,m.z)
  }
  // Project the rig's real fingertips and toes into the freeze frame.
  // Reproject on viewport resize, including a rotated phone.
  const guides={current(camera,time,view,[leaving]){
    if(relative!==0)return
    const arriving=skeleton(incoming,incoming.finish)
    const {leg}=leaving.limbs[0]
    const toe=leg.ankle.clone().addScaledVector(leg.foot,.165)
    function mark(name,point,rotation,body){
      point.applyQuaternion(rotation).multiplyScalar(body.scale).add(body.center).project(camera)
      markers.style.setProperty('--'+name+'-x',50*(1+point.x)+'%')
      markers.style.setProperty('--'+name+'-y',50*(1-point.y)+'%')
    }
    mark('foot',toe,leaving.lower,leaving)
    mark('hand',arriving.limbs[0].arm.tip.clone(),arriving.trunk,arriving)
  }}
  const viewport=mountViewport(canvas,redraw=>buildScene(canvas,redraw,race,[],guides),fail)
  function render(rules,ms,tap,elapsed){
    const pose=exchangePose(rules,ms,tap)
    relative=pose.t
    incoming.start=relative-pose.incoming
    outgoing.reaction=pose.reaction
    return viewport.render(outgoing.start+relative,4,elapsed)
  }
  return {render,dispose:viewport.dispose}
}
