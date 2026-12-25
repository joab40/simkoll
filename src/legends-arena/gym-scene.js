import * as T from 'three'
import { makeAthlete } from './athlete.js'
import { gymPose,pullHeight } from './gym-pose.js'
import { athleteShape } from './race.js'
import { arenaResolution,mobileArena } from './quality.js'

const pi=Math.PI
const steel=0x6382a8,navy=0x152744,ice=0x67efff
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
function panel(group,w,h,x,y,z,draw){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=Math.round(1024*h/w)
  draw(canvas.getContext('2d'),canvas.width,canvas.height)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
  return part(group,new T.PlaneGeometry(w,h),mat,x,y,z)
}
function studio(root,yaw){
  const room=new T.Group()
  room.rotation.y=pi/2-yaw
  root.add(room)
  panel(room,10,5,0,2.4,-2.8,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h*.75,18,w/2,h*.75,335)
    g.addColorStop(0,'#2c78a7');g.addColorStop(.52,'#133858');g.addColorStop(1,'#060f25')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let i=0;i<17;i++){
      c.fillStyle='#061e35';c.fillRect(62*i,0,3,h)
      c.fillStyle='#57cfff28';c.fillRect(62*i+3,0,1,h)
    }
    for(const s of [-1,1]){
      c.save()
      c.translate(w/2,0)
      c.transform(s,0,.33*s,1,0,0)
      for(let j=0;j<3;j++){
        c.fillStyle=['#23e1ff15','#43efff39','#59f6ff'][j]
        c.fillRect(62+j*24,0,j===2?3:18,h)
      }
      c.restore()
    }
    for(let j=0;j<3;j++){
      c.shadowColor='#07d8fe';c.shadowBlur=14
      c.fillStyle='#74ecff';c.fillRect(0,h-49-j*12,w,2)
    }
  })
  panel(room,10,8,0,0,0,(c,w,h)=>{
    c.fillStyle='#0a1a34';c.fillRect(0,0,w,h)
    const g=c.createRadialGradient(w/2,h/2,12,w/2,h/2,264)
    g.addColorStop(0,'#35618d');g.addColorStop(.46,'#142d4b');g.addColorStop(1,'#06152c')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    c.translate(w/2,h/2)
    c.fillStyle='#061426aa'
    for(let i=-8;i<=8;i++){c.fillRect(i*78-39,-400,2,800);c.fillRect(-512,i*78-39,1024,2)}
    for(const radius of [108,114,141]){
      c.beginPath();c.arc(0,0,radius,0,2*pi)
      c.shadowColor='#1fe7fd';c.shadowBlur=9
      c.strokeStyle=radius===114?'#66f8ff':'#237298'
      c.lineWidth=radius===114?2:1.5;c.stroke()
    }
  }).rotation.x=-pi/2
  panel(room,2.2,1.12,0,.006,0,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(1,.5)
    const g=c.createRadialGradient(0,0,40,0,0,490)
    g.addColorStop(0,'#02091fea');g.addColorStop(1,'#02091f00')
    c.fillStyle=g;c.fillRect(-w/2,-h,w,h*2)
  }).rotation.x=-pi/2
  const glow=new T.MeshBasicMaterial({color:ice})
  for(const s of [-1,1]){
    const x=s*1.72
    for(const y of [.34,.78,1.22]){
      box(room,navy,1.34,.1,.39,x,y,-1.62)
      box(room,steel,1.34,.016,.02,x,y+.04,-1.42)
      for(const dx of [-.42,0,.42]){
        wheel(room,navy,.174,.27,x+dx,y+.213,-1.61)
        wheel(room,steel,.131,.026,x+dx,y+.213,-1.47)
        wheel(room,navy,.105,.032,x+dx,y+.213,-1.462)
        wheel(room,steel,.04,.055,x+dx,y+.213,-1.455)
      }
    }
    for(const dx of [-.58,.58])box(room,navy,.09,1.4,.15,x+dx,.7,-1.76)
    box(room,glow,1.26,.035,.04,x,1.76,-1.91)
    box(room,glow,.026,2.9,.04,.91*s,1.45,-1.91)
  }
}
function rack(root,mode){
  const pull=mode==='pullup',bench=mode==='bench'
  const x=pull?.125:bench?-.66:-.56
  const h=pull?pullHeight:bench?1.42:2.13
  for(const s of [-1,1]){
    const z=s*.635
    box(root,navy,.98,.066,.103,x+.19,.037,z)
    box(root,steel,.093,h,.084,x,h/2,z)
    box(root,navy,.094,h,.064,x+.008,h/2,z)
    box(root,ice,.011,h-.09,.011,x+.054,h/2,z+.028)
    if(!pull){
      box(root,0xffac20,.17,.054,.072,x+.095,h*.66,z)
      box(root,0xffac20,.036,.092,.072,x+.172,h*.66+.018,z)
    }
  }
  if(pull)wheel(root,steel,.023,1.39,x,h,0)
  if(bench){
    box(root,navy,1.31,.11,.345,-.211,.419,0)
    box(root,ice,1.32,.014,.35,-.211,.38,0)
    for(const x of [-.69,.27]){
      box(root,steel,.11,.37,.09,x,.185,0)
      box(root,navy,.12,.07,.63,x,.039,0)
    }
  }
}

