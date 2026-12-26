import { venueBackdrop } from '../legends-graphics/venue-room.js'
import { clubWall } from '../legends-graphics/gym-room.js'
import * as T from 'three'
import { makeAthlete } from './athlete.js'
import { gymPose,pullHeight } from './gym-pose.js'
import { athleteShape } from './race.js'
import { arenaResolution,mobileArena } from './quality.js'

const pi=Math.PI
const steel=0x8796a3,navy=0x123979,ice=0xb0c3d6
function part(parent,shape,color,x,y,z){
  const mat=color.isMaterial?color:new T.MeshPhongMaterial({color,specular:0x394869,shininess:44})
  const obj=new T.Mesh(shape,mat)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
const box=(group,c,w,h,d,x,y,z)=>part(group,new T.BoxGeometry(w,h,d),c,x,y,z)
function wheel(group,c,r,d,x,y,z){
  const obj=part(group,new T.CylinderGeometry(r,r,d,36),c,x,y,z)
  obj.rotation.x=pi/2
  return obj
}
function panel(group,w,h,x,y,z,draw,width=1024){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=Math.round(width*h/w)
  draw(canvas.getContext('2d'),canvas.width,canvas.height)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  return part(group,new T.PlaneGeometry(w,h),mat,x,y,z)
}
function studio(root,yaw,mode,venue){
  const room=new T.Group()
  room.rotation.y=pi/2-yaw
  root.add(room)
  const bench=mode==='bench',pull=mode==='pullup'
  const height=bench?2.05:pull?4.12:3.26
  const wall=panel(room,10,height,venue||bench?0:pull?-.86:.66,height/2,-2.36,(c,w,h)=>
    venue?venueBackdrop(c,w,h*296/192,venue):clubWall(c,w,h,4/height),2048)
  wall.material.transparent=false
  wall.material.depthWrite=true
  const floor=panel(room,12,10,0,-.002,0,(c,w,h)=>{
    if(venue){
      c.fillStyle='#394659';c.fillRect(0,0,w,h)
      c.fillStyle='#1f2c3b'
      for(let x=0;x<w;x+=64)c.fillRect(x,0,1.5,h)
      for(let y=0;y<h;y+=64)c.fillRect(0,y,w,1.5)
      return
    }
    c.fillStyle='#be915e';c.fillRect(0,0,w,h)
    c.translate(w/2,h/2)
    for(const x of [-308,0,308]){
      c.fillStyle='#a62a2c';c.fillRect(x-147,-196,294,369)
      c.fillStyle='#292d36';c.fillRect(x-144,-193,288,363)
      for(let j=0;j<6;j++){
        c.fillStyle='#1b2029';c.fillRect(x-144,-193+60*j,288,1.5)
      }
      c.fillStyle='#645954';c.fillRect(x-65,-193,130,363)
      c.fillStyle='#443d39';c.fillRect(x-62,-193,124,363)
      c.fillStyle='#e3c9a835'
      for(let j=0;j<70;j++)c.fillRect(x+(j%2?62:-65)+(j*31%7)-2,j*47%310-155,2,1.2)
    }
    const shade=c.createRadialGradient(0,0,24,0,0,303)
    shade.addColorStop(0,'#ffecdb32');shade.addColorStop(1,'#02162e65')
    c.fillStyle=shade;c.fillRect(-w/2,-h/2,w,h)
  })
  floor.material.transparent=false
  floor.material.depthWrite=true
  floor.rotation.x=-pi/2
  panel(room,2.4,1.55,0,.002,0,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(1,h/w)
    const g=c.createRadialGradient(0,0,20,0,0,w/2)
    g.addColorStop(0,pull?'#10132480':'#02091fea');g.addColorStop(1,'#02091f00')
    c.fillStyle=g;c.fillRect(-w/2,-w/2,w,w)
  },256).rotation.x=-pi/2
  if(venue)return
  // Blue competition benches and plate trees in the adjacent bays.
  for(const s of [-1,1]){
    const x=s*2.03
    for(const dx of [-.47,.47]){
      box(room,navy,.073,.74,.074,x+dx,.37,-1.7)
      box(room,steel,.052,.56,.056,x+dx,1,-1.7)
      box(room,navy,.11,.08,.56,x+dx,.04,-1.67)
    }
    box(room,0x151d27,.34,.104,1.3,x,.423,-1.29)
    box(room,navy,.11,.39,.09,x,.19,-.77)
    box(room,navy,.45,.06,.12,x,.03,-.77)
    const rod=wheel(room,0xc0ccd6,.018,1.63,x,1.03,-1.64)
    rod.rotation.set(0,0,pi/2)
    for(const dx of [-.61,.61]){
      const weight=wheel(room,s===1?0x0e7958:0xc5353a,.197,.082,x+dx,1.03,-1.64)
      weight.rotation.set(0,0,pi/2)
    }
  }
}
function rack(root,mode,venue){
  const pull=mode==='pullup',bench=mode==='bench'
  const x=pull?.125:bench?-.66:-.56
  const h=pull?pullHeight:bench?1.42:2.13
  for(const s of [-1,1]){
    const z=s*.635
    const post=pull?x-.44:x
    const paint=venue==='outdoor'?0xe83821:venue==='loft'?0x141d2e:pull?0xeee9d9:navy
    box(root,paint,.98,.066,.103,post+.19,.037,z)
    box(root,steel,.066,h,.063,post,h/2,z)
    box(root,paint,.092,h*.65,.084,post,h*.325,z)
    box(root,pull?0xd4dae3:0x295499,.011,h*.62,.011,post+.044,h*.325,z+.028)
    for(let i=1;i<=8;i++)box(root,0x1d2c3f,.004,.014,.014,post+.034,h*(.65+.035*i),z)
    if(pull){
      box(root,0x181e28,.56,.054,.054,x-.21,h,z)
      box(root,paint,.066,h*.36,.063,post,h*.82,z)
    }else{
      box(root,steel,.17,.054,.072,x+.095,h*.66,z)
      box(root,steel,.036,.092,.072,x+.172,h*.66+.018,z)
    }
  }
  if(pull)wheel(root,0x1b2533,.023,1.39,x,h,0)
  if(bench){
    box(root,0x111722,1.31,.11,.345,-.211,.419,0)
    box(root,navy,1.32,.014,.35,-.211,.38,0)
    for(const x of [-.69,.27]){
      box(root,steel,.11,.37,.09,x,.185,0)
      box(root,navy,.12,.07,.63,x,.039,0)
    }
  }
}

