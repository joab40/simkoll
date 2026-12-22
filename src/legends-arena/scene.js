import * as T from 'three'
import { swimmers,turn,finish,ramp,mix } from './race.js'
import { makeAthlete } from './athlete.js'
import { buildHall } from './hall.js'
import { spray,waterPass } from './water.js'

export const cameras=[['tv','TV-kamera'],['david','Följ David'],['leo','Följ Leo'],['under','Under vatten'],['wide','Översikt']]

function direct(cam,poses,t,mode){
  const [a,b]=poses.map(p=>p.m)
  const m=mode==='leo'?b:a
  const x=(a.x+b.x)/2
  const mobile=Math.max(1,1.72/cam.aspect)
  const dir=m.returning?-1:1
  const focus=mode==='david'||mode==='leo'
  const side=mode==='leo'?-1:1
  const target=new T.Vector3()
  function frame(fov,px,py,pz,tx,ty,tz){
    cam.fov=fov*Math.min(1.52,Math.pow(mobile,.78))
    cam.position.set(px,py,pz)
    target.set(tx,ty,tz)
  }
  if(mode==='wide'){
    const high=6.4*Math.min(1.2,mobile)
    frame(48,x,high,high*.52,x,0,0)
  }else if(t<.78){
    const z=focus?m.z:0
    const pull=ramp(t,-1.7,-.12)
    const zoom=focus?3.21:4.7
    frame(34,zoom+pull*.5,2.1-pull*.45,z+side*zoom*.59,-.34,1.59-.34*pull,z)
  }else if(t<1.74){
    frame(38,x+.8,1.25,5.5,x+.07,.72,0)
  }else if(t>finish-.88){
    const rise=ramp(t,finish,finish+1.17)
    const z=focus?m.z:0
    frame(37,2.46+rise*.55,2.89-rise*1.98,z+side*(focus?2.4:4.36),mix(x,.31,rise),rise*.1,z)
  }else if(Math.abs(t-turn)<1.17){
    const offset=Math.min(0,x-23.8)
    const z=focus?m.z:.72
    frame(42,22.58+offset,-.49,z+side*(focus?3.33:4.08),24.06+offset,-.34,z)
  }else if(mode==='under'||t<3.36||t>turn&&t<turn+2.57){
    const z=focus?m.z:.92
    frame(38,m.x+dir*.59,-.63,z+side*3.21,m.x+dir*.03,Math.min(-.26,m.y+.07),z)
  }else if(mode==='tv'&&(t>turn-3.68&&t<turn||t>finish-4.48)){
    frame(37,x+.23,4.18,4.52,x,-.1,0)
  }else{
    const pull=mode==='tv'?1-ramp(t,3.36,5.47):0
    const look=dir*.344
    frame(34,m.x+dir*(1.37+.34*pull),.56+.95*pull,m.z+side*(1.67+1.1*pull+.32*(mobile-1)),
      m.x+look,.153,m.z-side*.15)
  }
  cam.lookAt(target)
  cam.updateProjectionMatrix()
}

export function buildScene(canvas,onChange){
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(38,1,.045,100)
  const water=waterPass()
  buildHall(scene,onChange)
  const actors=swimmers.map(p=>({move:makeAthlete(scene,p),drops:spray(scene,p.lane)}))
  let ratio=Math.min(1.6,window.devicePixelRatio||1)
  let frames=0,avg=0
  return {
    render(time,view,elapsed){
      // Reduce pixel cost on slower devices, keeping the race clock untouched.
      if(elapsed>0&&elapsed<180){
        avg+=elapsed
        if(++frames===45){
          if(avg/frames>30)ratio=Math.max(.7,ratio*.82)
          else if(avg/frames<19)ratio=Math.min(ratio*1.08,window.devicePixelRatio,1.6)
          avg=0;frames=0
        }
      }
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const scale=Math.min(ratio,1920/w,1152/h)
      const width=Math.round(w*scale),height=Math.round(h*scale)
      if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
      camera.aspect=w/h
      const poses=actors.map(actor=>{
        const pose=actor.move(time)
        actor.drops(pose,time,height)
        return pose
      })
      direct(camera,poses,time,view)
      water.render(renderer,scene,camera,time,poses)
    },
    dispose(){
      water.dispose()
      const resources=new Set()
      scene.traverse(obj=>{
        if(obj.isInstancedMesh)resources.add(obj)
        if(obj.geometry)resources.add(obj.geometry)
        if(obj.material)resources.add(obj.material)
        if(obj.material?.map)resources.add(obj.material.map)
      })
      resources.forEach(r=>r.dispose())
      renderer.dispose()
    },
  }
}
