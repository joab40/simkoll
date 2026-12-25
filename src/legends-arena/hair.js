import { hairShape } from '../../shared/legends-hair.js'
import * as T from 'three'

// Local X goes to the crown, -Y towards the face. Build the scalp and
// tapered locks once, sharing a single indexed mesh and vertex palette.
export function hairstyle(head,model,tones,mobile){
  const vertices=[],colors=[],indices=[]
  const palette=tones.map(color=>new T.Color(color))
  const {hair}=model
  const pi=Math.PI
  function strand(steps,sides,point){
    const first=vertices.length/3
    for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
      const angle=2*pi*j/sides
      const [v,shade]=point(i/steps,Math.cos(angle),Math.sin(angle),angle)
      const band=Math.max(0,Math.min(3.99,shade)),lo=Math.floor(band)
      const color=palette[lo].clone().lerp(palette[lo+1],band-lo)
      vertices.push(v.x,v.y,v.z)
      colors.push(color.r,color.g,color.b)
      if(i){
        const a=first+(i-1)*sides+j,b=first+(i-1)*sides+(j+1)%sides
        indices.push(a,b,a+sides,b,b+sides,a+sides)
      }
    }
  }
  const v=(...args)=>new T.Vector3(...args)
  function lock(start,mid,end,width,light=2,depth=.68){
    const curve=new T.QuadraticBezierCurve3(v(...start),v(...mid),v(...end))
    const up=Math.abs(mid[2]-start[2])>.085?v(0,1,0):v(0,0,1)
    strand(mobile?6:9,mobile?7:10,(t,c,s)=>{
      const axis=curve.getTangent(t)
      const normal=v().crossVectors(axis,up).normalize()
      const across=v().crossVectors(normal,axis)
      const radius=width*(.015+Math.pow(Math.sin(pi*t),.64)*(1.24-.6*t))
      const point=curve.getPoint(t).addScaledVector(across,c*radius).addScaledVector(normal,s*depth*radius)
      const gleam=Math.max(0,1-Math.abs(t-.45-.07*c)*9)
      const value=light+.62*s+.96*gleam+.26*Math.sin(3*t*pi)-1.13*t**4-.28*Math.abs(c)
      return [point,value]
    })
  }
  const shape=hairShape(hair)
  const buzz=hair===4,curly=shape.curls
  strand(14,mobile?36:60,(t,c,s,a)=>{
    const rim=1.62+.53*c+.044*Math.sin(5*a)+.023*Math.cos(8*a)
    const theta=rim*(1-t),r=Math.sin(theta)
    const volume=1+(buzz?.005:shape.close?.025:curly?.13:.075)*Math.sin(1.7*t)
    const ridges=.002*Math.sin(a*16+3*t)*r
    return [v(.133*Math.cos(theta)*volume,(.115*volume+ridges)*r*c+.004,(.102*volume+ridges)*r*s),
      .7+1.55*t+.22*Math.sin(16*a+3*t)+.18*Math.cos(23*a+5*t)]
  })
  function bun(x,y,z,r){
    for(let i=0;i<9;i++){
      const a=i*2*pi/9
      const dy=Math.cos(a)*r,dz=Math.sin(a)*r
      lock([x-r*.7,y-dy*.27,z-dz*.27],[x,y+dy*1.52,z+dz*1.52],[x+r,y-dz*.34,z+dy*.34],r*.49,1.93+.26*Math.cos(a),.89)
    }
  }
  // Follow the nape, staying close to the back during a dive. Each plait
  // is a pair of intertwined tubes batched into the swimmer's hair mesh.
  function braid(z,length,width){
    for(const side of [-1,1])strand(mobile?19:32,mobile?5:7,(t,c,s)=>{
      const phase=t*9*pi+z*46,r=width*(1-.56*t)
      const root=Math.min(1,6*t)
      const point=v(.056-t*length,.064+.035*root+.047*Math.sin(t*2.35)+r*(s+.47*side*Math.cos(phase)),
        z*(.54+.46*root-.25*t)+r*(c+.76*side*Math.sin(phase)))
      return [point,1.43+.42*s+.36*Math.sin(phase)+.21*c]
    })
  }
  if(hair===3)braid(0,.29,.027)
  if(hair===32)braid(0,.35,.024)
  if(hair===33)for(const side of [-1,1])braid(side*.076,.34,.018)
  if(hair===34||hair===27||hair===35){
    for(let i=-4;i<=4;i++){
      const z=i*.022
      braid(z,(hair===35?.16:hair===27?.20:.36)+.012*Math.cos(i*3),.009)
      if(hair===35)lock([.062,-.084,z*.58],[.233-.019*Math.abs(i),0,z],[.019,.108,z*.64],.012,1.99)
    }
  }
  const length=({17:.19,18:.26,20:.23,21:.40,22:.38,23:.31,24:.39,30:.36,31:.35,37:.30,38:.37,39:.205})[hair]
  if(length){
    const wave=hair===24?.024:hair===22?.017:hair===17||hair===37?.012:.003
    for(let i=-5;i<=5;i++){
      const k=i/5,spread=hair===30?.034:hair===18?.065:.105
      strand(mobile?10:17,mobile?6:8,(t,c,s)=>{
        const lift=Math.sin(t*pi)
        const root=Math.min(1,t*5)
        const r=.025*(1-.97*t**(hair===39||hair===20?18:7))
        const z=spread*k*(.56+.31*root+.17*lift)
        const x=.08-t*length+(.012*Math.sin(4*i)+.025*k*k)*t
        const y=.048+.023*root+.072*Math.sin(2.2*t)-.051*k*k*(spread/.105)+wave*Math.sin(t*14+i*.49)*lift
        return [v(x,y+r*s,z+r*c),1.16+.42*s+.12*Math.cos(i)+.24*Math.sin(14*t+i)-.6*t**3]
      })
    }
  }
  if(hair===29)bun(.15,.046,0,.057)
  if(hair===28||hair===31)bun(.112,.111,0,hair===28?.067:.049)
  if(hair===0)bun(.103,.109,0,.065)
  if(hair===9)for(const side of [-1,1])bun(.105,.058,side*.082,.053)
  if(hair===7){
    for(let i=-2;i<=2;i++)lock([.092,.075,0],[.15,.202,i*.036],[-.188,.141+i*.007,i*.012],.032,2+.21*i)
  }
  // Rounded clusters follow the dome instead of hanging over the eyes.
  function coil(x,y,z,r,light){
    strand(mobile?5:7,mobile?7:9,(t,c,s,a)=>{
      const u=(t-.5)*pi
      const rim=r*Math.cos(u)*(1+.12*Math.sin(a*3+u*2))
      return [v(x+r*Math.sin(u),y+rim*c,z+rim*s),light+.6*Math.sin(u)+.28*Math.cos(a*3+u)+.25*c]
    })
  }
  const curlSize=({6:.043,10:.016,25:.034,26:.026})[hair]
  if(curlSize){
    const count=hair===10?65:hair===6?55:36
    for(let i=0;i<count;i++){
      const a=i*2.4,r=Math.sqrt(i/count)
      const x=.14-.074*r*r+(hair===6?.012:0)
      const y=.106*Math.sin(a)*r-(hair===6?0:.012),z=.098*Math.cos(a)*r
      coil(x,y,z,curlSize*(1+.12*Math.sin(i)),1.9+.3*Math.cos(i))
    }
  }
  if(hair===8){
    for(let i=-3;i<=3;i++)lock([.069,.026*i,0],[.178,.045*i-.027,.013],[.176-.009*i*i,.043*i+.06,-.013],.039,2+.15*i)
  }else if(hair===2||hair===24){
    for(let i=-4;i<=4;i++){
      const z=i*.022,k=Math.abs(i/4)
      const dir=i<0?-1:1
      const lift=.014*Math.sin(i*2.52)
      lock([.094-.04*k,-.045,z*.54],[.166-.093*k+lift,-.129,z*.80],
        [.067-.038*k+lift,-.108+.045*k*k,z+.024*dir],.030,2.1+.23*Math.sin(i),.72)
      lock([.055,-.01,z*.48],[.156-.092*k,.032,z],[.09-.055*k+lift,.078,z+.022*dir],.030,2.2,.72)
    }
    lock([.11,-.06,-.045],[.185,-.15,-.013],[.122,-.081,.061],.038,2.16,.66)
  }else if(hair===19){
    for(let i=-5;i<=5;i++){
      const z=i*.016,k=Math.abs(i/5)
      lock([.072,-.085+.035*k,z],[.201-.048*k*k,0,z],[.057,.09-.028*k,z],.017,1.63,.65)
    }
  }else if([11,12,13,14,15,36].includes(hair)){
    const lift=({11:.01,12:0,13:.009,14:.021,15:.051,36:.023})[hair]
    for(let i=-5;i<=5;i++){
      const z=i*.016,k=Math.abs(i/5)
      const tousle=Math.sin(2*i)
      const side=(hair===11?.056:hair===15?.038:hair===36?.027*tousle:0)*(1-.7*k*k)
      const end=hair===13?.048:hair===14?.054+.012*tousle:hair===36?.073+.013*tousle:.076+lift*.24
      const brow=hair===13||hair===14?.103:hair===15?.074:.084
      lock([.088,.035,z-side*.42],[.175+lift-.061*k*k,-.083,z+side],
        [end-.03*k*k,-brow+.039*k*k,z+side*.28],hair===12?.016:.024,1.96+.21*tousle)
    }
  }else if([16,17,20,21,22,23,37,38].includes(hair)){
    // Two offset fans from a central part. The longer curtains frame the
    // temples while keeping the brow line clear of the swimming goggles.
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const t=i/6, height=(hair===38?.01:hair===17?.027:.04)+.028*t
      const z=side*(.103-.045*t)
      lock([.119,.047-t*.108,0],[.165-.023*t,-.041-t*.063,z*.72],
        [height,-.006-.070*t,z],.027,1.76+.15*Math.cos(i),.72)
    }
  }else if([1,5,18,39].includes(hair)){
    for(let i=-5;i<=5;i++){
      const z=i*.017,k=Math.abs(i/5)
      const sweep=(hair===5?.065:hair===39?.005:.028)*(1-.75*k*k)
      const fringe=hair===5?.071:.049
      const tip=fringe-.038*k*k+(hair===39?0:.014*Math.sin(i*2.3))
      lock([.1-.05*k,.051,z-sweep*.52],[.183-.061*k,-.103,z+sweep],
        [tip,-(hair===5?.082:.105)+.058*k*k,z+sweep*.48],.025+.005*Math.cos(i),2.02+.22*Math.sin(i),.79)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x0d0a11,shininess:43})
  head.add(new T.Mesh(geometry,mat))
}