function barbell(root,bench,dead){
  wheel(root,0xc0d4f1,.018,2.1,0,0,0)
  const plates=[]
  for(const side of [-1,1]){
    wheel(root,steel,.032,.42,0,0,side*.867)
    wheel(root,0xf5fbff,.068,.025,0,0,side*.677)
    wheel(root,navy,.019,.14,0,0,side*.39)
    const clamp=wheel(root,0xdbefff,.076,.045,0,0,0)
    const stack=Array.from({length:5},()=>{
      const disk=new T.Group()
      root.add(disk)
      const rubber=wheel(disk,navy,1,.065,0,0,0)
      wheel(disk,navy,.78,.068,0,0,0)
      wheel(disk,rubber.material,.66,.07,0,0,0)
      wheel(disk,navy,.55,.072,0,0,0)
      return {disk,rubber}
    })
    plates.push({side,clamp,stack})
  }
  // Load matched pairs, largest plates on the inside.
  return kg=>{
    for(const {side,clamp,stack} of plates){
      let remaining=(kg-(bench?10:15))/2
      let z=.694
      for(const {disk,rubber} of stack){
        disk.visible=remaining>0
        if(!disk.visible)continue
        const load=Math.min(25,remaining)
        const d=.017+load*.00175
        const r=dead&&disk===stack[0].disk ? .225 : .093+Math.sqrt(load)*.026
        disk.scale.set(r,r,d/.065)
        disk.position.z=side*(z+d/2)
        rubber.material.color.setHex(load>=25?0xff425f:load>=20?0x2181ff:load>=15?0xffbd20:load>=10?0x15dfb2:load>=5?0xe8edfa:0x8995be)
        remaining-=load;z+=d+.003
      }
      clamp.position.z=side*(z+.023)
    }
  }
}

