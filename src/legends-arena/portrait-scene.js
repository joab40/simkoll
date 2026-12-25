import * as T from 'three'
import { makeAthlete } from './athlete.js'
import { motion, ramp, techniqueSwimmer } from './race.js'
import { lane } from './technique-scene.js'
import { skeleton, vec } from './skeleton.js'
import { arenaResolution, mobileArena } from './quality.js'

function release(root){
  const resources=new Set()
  root.traverse(({geometry,material})=>{
    if(geometry)resources.add(geometry)
    if(material)resources.add(material)
    if(material?.map)resources.add(material.map)
  })
  for(const item of resources)item.dispose()
  root.clear()
}

// One WebGL context for the entire fitting session. The lens or the
// expression can change without creating another pool or animation loop.
export function portraitScene(canvas){
  const mobile=mobileArena(),resolution=arenaResolution(mobile)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  const scene=new T.Scene(),actor=new T.Group(),pool=new T.Group()
  const camera=new T.PerspectiveCamera(26,1,.04,24)
  const light=new T.DirectionalLight(0xffeee0,1.9)
  const rim=new T.DirectionalLight(0x82e9ff,1.45)
  light.position.set(3,5,4)
  rim.position.set(-2,3,-4)
  scene.add(actor,pool,light,rim,new T.HemisphereLight(0xfffaf7,0x68b8fc,1.72))
  let model,stroke,subject,move,deck,period,shot,origin
  function render(time,settings,elapsed){
    const {view,yaw,zoom,mood,wet}=settings
    const {width:w,height:h}=resolution(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio,elapsed)
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
    const swim=view==='swim',start=view==='start'
    const next=swim||start?settings.stroke:'freestyle'
    if(shot!==view||stroke!==next){
      shot=view
      origin=time
    }
    if(model!==settings.model||stroke!==next){
      release(actor)
      model=settings.model
      stroke=next
      subject={...techniqueSwimmer(model.avatar,stroke,model),z:0}
      move=makeAthlete(actor,subject,mobile)
      const {tempo,settings:technique}=motion(subject,5.3)
      // Include a full breathing cycle on both sides before looping.
      period=(stroke==='freestyle'?technique.interval:3)/tempo
    }
    pool.visible=swim||start||view==='block'
    const elapsedShot=time-origin
    const t=swim?5.3+elapsedShot%period:start?(elapsedShot+1.54)%4-1.8:-3.42+.48*Math.sin(time*.82)
    const pose=skeleton(subject,t)
    move(t,pose,{mood,wet:wet==='auto'?undefined:Number(wet),time})
    const locate=v=>v.clone().applyQuaternion(pose.trunk).multiplyScalar(pose.scale).add(pose.center)
    const center=locate(pose.head)
    let height=.59,span=.46
    center.y+=model.hair===0&&!model.cap?.043:.009
    let angle=yaw,tilt=.04
    if(view==='portrait'){
      const direction=vec(0,-1).applyQuaternion(pose.headRotation).applyQuaternion(pose.trunk)
      angle+=Math.atan2(direction.z,direction.x)
    }
    if(swim||start){
      angle+=Math.PI/2
      center.copy(pose.center)
      const flight=ramp(pose.m.launch,0,.4)
      center.x+=swim?.18:.13*flight
      center.y+=swim?.02:.09
      height=swim?1.76:2.55
      span=swim?2.75:2.05+.85*flight
      tilt=swim?0:.09
    }else if(view==='hands'){
      const {arm}=pose.limbs[yaw>=0?0:1]
      center.copy(locate(arm.wrist)).lerp(locate(arm.tip),.3)
      height=.49;span=.37
      angle+=yaw>=0?.58:-.58
    }else if(view==='block'){
      center.copy(pose.center)
      center.y+=.028
      height=2.5;span=1.35
    }
    if(pool.visible){
      deck??=lane(pool,subject.pool)
      deck('front',center.x,Math.PI/2-angle,1,!swim)
    }
    camera.aspect=w/h
    const d=Math.max(height,span/camera.aspect)/(2*Math.tan(camera.fov*Math.PI/360)*zoom)
    camera.position.copy(center).addScaledVector(vec(Math.cos(angle)*Math.cos(tilt),Math.sin(tilt),Math.sin(angle)*Math.cos(tilt)),d)
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  return {render,dispose(){
    release(scene)
    renderer.dispose()
  }}
}
