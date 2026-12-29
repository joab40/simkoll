import * as T from 'three'
import { makeAthlete } from './athlete.js'
import { mix, ramp } from './race.js'
import { spineOffset } from './body-wave.js'
import { skeleton, vec } from './skeleton.js'
import { arenaResolution, mobileArena } from './quality.js'
import { plate } from './kick-plate.js'

// A clear cutaway for coaches. The wall, block, surface and tile grid
// are in race metres. No reflection pass or spray obscures a joint.
export function lane(scene,pool){
  function box(x,y,z,w,h,d,color){
    const object=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshPhongMaterial({color}))
    object.position.set(x,y,z)
    scene.add(object)
    return object
  }
  function backdrop(){
    const paper=document.createElement('canvas')
    paper.width=1024
    paper.height=1024
    const c=paper.getContext('2d')
    const tint=c.createLinearGradient(0,0,0,1024)
    for(const [at,color] of [[0,'#071931'],[.46,'#105282'],[.499,'#3c99c2'],[.5,'#38dafa'],[.56,'#1294c2'],[.72,'#08619e'],[1,'#031e49']])tint.addColorStop(at,color)
    c.fillStyle=tint
    c.fillRect(0,0,1024,1024)
    for(let i=0;i<1024;i+=32){
      c.fillStyle='#04163321'
      c.fillRect(i,0,1,1024)
      c.fillRect(0,i,1024,1)
      c.fillStyle='#a1f7ff24'
      c.fillRect(i+1,0,1,1024)
      c.fillRect(0,i+1,1024,1)
    }
    for(let i=0;i<16;i++){
      const x=64*i
      c.fillStyle='#c9ffff15'
      c.beginPath()
      c.moveTo(x,512);c.lineTo(x+38,512);c.lineTo(x-112,804);c.fill()
      c.fillStyle='#9ff8ff'
      c.fillRect(x+5,449,53,4)
      c.fillStyle='#084674'
      c.fillRect(x,490,64,15)
      c.fillStyle=i%4<2?'#8adaff':'#0d2f67'
      c.fillRect(x,491,62,7)
    }
    const map=new T.CanvasTexture(paper)
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=T.RepeatWrapping
    map.repeat.set(5,1)
    return map
  }
  const back=new T.Mesh(new T.PlaneGeometry(40,8),new T.MeshBasicMaterial({map:backdrop(),side:T.DoubleSide}))
  back.position.set(pool/2,0,-1.7)
  scene.add(back)
  const endWall=back.clone()
  scene.add(endWall)
  const floor=back.clone()
  floor.material=back.material.clone()
  const floorMap=back.material.map.clone()
  floorMap.repeat.set(5,.26)
  floorMap.offset.set(0,.1)
  floorMap.needsUpdate=true
  floor.material.map=floorMap
  floor.rotation.x=-Math.PI/2
  floor.position.set(pool/2,-1.9,0)
  scene.add(floor)
  box(pool/2,-1.88,0,pool-1.6,.02,.18,0x072454)
  for(const x of [.8,pool-.8])box(x,-1.88,0,.18,.02,1.05,0x072454)
  // Marker ticks are in world metres. Use one texture and one draw call
  // for both walls, including the depth lines below the surface.
  const sheet=document.createElement('canvas')
  sheet.width=3200;sheet.height=256
  const pen=sheet.getContext('2d')
  pen.textAlign='center';pen.font='bold 20px system-ui'
  for(let i=1;i<=3;i++){
    pen.fillStyle='#beefff55'
    pen.fillRect(0,i*64,3200,1)
    pen.fillStyle='#ddfbff'
    for(const x of [44,3156])pen.fillText(String(i*.5).replace('.',',')+' m',x,i*64-6)
  }
  for(let i=1;i<pool;i++){
    const x=i*sheet.width/pool
    pen.fillStyle=i%5?'#adfaff99':'#ffe67f'
    pen.fillRect(x,0,i%5?2:4,i%5?12:256)
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  const ticks=new T.Mesh(new T.PlaneGeometry(pool,2),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  ticks.position.set(pool/2,-1,-1.23)
  scene.add(ticks)
  const ropes=[]
  for(const z of [-1.22,1.22]){
    ropes.push(box(pool/2,0,z,pool,.018,.018,0xbcfaff),box(pool/2,-.01,z,pool,.006,.02,0x30a9e3))
  }
  const walls=[]
  for(const sign of [-1,1]){
    const x=sign<0?0:pool
    const wedge=box(x+sign*plate.offset,plate.height,0,plate.length,plate.thickness,plate.width,0x235799)
    wedge.rotation.z=sign*plate.slope
    walls.push([
      box(x+sign*.17,-.87,0,.34,2,2.4,0x194979),
      box(x+sign*.014,-.48,0,.035,1.18,1.9,0x0b2353),
      box(x+sign*.009,.09,0,.04,.055,2,0xffcb37),
      box(x+sign*.44,.4,0,.29,.7,.39,0xc0e6f9),
      box(x+sign*.39,.69,0,.78,.08,.68,0x127dbb),
      box(x+sign*.39,.732,0,.78,.016,.69,0xb7f6ff),
      wedge,
      box(x-sign*.027,.21,0,.045,.045,.45,0xa9d2ec),
    ])
  }
  let lastDir
  return (view,cx,angle,dir,startWall=false,numbered=true)=>{
    ticks.visible=view==='side'||view==='wall'
    if(ticks.visible&&numbered&&dir!==lastDir){
      lastDir=dir
      pen.fillStyle='#ffe67f'
      for(let i=5;i<pool;i+=5){
        const x=i*sheet.width/pool
        pen.clearRect(x+5,4,58,32)
        pen.fillText((dir>0?i:pool-i)+' m',x+33,29)
      }
      map.needsUpdate=true
    }
    back.visible=view!=='above'&&view!=='front'
    floor.visible=view==='above'
    endWall.visible=view==='front'
    if(endWall.visible){
      endWall.rotation.y=angle
      endWall.position.set(cx-3*Math.sin(angle),0,-3*Math.cos(angle))
    }
    for(const rope of ropes)rope.visible=view==='above'
    for(const wall of walls)for(const part of wall){
      part.visible=view!=='front'||(startWall&&wall===walls[0])
    }
  }
}

function guides(scene){
  const bone=new T.BufferGeometry(),dots=new T.BufferGeometry()
  const lines=new T.BufferAttribute(new Float32Array(2*20*3),3)
  const joints=new T.BufferAttribute(new Float32Array(21*3),3)
  bone.setAttribute('position',lines)
  dots.setAttribute('position',joints)
  const material={transparent:true,depthTest:false,depthWrite:false}
  const chain=new T.LineSegments(bone,new T.LineBasicMaterial({...material,color:0x9fffff}))
  const pins=new T.Points(dots,new T.PointsMaterial({...material,color:0xffdd52,size:6,sizeAttenuation:false}))
  chain.frustumCulled=pins.frustumCulled=false
  chain.renderOrder=8;pins.renderOrder=9
  scene.add(chain,pins)
  return (pose,show)=>{
    chain.visible=pins.visible=show
    if(!show)return
    let i=0,j=0
    const {trunk,lower,center,scale,head,limbs}=pose
    const project=(v,q)=>v.clone().applyQuaternion(q).multiplyScalar(scale).add(center)
    const spine=x=>project(vec(x,spineOffset(pose.wave,x)),trunk)
    const neck=spine(.57)
    const point=v=>joints.setXYZ(j++,v.x,v.y,v.z)
    const link=(start,...points)=>{
      for(const end of points){
        lines.setXYZ(i++,start.x,start.y,start.z)
        lines.setXYZ(i++,end.x,end.y,end.z)
        point(end)
        start=end
      }
    }
    point(center)
    link(center,spine(.21),spine(.42),neck,project(head,trunk))
    for(const {arm,leg} of limbs){
      link(neck,...[arm.shoulder,arm.elbow,arm.wrist,arm.tip].map(v=>project(v,trunk)))
      link(center,...[leg.hip,leg.knee,leg.ankle,leg.ankle.clone().addScaledVector(leg.foot,.18)].map(v=>project(v,lower)))
    }
    bone.setDrawRange(0,i);dots.setDrawRange(0,j)
    lines.needsUpdate=joints.needsUpdate=true
  }
}

// Sample in lane coordinates, so scrubbing backwards gives the
// same trails. Only do the extra pose work when the coach asks for it.
function traces(scene,mobile){
  const count=mobile?9:15
  const lines=[0x52ffec,0xffcb58,0xff89df,0xe2edff,0xa4fc75].map(color=>{
    const geometry=new T.BufferGeometry()
    const points=new T.BufferAttribute(new Float32Array(count*3),3)
    geometry.setAttribute('position',points)
    const line=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity:.88,depthTest:false,depthWrite:false}))
    line.frustumCulled=false
    line.renderOrder=7
    scene.add(line)
    return {points,line}
  })
  return (swimmer,time,show,tempo)=>{
    for(const {line} of lines)line.visible=show
    if(!show)return
    // Scale the trail to a full arm cycle, including slow breaststroke.
    const span=1/tempo
    for(let i=0;i<count;i++){
      const sample=skeleton(swimmer,time-span*(1-i/(count-1)))
      const {limbs,trunk,lower,center,scale}=sample
      const {arm,leg}=limbs[0]
      const hand=arm.tip.applyQuaternion(trunk).multiplyScalar(scale).add(center)
      const foot=leg.ankle.addScaledVector(leg.foot,.18).applyQuaternion(lower).multiplyScalar(scale).add(center)
      const shoulder=arm.shoulder.applyQuaternion(trunk).multiplyScalar(scale).add(center)
      for(const [j,p] of [hand,foot,center,shoulder,sample.head.applyQuaternion(trunk).multiplyScalar(scale).add(center)].entries())lines[j].points.setXYZ(i,p.x,p.y,p.z)
    }
    for(const {points} of lines)points.needsUpdate=true
  }
}

