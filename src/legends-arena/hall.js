import * as T from 'three'
import standUrl from './grandstand.jpg'
import { randomSequence } from './procedural.js'
import { plate } from './kick-plate.js'

const pi=Math.PI
function canvas(w,h,paint){
  const el=document.createElement('canvas')
  el.width=w;el.height=h
  paint(el.getContext('2d'),w,h)
  const map=new T.CanvasTexture(el)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
function tiles(){
  const rand=randomSequence(7)
  const texture=canvas(512,512,c=>{
    c.fillStyle='#538fbb';c.fillRect(0,0,512,512)
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      c.fillStyle='hsl(193 67% '+(73+rand()*7)+'%)'
      c.fillRect(i*32,j*32,31,31)
    }
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  return texture
}
function shadow(){
  return canvas(128,128,c=>{
    const g=c.createRadialGradient(64,64,5,64,64,64)
    g.addColorStop(0,'#06162bc0');g.addColorStop(1,'#00173800')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
}
function banner(type){
  return canvas(1024,256,(c,w,h)=>{
    c.fillStyle='#063588';c.fillRect(0,0,w,h)
    c.fillStyle='#1069c9'
    c.beginPath();c.moveTo(0,h);c.lineTo(w*.8,0);c.lineTo(w,0);c.lineTo(w,h);c.fill()
    c.font='italic 1000 101px Arial';c.textAlign='center'
    c.fillStyle='#02183d';c.fillText(type,w/2,175)
    c.fillStyle='#ffdc43';c.fillText(type,w/2,168)
    c.fillStyle='#40efff';c.fillRect(0,247,w,9)
  })
}
function flag(){
  return canvas(128,80,c=>{
    c.fillStyle='#0062b1';c.fillRect(0,0,128,80)
    c.fillStyle='#ffe139';c.fillRect(40,0,16,80);c.fillRect(0,32,128,16)
  })
}
function number(i){
  return canvas(128,128,c=>{
    c.fillStyle='#ebfaff';c.fillRect(0,0,128,128)
    c.fillStyle='#092a58';c.font='900 96px Arial';c.textAlign='center';c.fillText(i,64,100)
  })
}

// On a phone the rings are only a few pixels wide. Keep the 5 m end
// markings and alternating floats on one textured cylinder per rope.
function laneRope(pool){
  return canvas(8,pool*8*8,(c,w,h)=>{
    for(let i=0;i<h;i+=8){
      c.fillStyle=i<320||i>=h-320?'#f42837':Math.floor(i/48)%2?'#ffc913':'#0657c7'
      c.fillRect(0,i,w,8)
      c.fillStyle='#06133491';c.fillRect(0,i,w,1)
      c.fillStyle='#ffffff50';c.fillRect(0,i+3,w,2)
    }
  })
}

const venues={
  norr:{block:0x155f8b,rope:0x23dbb1,beam:0xc28b5b,sun:0xffe6c1,rim:0x7affdc},
  kust:{block:0x007d86,rope:0xf75952,beam:0xffddbe,sun:0xffd5ac,rim:0xffaca8},
  stad:{block:0x633ccb,rope:0xcc53fb,beam:0x374081,sun:0xe6ecff,rim:0xcd93ff},
}
export function buildHall(scene,onChange,{pool,lanes,venue,turnCutaway,winner},mobile=false){
  const style=venues[venue]
  const mid=pool/2,edge=lanes*1.25
  const span=pool+11,sections=pool===50?4:2
  scene.background=new T.Color(0x9bdcff)
  scene.fog=new T.FogExp2(0x88c8ff,.017)
  scene.add(new T.HemisphereLight(0xfffaff,0x68bded,1.79))
  const sun=new T.DirectionalLight(style?.sun??0xffebc8,2.25)
  sun.position.set(2,7,5);scene.add(sun)
  const rim=new T.DirectionalLight(style?.rim??0xa6eaff,1.83)
  rim.position.set(1,3,-7);scene.add(rim)
  const navy=0x092457,blue=style?.block??0x0869b5,white=0xe0f3ff,yellow=0xffc913,steel=0x68a1cf
  const shade=shadow()
  const dummy=new T.Object3D()
  const bins=new Map()
  const roof=[],flags=[]
  let overhead=false
  function instance(id,color,pos,scale,rot=[0,0,0]){
    if(!bins.has(id))bins.set(id,[])
    dummy.position.set(...pos);dummy.scale.set(...scale);dummy.rotation.set(...rot)
    dummy.updateMatrix()
    bins.get(id).push([color,dummy.matrix.clone()])
  }
  const box=(color,x,y,z,w,h,d,r)=>instance(overhead?'roof':'box',color,[x,y,z],[w,h,d],r)
  const sky=new T.TextureLoader().load(standUrl,onChange)
  sky.colorSpace=T.SRGBColorSpace
  sky.anisotropy=4
  const panorama=style?new T.TextureLoader().load('/swim-tour/'+venue+'.jpg',onChange):sky
  panorama.colorSpace=T.SRGBColorSpace
  const sweden=flag(),title=banner('SWIM LEGENDS'),club=banner('SIMKOLL')
  const boardNumbers=Array.from({length:lanes},(_,i)=>number(i+1))
  const tile=tiles()
  function panel(map,x,y,z,w,h,ry=0,rx=0,repeat=false,color=0xffffff){
    const g=new T.PlaneGeometry(w,h)
    if(repeat){
      const uv=g.attributes.uv
      for(let i=0;i<4;i++)uv.setXY(i,uv.getX(i)*w/4,uv.getY(i)*h/4)
    }
    const o=new T.Mesh(g,new T.MeshBasicMaterial({map,color,transparent:map===shade,depthWrite:map!==shade}))
    o.position.set(x,y,z);o.rotation.set(rx,ry,0);scene.add(o)
    return o
  }
  panel(tile,mid,-2.36,0,pool+.1,edge*2+.1,0,-pi/2,true)
  for(const s of [-1,1]){
    panel(tile,mid,-1.06,edge*s,pool,2.6,s>0?pi:0,0,true,0x7bbfea)
    panel(tile,mid+s*mid,-1.06,0,edge*2,2.6,-s*pi/2,0,true)
    box(white,mid,.1,(edge+.06)*s,pool,.1,.17)
    box(steel,mid,-.05,(edge+.3)*s,span,.37,.45)
    box(0xcae2fc,mid,.04,(edge+13.25)*.5*s,pool,.18,13.25-edge)
    box(steel,mid,.07,12.38*s,pool,.159,.05)
    panel(tile,mid+s*(mid+2.8),.14,0,5.6,26.5,0,-pi/2,true,0xd4e5fd)
    box(navy,mid+s*(mid+.03),.036,0,.1,.193,edge*2)
    for(let lane=1;lane<=lanes;lane++){
      const z=edge+1.25-lane*2.5,x=mid+s*mid
      box(navy,x-s*.007,-1.25,z,.012,2.15,.225)
      box(navy,x-s*.012,-.79,z,.01,.215,.91)
      box(navy,x-s*2,-2.352,z,.25,.012,1.23)
      panel(shade,x+s*.59,.145,z,2.1,1.43,0,-pi/2)
      box(steel,x+s*.42,.4,z,.44,.55,.49)
      box(white,x+s*.38,.635,z,.76,.15,.65)
      box(blue,x+s*.38,.719,z,.76,.042,.65)
      box(blue,x+s*plate.offset,plate.height,z,plate.length,plate.thickness,plate.width,[0,0,s*plate.slope])
      box(white,x+s*.025,.652,z,.05,.11,.63)
      panel(boardNumbers[lane-1],x+s*.42,.399,z+.253,.39,.39)
      panel(boardNumbers[lane-1],x+s*.19,.398,z,.37,.37,-s*pi/2)
      box(navy,x-s*.027,.21,z,.042,.033,.42)
      for(const dz of [-.21,.21])box(navy,x-s*.027,.42,z+dz,.032,.44,.025)
    }
    // End wall, windows, suspended pennants and deck rail.
    box(navy,mid+s*(mid+5.65),5,0,.2,11,28)
    const end=panel(panorama,mid+s*(mid+5.5),4.87,0,38,9.76,-s*pi/2)
    const uv=end.geometry.attributes.uv
    for(let i=0;i<4;i++)uv.setY(i,style ? .55+.45*uv.getY(i) : .418+.582*uv.getY(i))
    for(let j=-13;j<=13;j+=4.5)box(style?.beam??0x244671,mid+s*(mid+5.38),5,j,.23,10,.095)
    box(navy,mid+s*(mid+5.37),.33,0,.24,.68,26)
    for(let j=-12;j<=12;j+=4)panel(title,mid+s*(mid+5.18),.74,j,3.8,.89,-s*pi/2)
    const fx=mid+s*(mid-5)
    instance('cord',navy,[fx,2.66,0],[.014,.014,21])
    for(let i=0;i<42;i++)instance('flag',i%2?blue:white,[fx,2.485,i*.5-10.25],[.008,.35,.47],[pi,0,0])
    // Spectator gallery and decorated fascia.
    for(let i=0;i<sections;i++)panel(sky,-5.5+(i+.5)*span/sections,3.34,s*13.2,span/sections+.002,6.17,s>0?pi:0)
    box(0x0b2548,mid,8,s*13.2,span,3.52,.17)
    panel(tile,mid,.257,s*12.97,span,.52,s>0?pi:0,0,true,0x3984d8)
    box(white,mid,.56,s*13,span,.091,.18)
    for(let j=0;j<Math.floor(span/4);j++){
      panel([title,sweden,club][j%3],j*4-3.5,.74,s*12.89,3.83,.81,s>0?pi:0)
    }
  }
  for(let i=0;i<lanes;i++)box(navy,mid,-2.355,edge-1.25-2.5*i,pool-4,.012,.234)
  for(let i=0;i<=lanes;i++){
    // The near rope would hide the head and feet crossing the surface.
    if(turnCutaway&&i===winner.lane-1)continue
    const z=edge-2.5*i
    box(navy,mid,.01,z,pool,.024,.024)
    if(mobile){
      instance('float',style?.rope??0xffffff,[mid,.025,z],[.082,pool,.082],[0,0,pi/2])
      continue
    }
    for(let j=0;j<pool*8;j++){
      const x=(j+.5)/8
      const color=j<40||j>=pool*8-40?0xf42837:Math.floor(j/6)%2?style?.rope??yellow:style?.block??0x0657c7
      instance('float',color,[x,.025+.003*Math.sin(j),z],[.078,.119,.078],[0,0,pi/2])
      instance('float',color,[x,.025+.003*Math.sin(j),z],[.086,.03,.086],[0,0,pi/2])
    }
  }
  overhead=true
  box(0x0b2548,mid,10,0,span+1,.2,37)
  for(let x=-5;x<pool+6;x+=3.5){
    for(let i=0;i<2;i++)box(style?.beam??0x142c4b,x,8.5+i*1.12,0,.18,.17,36)
    for(let i=0;i<23;i++)box(0x274470,x,9.065,i*1.55-17,.1,.1,1.92,[i%2?.63:-.63,0,0])
    for(let z=-12;z<=12;z+=6){
      box(navy,x,8.29,z,.64,.19,2.63)
      instance('lamp',0xfffce9,[x,8.17,z],[.55,.085,2.46])
    }
    for(let s of [-1,1])box(navy,x,5,s*17.1,.29,10,.38)
  }
  for(const [id,items] of bins){
    const geometry=id==='float'?new T.CylinderGeometry(1,1,1,12):
      id==='flag'?new T.ConeGeometry(.5,1,4):new T.BoxGeometry()
    const mat=id==='lamp'?new T.MeshBasicMaterial():new T.MeshPhongMaterial({shininess:30,specular:id==='float'?0x777777:0x171717})
    if(mobile&&id==='float')mat.map=laneRope(pool)
    const inst=new T.InstancedMesh(geometry,mat,items.length)
    items.forEach(([color,m],i)=>{inst.setMatrixAt(i,m);inst.setColorAt(i,new T.Color(color))})
    scene.add(inst)
    if(id==='roof'||id==='lamp')roof.push(inst)
    if(id==='cord'||id==='flag')flags.push(inst)
  }
  return camera=>{
    roof.forEach(obj=>{obj.visible=camera.position.y<7.8})
    flags.forEach(obj=>{obj.visible=camera.position.y<2.48})
  }
}