function barbell(root){
  wheel(root,0xc0d4f1,.018,2.1,0,0,0)
  const plates=[]
  for(const side of [-1,1]){
    wheel(root,steel,.032,.42,0,0,side*.867)
    wheel(root,0xf5fbff,.068,.025,0,0,side*.677)
    wheel(root,navy,.019,.14,0,0,side*.39)
    const clamp=wheel(root,0xdbefff,.076,.045,0,0,0)
    const stack=Array.from({length:3},()=>{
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
  // 15 kg game bar. Load matched pairs, largest plates on the inside.
  return kg=>{
    for(const {side,clamp,stack} of plates){
      let remaining=(kg-15)/2
      let z=.694
      for(const {disk,rubber} of stack){
        disk.visible=remaining>0
        if(!disk.visible)continue
        const load=Math.min(25,remaining)
        const d=.025+load*.0026,r=.128+load*.0037
        disk.scale.set(r,r,d/.065)
        disk.position.z=side*(z+d/2)
        rubber.material.color.setHex(load>=25?0xff425f:load>=20?0x2181ff:load>=15?0xffbd20:load>=10?0x15dfb2:load>=5?0x58deff:0xb8cdff)
        remaining-=load;z+=d+.003
      }
      clamp.position.z=side*(z+.023)
    }
  }
}

export function gymScene(canvas,model,mode,extra){
  const mobile=mobileArena(),resolution=arenaResolution(mobile,true)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.04,24)
  const bench=mode==='bench',pull=mode==='pullup'
  const p={...athleteShape({model,growth:model.careerGrowth}),gym:{shoes:extra?.icon==='shoes'?extra.color:'#243857'},
    model:{...model,goggles:0,cap:0}}
  const yaw=bench?1.03:pull?.32:.54
  const root=new T.Group(),bar=new T.Group()
  scene.add(root);root.add(bar)
  scene.background=new T.Color(0x05162e)
  const move=makeAthlete(root,{...p,size:1},mobile)
  root.scale.setScalar(p.size)
  studio(scene,yaw)
  rack(root,mode)
  const lift=pull?null:barbell(bar)
  if(pull){
    box(bar,navy,.12,.05,.31,0,0,0)
    box(bar,steel,.035,.29,.035,0,-.14,0)
    wheel(bar,0x12639b,.117,.044,0,-.25,0)
    wheel(bar,ice,.048,.052,0,-.25,0)
  }
  const key=new T.DirectionalLight(0xffece0,2.07)
  key.position.set(3,5,2)
  const rim=new T.DirectionalLight(0x6ddaff,2.1)
  rim.position.set(-2,3,-4)
  scene.add(key,rim,new T.HemisphereLight(0xfffaff,0x7bb8ff,1.51))
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  let last=0,weight
  function draw(effort,kg,time){
    if(weight!==kg){lift?.(kg);weight=kg}
    const {width:w,height:h}=resolution(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio,time-last)
    last=time
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
    const pose=gymPose(p,mode,effort)
    if(pull)bar.position.copy(pose.center).x+=.14
    else bar.position.copy(pose.bar)
    move(0,pose,{mood:effort>.72?'effort':'focus',wet:0,time:time/1000})
    const y=(bench?.78:pull?1.36:1.02)*p.size
    camera.aspect=w/h
    const d=Math.max(bench?2.1:pull?2.72:2.31,2.44/camera.aspect)*p.size/(2*Math.tan(camera.fov*pi/360))
    camera.position.set(d*Math.cos(yaw),y+d*(bench?.37:.105),d*Math.sin(yaw))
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
