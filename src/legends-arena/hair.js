import { detailIndices,ringIndices } from './detail.js'
import { hairShape } from '../../shared/legends-hair.js'
import * as T from 'three'

// Local X goes to the crown, -Y towards the face. Build the scalp and
// tapered locks once, sharing a single indexed mesh and vertex palette.
export function hairstyle(head,model,tones,mobile,templeTone=tones[0]){
  const vertices=[],colors=[],indices=[],medium=[],far=[],uv=[]
  const palette=tones.map(color=>new T.Color(color))
  const {hair}=model
  const cropped=hair===1&&model.avatar===4
  const temple=new T.Color(templeTone)
  const shape=hairShape(hair)
  const pi=Math.PI
  function strand(steps,sides,point){
    const first=vertices.length/3
    ringIndices(indices,first,steps,sides,1,1)
    ringIndices(medium,first,steps,sides,2,2)
    ringIndices(far,first,steps,sides,3,sides>10?4:2)
    for(let i=0;i<=steps;i++)for(let j=0;j<sides;j++){
      const angle=2*pi*j/sides
      const [v,shade]=point(i/steps,Math.cos(angle),Math.sin(angle),angle)
      const band=Math.max(0,Math.min(3.99,shade)),lo=Math.floor(band)
      const color=palette[lo].clone().lerp(palette[lo+1],band-lo)
      if((cropped||hair===10)&&sides>20){
        // A skin fade at the temples on the two close cuts.
        color.lerp(temple,.70*(1-T.MathUtils.smoothstep(i/steps,0,.25)))
      }
      vertices.push(v.x,v.y,v.z)
      colors.push(color.r,color.g,color.b)
      uv.push(sides>20?4*Math.sin(angle):Math.cos(angle),i/steps)
    }
  }
  const v=(...args)=>new T.Vector3(...args)
  function lock(start,mid,end,width,light=2,depth=.68){
    const curve=new T.QuadraticBezierCurve3(v(...start),v(...mid),v(...end))
    const up=Math.abs(mid[2]-start[2])>.054?v(0,1,0):v(0,0,1)
    strand(mobile?6:9,mobile?7:10,(t,c,s)=>{
      const axis=curve.getTangent(t)
      const normal=v().crossVectors(axis,up).normalize()
      const across=v().crossVectors(normal,axis)
      const radius=width*(.015+Math.pow(Math.sin(pi*t),.64)*(1.24-.6*t))
      const point=curve.getPoint(t).addScaledVector(across,c*radius).addScaledVector(normal,s*depth*radius)
      const gleam=Math.max(0,1-Math.abs(t-.49-.07*c)*6)
      const value=light+.26*s+1.12*gleam+.20*Math.sin(3*t*pi)-.92*t**4-.55*Math.abs(c)
      return [point,value]
    })
  }
  const buzz=hair===4||cropped,curly=shape.curls
  strand(14,mobile?36:60,(t,c,s,a)=>{
    const edge=.019*Math.sin(5*a)+.022*Math.cos(8*a)
    const rim=1.57+.48*c+edge+(buzz?-.055:0)+.16*Math.exp(-((c+.25)**2)/.022)
    const theta=rim*(1-t),r=Math.sin(theta)
    const volume=1+(buzz?.005:shape.close?.025:curly?.13:.075)*Math.sin(1.7*t)
    const ridges=.0009*Math.sin(a*16+3*t)*r
    return [v(.133*Math.cos(theta)*volume,(.115*volume+ridges)*r*c+.004,(.102*volume+ridges)*r*s),
      1.05+1.15*t+.35*Math.sin(16*a+3*t)+.23*Math.cos(23*a+5*t)]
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
  if(hair===3){
    for(let i=0;i<6;i++){
      const d=i*.012
      lock([.085,-.067+d,-.03],[.162,-.103+d,-.097],[.006,-.025+d,-.095],.034,1.87)
    }
    braid(.074,.36,.031)
    // Keep Lia's fringe swept back from the goggles, with the part
    // above the temple and loose ends below the outside of the ear.
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const d=i*.012
      lock([.1,-.078+d*.7,-.031],[.172-d,-.112+d,.098*side],
        [.012+d,-.013+d,.112*side],.025,2.1-.12*i)
    }
    lock([.074,-.06,-.061],[.01,-.062,-.143],[-.086,-.043,-.092],.012,2.2)
  }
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
  if(hair===0){
    // Nova’s gathered curls extend above and behind the hairline.
    for(let i=0;i<54;i++){
      const a=i*2.4,r=Math.sqrt(i/54)
      coil(.057+.126*r*Math.sin(a),.118+.043*Math.sin(i*1.6),.125*r*Math.cos(a),.042+.008*Math.cos(i),1.84)
    }
  }
  if(hair===0)for(let i=-5;i<=5;i++){
    const k=i/5
    coil(.083-.056*k*k+.006*Math.sin(i*2.7),-.086+.045*k*k,k*.089,.024+.005*Math.cos(i),1.92)
  }
  if(hair===9)for(const side of [-1,1])bun(.105,.058,side*.082,.053)
  if(hair===7){
    for(let i=-2;i<=2;i++)lock([.092,.075,0],[.15,.202,i*.036],[-.188,.141+i*.007,i*.012],.032,2+.21*i)
  }
  // Rounded clusters follow the dome instead of hanging over the eyes.
  function coil(x,y,z,r,light){
    strand(mobile?5:7,mobile?7:9,(t,c,s,a)=>{
      const u=(t-.5)*pi
      const rim=r*Math.cos(u)*(1+.18*Math.sin(a*3+u*2))
      const k=a*2+u*4+z*109
      return [v(x+r*Math.sin(u),y+rim*c,z+rim*s),light+.45*Math.sin(u)+.77*Math.cos(k)+.19*c]
    })
  }
  const curlSize=cropped?.013:({6:.043,10:.017,25:.034,26:.026})[hair]
  if(curlSize){
    const count=cropped?90:hair===10?65:hair===6?55:36
    for(let i=0;i<count;i++){
      const a=i*2.4+(cropped?.071*Math.sin(i*.72):0),r=Math.sqrt(i/count)
      const theta=r*(cropped?1.08:1.04)
      const x=(cropped?.127:.143)*Math.cos(theta)+(hair===6?.012:0)+.004*Math.sin(2.42*i)
      const y=(cropped?.114:.12)*Math.sin(a)*Math.sin(theta),z=(cropped?.103:.11)*Math.cos(a)*Math.sin(theta)
      coil(x,y,z,curlSize*(1+.12*Math.sin(i)),1.9+.3*Math.cos(i))
    }
  }
  if(hair===8){
    for(let i=-3;i<=3;i++)lock([.069,.026*i,0],[.178,.045*i-.027,.013],[.176-.009*i*i,.043*i+.06,-.013],.039,2+.15*i)
  }else if(hair===2||hair===24){
    // Offset waves from the part. Each tip sweeps away from the face.
    for(const side of [-1,1]){
      for(let i=0;i<6;i++){
        const f=i/5, y=-.094+.183*f
        const rise=.021*Math.cos(i*2.36+side)
        const z=side*(.118+.011*Math.sin(i*2))
        lock([.111-.032*Math.abs(2*f-1),y*.78,.023*side],
          [.174-.064*Math.abs(2*f-1)+rise,y*1.38,.092*side],
          [.072+rise,y*.85,z],.033,2.1+.18*Math.cos(i),.84)
        lock([.09,y*.6,.063*side],[.023+rise,y*1.19,.127*side],
          [.048+rise,y*.75,z*1.15],.024,1.78+.21*Math.sin(i),.78)
      }
    }
    for(const s of [-1,1])for(let i=0;i<3;i++){
      lock([.087,.047-i*.024,s*.072],[.013-i*.021,.091-i*.041,s*.131],
        [.025-i*.026,.057-i*.036,s*.133],.028,1.9)
    }
    lock([.092,-.069,-.033],[.158,-.109,.035],[.16,-.069,.052],.034,2.35)
    lock([.104,-.055,.019],[.143,-.138,.03],[.059,-.111,-.053],.031,2.17)
    lock([.112,-.065,.017],[.075,-.135,.002],[.042,-.099,-.064],.019,1.94)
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
      const end=hair===13?.04:hair===14?.043+.012*tousle:hair===36?.073+.013*tousle:.076+lift*.24
      const brow=hair===13||hair===14?.103:hair===15?.074:.084
      lock([.088,.035,z-side*.42],[.175+lift-.061*k*k,-.083,z+side],
        [end-.03*k*k,-brow+.039*k*k,z+side*.28],hair===12?.016:.024,1.96+.21*tousle)
    }
  }else if([16,17,20,21,22,23,37,38].includes(hair)){
    // Two offset fans from a central part. The longer curtains frame the
    // temples while keeping the brow line clear of the swimming goggles.
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const t=i/6, height=(hair===38?-.029:hair===17?-.006:hair===37?-.018:.011)+.052*t
      const z=side*(.103-.045*t)
      const sweep=hair===38?.016:hair===17?.023:hair===37?.027:.005
      const part=.008+.008*t
      lock([.133-.042*t,.041-t*.122,part],[.163-.048*t,-.026-t*.116,z*1.21],
        [height,-.003-.074*t,z+side*(sweep+.023*t)],.029,1.96+.12*Math.cos(i),.64)
      if(i<4)lock([.086,.034-.016*i,z*.63],[.044,-.058,z*1.41],
        [height-.066+.01*i,.045,z+side*sweep],.021,1.7+.12*i,.67)
    }
  }else if(!cropped&&[1,5,18,39].includes(hair)){
    for(let i=-5;i<=5;i++){
      const z=i*.017,k=Math.abs(i/5)
      const sweep=(hair===5?.065:hair===39?.005:.043)*(1-.75*k*k)
      const fringe=hair===5?.071:.049
      const tip=fringe-.038*k*k+(hair===39?0:.014*Math.sin(i*2.3))
      const lift=hair===1?.007*Math.cos(1.8*i)-.012:0
      lock([.1-.05*k,.051,z-sweep*.52],[.183-.061*k+lift,-.103,z+sweep],
        [tip,-(hair===5?.082:.105)+.058*k*k,z-sweep*.37],.025+.005*Math.cos(i),2.02+.22*Math.sin(i),.79)
    }
  }
  if(hair===1&&!cropped){
    lock([.12,-.051,.042],[.132,-.13,-.018],[.035,-.106,-.027],.025,2.25)
    lock([.115,-.063,.028],[.14,-.095,.055],[.077,-.103,.091],.021,2.03)
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const d=.023*i
      lock([.109,.052-d,side*.046],[.068,.082-d,side*.123],
        [.006+.022*Math.sin(i*2),.034-d,side*.117],.023,1.84+.23*i)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const damp=[],trail=[]
  for(let i=0;i<vertices.length;i+=3){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
    const excess=Math.max(0,Math.hypot(x/.137,y/.12,z/.106)-1)
    const loose=shape.length?T.MathUtils.smoothstep(-x,.042,.29):0
    const press=Math.min(.135,.56*excess)*(1-loose)
    damp.push(-Math.max(0,x)*press,-y*press+.034*loose,-z*(press+.19*loose))
    trail.push(.004*loose,.013*loose,.019*loose)
  }
  geometry.morphTargetsRelative=true
  geometry.morphAttributes.position=[new T.Float32BufferAttribute(damp,3),new T.Float32BufferAttribute(trail,3)]
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x0d0a11,shininess:43})
  // Strand shading stays fixed to the lock as the swimmer rolls. Fade
  // fine lines before they shimmer when the camera moves away.
  mat.defines={USE_UV:''}
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge = max(0.,dot(normal,normalize(vViewPosition)));
      float fibre = vUv.x*27.+1.8*sin(5.*vUv.y+vUv.x);
      float fade = 1.-smoothstep(.42,2.6,fwidth(fibre));
      float sheen = pow(max(0.,sin(3.14*vUv.y)),12.);
      float stripe = sin(fibre)*.31+sin(fibre*1.6)*.21;
      vec3 hairInk = diffuseColor.rgb*(.78+stripe*fade+.43*sheen);
      outgoingLight = mix(outgoingLight,hairInk,.65);
      outgoingLight += vec3(.27,.20,.14)*sheen*max(0.,stripe)*fade;
      outgoingLight *= .18+.82*smoothstep(.04,.31,edge);
      #include <opaque_fragment>`)
  }
  const mesh=new T.Mesh(geometry,mat)
  mesh.name='hair'
  head.add(mesh)
  const detail=detailIndices(geometry,medium,far)
  const base=mat.color.clone()
  return (time,wet,level=0)=>{
    detail(level)
    mesh.morphTargetInfluences[0]=wet
    mesh.morphTargetInfluences[1]=Math.sin(time*(wet?5:1.8))*(.21+.79*wet)
    if(!mat.transparent)mat.color.copy(base).multiplyScalar(1-.32*wet)
  }
}