export function gymScene(canvas,model,mode,extra,venue){
  const mobile=mobileArena(),resolution=arenaResolution(mobile,true)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.04,24)
  const bench=mode==='bench',pull=mode==='pullup'
  const p={...athleteShape({model,growth:model.careerGrowth}),gym:{shoes:extra?.icon==='shoes'?extra.color:'#243857'},
    model:{...model,goggles:0,cap:0}}
  const dead=mode==='deadlift'
  const yaw=bench?.51:pull?.39:dead?.90:.54
  const root=new T.Group(),bar=new T.Group()
  scene.add(root);root.add(bar)
  scene.background=new T.Color(0x05162e)
  const move=makeAthlete(root,{...p,size:1},mobile)
  root.scale.setScalar(p.size)
  studio(root,yaw,mode,venue)
  if(!dead)rack(root,mode,venue)
  let pendant,disc
  const lift=pull?null:barbell(bar,bench,dead)
  if(pull){
    box(bar,0x172034,.19,.054,.292,-.13,0,0)
    for(const side of [-1,1]){
      const link=box(bar,steel,.013,.28,.013,-.047,-.117,side*.058)
      link.rotation.x=-side*.46
      link.rotation.z=.38
    }
    pendant=new T.Group()
    bar.add(pendant)
    pendant.position.y=-.272
    pendant.rotation.y=.72
    disc=wheel(pendant,0x12639b,.117,.044,0,0,0)
    wheel(pendant,0x091634,.089,.045,0,0,0)
    wheel(pendant,disc.material,.081,.046,0,0,0)
    wheel(pendant,ice,.034,.052,0,0,0)
    wheel(pendant,navy,.017,.056,0,0,0)
  }
  const key=new T.DirectionalLight(0xffece0,2.07)
  key.position.set(3,5,2)
  const rim=new T.DirectionalLight(0x6ddaff,2.1)
  rim.position.set(-2,3,-4)
  scene.add(key,rim,new T.HemisphereLight(0xfffaff,0x7bb8ff,1.51))
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  let last=0,weight
  function draw(effort,kg,time){
    if(weight!==kg){
      if(pull){
        bar.visible=kg>0
        disc.material.color.setHex(kg>=25?0xcf3048:kg>=20?0x145cb1:kg>=15?0xf9b52b:kg>=10?0x19936c:0xe9e9e9)
        const r=.75+Math.min(kg,25)*.016
        pendant.scale.set(r,r,1)
      }else lift(kg)
      weight=kg
    }
    const {width:w,height:h}=resolution(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio,time-last)
    last=time
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
    const pose=gymPose(p,mode,effort)
    if(pull){
      bar.position.copy(pose.center).x+=.16
      bar.rotation.z=.055*Math.sin(effort*pi)
    }
    else bar.position.copy(pose.bar)
    move(0,pose,{mood:effort>.72?'effort':'focus',wet:0,time:time/1000})
    const y=(bench?.72:pull?1.37:dead?.89:1.02)*p.size
    camera.aspect=w/h
    const d=Math.max(bench?2.13:pull?2.8:2.31,2.44/camera.aspect)*p.size/(2*Math.tan(camera.fov*pi/360))
    camera.position.set(d*Math.cos(yaw),y+d*(bench?.28:.095),d*Math.sin(yaw))
    camera.lookAt(0,y,0)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  return {draw,dispose(){
    const resources=new Set()
    scene.traverse(({geometry,material})=>{
      if(geometry)resources.add(geometry)
      if(material)resources.add(material)
      if(material?.map)resources.add(material.map)
    })
    for(const item of resources)item.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }}
}