// Reuse the same context and mesh for the two takes. The clock, camera,
// size and equipment are identical when comparing with the old motion.
export function techniqueScene(canvas,swimmer){
  const mobile=mobileArena()
  const resolution=arenaResolution(mobile)
  const renderer=new T.WebGLRenderer({canvas,antialias:!mobile,alpha:false})
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-2,2,1,-1,.01,40)
  const athlete={...swimmer,z:0}
  const before={...athlete}
  function dispose(){
    const resources=new Set()
    scene.traverse(({material,geometry})=>{
      if(geometry)resources.add(geometry)
      if(material)resources.add(material)
      if(material?.map)resources.add(material.map)
    })
    for(const item of resources)item.dispose()
    if(!renderer.getContext().isContextLost())renderer.resetState()
    renderer.dispose()
  }
  try{
    scene.background=new T.Color(0x092e58)
    scene.add(new T.HemisphereLight(0xfffaf4,0x73cfee,1.95))
    const key=new T.DirectionalLight(0xfff0d7,2.25)
    key.position.set(1,5,4)
    const rim=new T.DirectionalLight(0x98e7ff,1.6)
    rim.position.set(-2,2,-5)
    scene.add(key,rim)
    const deck=lane(scene,athlete.pool)
    const move=makeAthlete(scene,athlete,mobile)
    const mark=guides(scene)
    const trace=traces(scene,mobile)
    function render(time,{view,compare,rig,trails,settings,live,orbit,zoom=1,reference,techniques,published,breakouts},elapsed){
      const {width,height}=resolution(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio,elapsed)
      if(!width||!height)return
      if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
      const stack=compare&&(!!breakouts||canvas.clientWidth<620)
      const w=compare&&!stack?Math.floor(width/2):width,h=stack?Math.floor(height/2):height
      before.strokeMeters=reference||athlete.strokeMeters
      before.technique=techniques?undefined:reference?settings:live
      athlete.technique=techniques?undefined:settings
      before.techniques=published
      athlete.techniques=techniques
      athlete.breakoutDrill=breakouts?.[0]
      before.breakoutDrill=breakouts?.[1]
      const pose=skeleton(athlete,time)
      const other=compare?skeleton(before,time):null
      const {x,y,dir,launch,done,wall}=pose.m
      const front=view==='front',top=view==='above',under=view==='under'
      const close=Math.max(1-ramp(Math.abs(wall),.55,1.26),ramp(done,-1.18,-.43))
      const dive=1-ramp(launch,.62,1.48)
      const fixed=view==='wall'
      const anchor=Math.min(athlete.pool-1.94,Math.max(1.94,x))
      // One moving camera across both lanes preserves the actual gap.
      const cx=breakouts?(x+other.m.x)/2+.12*dir:fixed?anchor:x+.1*dir*(1-close)
      // Keep high breaststroke breaths in frame without tracking each rise.
      const clearance=pose.m.stroke==='breaststroke'?.08*pose.m.swim:0
      const entry=pose.m.blockStart?ramp(launch,.36,.68)*(1-ramp(launch,.91,1.3)):0
      const cy=breakouts?(y+other.m.y)/2+.06:top?0:fixed?mix(-.44,1.04,dive):y+.12*dive+clearance-.18*entry
      const span=breakouts?3.2+Math.abs(x-other.m.x):fixed?4.65:front?1.88:under?2.92:3.16
      const vertical=Math.max(span*h/w,top?pose.m.stroke==='butterfly'?2.22:1.75:mix(mix(front?1.42:1.72,2.24,close),2.34,dive))
      const horizontal=vertical*w/h
      Object.assign(camera,{zoom:view==='free'?zoom:1,left:-horizontal/2,right:horizontal/2,top:vertical/2,bottom:-vertical/2})
      camera.up.set(0,top?0:1,top?-1:0)
      // Follow the tumble around the wall instead of jumping 180° at contact.
      const {index,since,until}=pose.m
      const turns=index-(index?1-ramp(since,-.54,.48):0)+
        (index<athlete.marks.length-1?ramp(-until,-.54,.48):0)
      const angle=Math.atan2(6,1.7)-Math.PI*turns
      if(view==='free'){
        const {yaw,tilt}=orbit
        const reach=6*Math.cos(tilt)
        camera.position.set(cx+reach*Math.sin(yaw),cy+6*Math.sin(tilt),reach*Math.cos(yaw))
      }else if(front)camera.position.set(cx+6.24*Math.sin(angle),cy-1.42,6.24*Math.cos(angle))
      else if(top)camera.position.set(cx,6,0)
      else camera.position.set(cx+(under?2.5:0),cy-(under?1.65:0),6)
      camera.lookAt(cx,cy,0)
      camera.updateProjectionMatrix()
      if(view==='free')deck('front',cx,orbit.yaw)
      // The paired swimmers cross the metre labels at head height.
      // Keep the grid and ticks clear for their horizontal comparison.
      else deck(view,cx,angle,dir,false,!breakouts)
      renderer.setScissorTest(true)
      function draw(frame,left,bottom,subject){
        renderer.setViewport(left,bottom,w,h)
        renderer.setScissor(left,bottom,w,h)
        move(time,frame)
        mark(frame,rig)
        trace(subject,time,trails,frame.m.tempo)
        renderer.render(scene,camera)
      }
      draw(pose,0,stack?height-h:0,athlete)
      if(compare)draw(other,stack?0:width-w,0,before)
    }
    return {render,dispose}
  }catch(error){
    dispose()
    throw error
  }
}
