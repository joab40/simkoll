import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { drawCapPrint } from '../legends-graphics/caps.js'
import { athleteLook } from '../legends-graphics/identity.js'
import { goggles } from '../legends-graphics/goggle-styles.js'
import { hairstyle } from './hair.js'
import { eyes } from '../legends-graphics/materials.js'
import { bindSpine } from './body-wave.js'
import { vec,skeleton } from './skeleton.js'

const pi=Math.PI
const X=vec(1),Z=vec(0,0,1)
const material=(color,shine=0x493932)=>new T.MeshPhongMaterial({color,specular:shine,shininess:76})
// Three bands and a narrow ink edge in the existing lighting pass.
// The soft transition limits shimmer on distant swimmers and mobile.
function illustrated(color,shine){
  const mat=material(color,shine)
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float edge = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float light = dot(normal, normalize(vec3(-.25,.84,.48)));
      float bands = .56 + .33*smoothstep(-.21,-.14,light)
                          + .21*smoothstep(.43,.50,light)
                          + .14*smoothstep(.87,.93,light);
      vec3 cel = diffuseColor.rgb * bands;
      outgoingLight = mix(outgoingLight,cel,.72);
      outgoingLight += vec3(.14,.28,.37)*smoothstep(.64,.99,light)*(1.-edge);
      outgoingLight = mix(vec3(.006,.011,.035),outgoingLight,smoothstep(.1,.35,edge));
      #include <opaque_fragment>`)
  }
  return mat
}
function mesh(parent,geometry,mat){
  const obj=new T.Mesh(geometry,mat)
  parent.add(obj)
  return obj
}
function group(parent){
  const g=new T.Group()
  parent.add(g)
  return g
}
// Rigid details move together with the head or palm. Batch their draw calls
// before adding anything independently animated (mouth and teeth).
function batchDetails(parent){
  const parts=new Map()
  for(const child of parent.children){
    if(!child.isMesh)continue
    if(!parts.has(child.material))parts.set(child.material,[])
    parts.get(child.material).push(child)
  }
  for(const [mat,meshes] of parts){
    if(meshes.length<2)continue
    const geometry=mergeGeometries(meshes.map(child=>{
      child.updateMatrix()
      return child.geometry.clone().applyMatrix4(child.matrix)
    }))
    if(!geometry)continue
    parent.remove(...meshes)
    mesh(parent,geometry,mat)
  }
}
// One immutable mesh geometry for all the eyes, hair and fingertips of
// this swimmer. Transforms and materials stay independent.
function ellipsoids(mobile){
  const sphere=mobile?new T.SphereGeometry(1,12,8):new T.SphereGeometry(1,24,16)
  return (parent,mat,radii,center,rotation=[0,0,0])=>{
    const o=mesh(parent,sphere,mat)
    o.scale.set(...radii)
    o.position.set(...center)
    o.rotation.set(...rotation)
    return o
  }
}
function curve(parent,mat,r,points){
  const path=new T.CatmullRomCurve3(points.map(x=>vec(...x)))
  return mesh(parent,new T.TubeGeometry(path,16,r,8),mat)
}
function texture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// A continuous ring mesh follows the bone axes. Intermediate rings blend
// the two tangents at each joint so the skin never separates at the elbow.
function surface(parent,mat,count,segments=22){
  const g=new T.BufferGeometry()
  const n=segments*count
  const attr=new T.BufferAttribute(new Float32Array(n*3),3)
  g.setAttribute('position',attr)
  const indices=[]
  for(let i=1;i<count;i++)for(let j=0;j<segments;j++){
    const a=(i-1)*segments+j,b=(i-1)*segments+(j+1)%segments
    indices.push(a,b,a+segments,a+segments,b,b+segments)
  }
  g.setIndex(indices)
  mesh(parent,g,mat).frustumCulled=false
  const cos=Array.from({length:segments},(_,j)=>Math.cos(j*2*pi/segments))
  const sin=cos.map((_,j)=>Math.sin(j*2*pi/segments))
  const uv=new T.BufferAttribute(new Float32Array(n*2),2)
  for(let i=0;i<n;i++)uv.setXY(i,cos[i%segments]*.53+sin[i%segments]*.25,Math.floor(i/segments)/count)
  g.setAttribute('uv',uv)
  return fn=>{
    for(let i=0;i<count;i++)for(let j=0;j<segments;j++){
      const v=fn(i,cos[j],sin[j])
      attr.setXYZ(i*segments+j,v.x,v.y,v.z)
    }
    attr.needsUpdate=true
    g.computeVertexNormals()
  }
}
function profile(parent,mat,rows,shape){
  surface(parent,mat,rows.length,40)((i,c,s)=>{
    const [x,y,z,offset=0]=rows[i]
    const v=vec(x,y*c+offset,z*s)
    if(shape)shape(v,c,s)
    return v
  })
}
function cap(parent,id){
  const mat=illustrated(0xffffff,0x677487)
  mat.map=texture(400,300,c=>{
    c.scale(4,4)
    drawCapPrint(c,id)
  })
  const points=[],uv=[],index=[],n=48,rows=22
  // Crown with the temples cut above the ears.
  // Duplicate the back seam so lettering reads left-to-right on both
  // temples without interpolating across the whole print at the join.
  const stride=n+2
  for(let i=0;i<=rows;i++)for(let j=0;j<stride;j++){
    const near=j<=n/2
    const a=2*pi*(near?j:j-1)/n
    const theta=(1.65+.54*Math.cos(a))*(1-i/rows)
    const r=Math.sin(theta)
    const x=.132*Math.cos(theta),y=.115*r*Math.cos(a)+.003,z=.102*r*Math.sin(a)
    points.push(x,y,z)
    uv.push(.5+(near?-1:1)*(y-.008)/.243,(x+.056)/.19)
    const k=i*stride+j
    if(i<rows&&j!==n/2&&j<stride-1)index.push(k,k+1,k+stride,k+1,k+stride+1,k+stride)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index);geo.computeVertexNormals()
  mesh(parent,geo,mat)
}
// Tied or swept hair when a swimmer chooses no cap. Keep the volume
// close to the skull so the outline clears the arms in streamline.
function face(parent,model,skin,shade,ellipsoid,look,mobile){
  const head=group(parent)
  const f=model.face??{}
  const adjust=key=>(f[key]??0)/5
  const spread=.042+.005*adjust('space')
  const smile=.004*adjust('smile')
  const lip=-.073+.008*adjust('mouthHeight')
  const mouthWidth=.025+.007*adjust('mouthWidth')
  const eyeSize=1+.13*adjust('size')
  head.scale.set(1.15+.05*adjust('length'),1.1,look.skull+.06*adjust('width'))
  const style=goggles[model.goggles]
  const rim=material(0x071325),glass=material(0xffffff,0xcceeff),seal=material(style?.frame??0x9facbc)
  const band=style ? material(style.band) : rim
  if(model.goggles)glass.map=texture(128,128,c=>{
    const g=c.createLinearGradient(36,5,76,108)
    const palette=style.colors
    palette.forEach((v,i)=>g.addColorStop(i/(palette.length-1),v.slice(0,7)))
    c.fillStyle=g;c.fillRect(0,0,128,128)
    c.fillStyle='#ffffffa8';c.rotate(.35);c.fillRect(61,-32,7,150)
  })
  profile(head,skin,[[-.128,.01,.015,-.052],[-.12,.037,.039,-.049],[-.097,.064,.066,-.025],
    [-.063,.081,.082,-.011],[-.036,.094,.088,-.003],[.005,.099,.091],[.038,.098,.09],
    [.075,.077,.073],[.108,.04,.038],[.117,.002,.002]],(v,c)=>{
    const low=Math.max(0,-v.x/.128)
    v.z*=1+(look.jaw-1+.10*adjust('jaw'))*low+.11*adjust('chinWidth')*low**4+
      .073*adjust('cheeks')*Math.exp(-((v.x+.042)**2)/.0005)
    v.x-=.012*adjust('chin')*low**4
    // Flatten the planes under the lenses.
    if(c<-.58)v.y-=.008*Math.sin((c+1)*pi/.42)
  })
  const whites=material(0xfff9e9),iris=material(eyes[model.eyes]),brow=material([look.palette.hair[0],0xac712e,0xb04721,0x522917,0x181521][f.browColor||0])
  if(model.cap)cap(head,model.cap)
  else hairstyle(head,model,look.palette.hair,mobile)
  for(const s of [-1,1]){
    const ear=-.039+.008*adjust('earHeight')
    ellipsoid(head,skin,[.03+.006*adjust('ears'),.021,.013],[ear,.014,s*.086],[0,0,.2])
    ellipsoid(head,shade,[.014,.009,.004],[ear,.011,s*.096])
    const level=.026+.007*adjust('height')
    curve(head,brow,(.005+.0018*adjust('thickness'))*look.brow,[
      [level-.004*adjust('angle'),-.098,s*.018],[level+.008+.005*adjust('arch'),-.092,s*spread],
      [level-.003+.005*adjust('angle'),-.078,s*.064]])
    if(look.freckles||f.freckles)for(const [x,y,z] of [[-.028,-.095,.036],[-.034,-.09,.046],[-.027,-.085,.054]]){
      ellipsoid(head,shade,[.002,.002,.002],[x,y,s*z])
    }
    if(!model.goggles){
      ellipsoid(head,whites,[.014*eyeSize+.003*adjust('opening'),.007,.022*eyeSize],[.002,-.096,s*spread],[-s*.37,s*.2*adjust('slant'),0])
      ellipsoid(head,iris,[.013*eyeSize,.007,.012*eyeSize],[.002,-.1,s*spread])
      ellipsoid(head,rim,[.009,.005,.007],[.002,-.105,s*spread])
      ellipsoid(head,whites,[.003,.002,.003],[.007,-.11,s*spread])
    }
    if(model.goggles){
      const g=group(head)
      g.position.set(.004,-.096,s*(spread+.003));g.rotation.x=-s*.32
      ellipsoid(g,rim,[.031,.02,.044],[0,0,0])
      ellipsoid(g,seal,[.026,.016,.042],[0,-.013,0])
      ellipsoid(g,glass,[.023,.014,.039],[0,-.018,0])
      curve(head,band,.006,[[.005,-.078,s*.074],[.006,-.047,s*.095],[.01,.003,s*.104],[.019,.063,s*.09],[.036,.115,s*.018]])
      curve(head,seal,.0028,[[.009,-.078,s*.074],[.012,-.047,s*.092],[.017,.003,s*.105],[.024,.063,s*.091],[.041,.114,s*.018]])
      if(style.compact)g.scale.set(.84,1.08,.90)
      else if(style.shape==='blade'||style.shape==='wing')g.scale.set(.87,1,1.05)
    }
    curve(head,shade,.0025,[[-.048,-.107,s*.017],[-.044,-.111,s*.012],[-.044,-.114,s*.007]])
  }
  if(style)curve(head,material(style.bridge),style.compact?.0036:.006,[[.005,-.116,-.02],[.006,-.12,0],[.005,-.116,.02]])
  const tip=-.041-.006*adjust('noseLength')
  ellipsoid(head,skin,[.034+.004*adjust('noseLength'),.018,.015],[-.022,-.099,0],[0,0,.41])
  ellipsoid(head,skin,[.012,.013,.018+.005*adjust('noseWidth')],[tip,-.111-.004*adjust('tip'),0])
  curve(head,shade,.0025,[[lip+smile,-.099,-mouthWidth],[lip-.004,-.103,0],[lip+smile,-.099,mouthWidth]])
  if(f.mole)ellipsoid(head,brow,[.0028,.003,.003],[-.053,-.089,.052])
  if(f.dimple)for(const side of [-1,1])ellipsoid(head,shade,[.005,.003,.003],[lip,-.094,side*.037])
  if(model.beard){
    const bristles=material(look.palette.hair[1])
    if(model.beard===2)bristles.color.lerp(skin.color,.48)
    if(model.beard!==2)for(const side of [-1,1]){
      curve(head,bristles,.006,[[lip+.018,-.109,0],[lip+.016,-.104,.021*side],[lip+.008,-.095,.037*side]])
    }
    if(model.beard>=3){
      const full=model.beard===5
      profile(head,bristles,[[full?-.171:-.138,.004,.012,-.056],
        [full?-.15:-.128,.027,full?.05:.031,-.059],[-.111,.036,model.beard===3?.031:.053,-.061],
        [lip-.015,.012,.023,-.087]])
    }
    if(model.beard===2||model.beard>=4){
      const thickness=model.beard===5?.025:model.beard===4?.016:.009
      for(const side of [-1,1])curve(head,bristles,thickness,[
        [-.045,-.012,.084*side],[-.094,-.031,.066*side],[-.109,-.065,.051*side],[-.106,-.085,0]])
    }
  }
  if(mobile)batchDetails(head)
  const mouth=ellipsoid(head,material(0x38121a),[.008,.008,mouthWidth],[lip,-.102,0])
  const teeth=ellipsoid(head,material(0xfff8ef),[.0034,.003,mouthWidth*.58],[lip+.007,-.109,0])
  return (pose)=>{
    teeth.visible=pose.m.breath>.62
    head.position.copy(pose.head);head.quaternion.copy(pose.headRotation)
    mouth.scale.x=.003+.0015*adjust('fullness')+.014*pose.m.breath
    mouth.scale.z=mouthWidth*(1-.28*pose.m.breath)
  }
}

// Parallel transport a radial frame down the limb, maintaining a stable
// plane for the wrist and the five fingers even in full streamline.
function limb(parent,mat,rows,width,segments){
  const update=surface(parent,mat,rows.length,segments)
  // Keep the frame of each ring for the life of the limb. The surface
  // copies each point into its position buffer before reading the next.
  const rings=rows.map(([t,r,ratio=1])=>({
    t,radius:width*r,span:width*r*ratio,
    bend:Math.min(1,Math.max(0,(t-.82)/.36)),
    offset:Math.max(0,.012*(1-Math.abs(t-1)/.18)),
    center:vec(),dir:vec(),y:vec(),z:vec(),
  }))
  const u=vec(),v=vec(),delta=vec(),radial=vec(),point=vec(),rotation=new T.Quaternion()
  function vertex(i,co,si){
    const {center,y,z}=rings[i]
    return point.copy(center).addScaledVector(y,co).addScaledVector(z,si)
  }
  return (a,b,c,guide)=>{
    u.subVectors(b,a).normalize()
    v.subVectors(c,b).normalize()
    delta.subVectors(v,u)
    radial.crossVectors(guide,u).normalize()
    let axis=u
    for(const {t,center,dir,bend,offset,y,z,span,radius} of rings){
      if(t<1)center.copy(a).lerp(b,t)
      else center.copy(b).lerp(c,t-1)
      if(offset)center.addScaledVector(delta,offset)
      dir.copy(u).lerp(v,bend).normalize()
      radial.applyQuaternion(rotation.setFromUnitVectors(axis,dir))
      axis=dir
      y.copy(radial).multiplyScalar(span)
      z.crossVectors(dir,radial).multiplyScalar(radius)
    }
    update(vertex)
  }
}
function hand(parent,skin,side,ellipsoid){
  const palm=group(parent)
  profile(palm,skin,[[-.023,.008,.01],[0,.027,.032],[.033,.026,.043],[.076,.022,.044],[.1,.017,.041],[.107,.008,.031]])
  for(let i=0;i<4;i++){
    const z=side*(i-1.5)*.021
    const l=[.081,.089,.082,.067][i]
    const r=i===3?.009:.0105
    curve(palm,skin,r,[[.087,0,z],[.105+l*.46,-.004,z*1.04],[.099+l,-.016,z*1.12]])
    ellipsoid(palm,skin,[r,r,r],[.099+l,-.016,z*1.12])
  }
  curve(palm,skin,.013,[[.018,-.003,-side*.024],[.054,-.014,-side*.047],[.092,-.025,-side*.059]])
  ellipsoid(palm,skin,[.013,.013,.013],[.092,-.025,-side*.059])
  return palm
}
function foot(parent,skin){
  const foot=group(parent)
  profile(foot,skin,[[-.066,.015,.017],[-.047,.042,.034],[-.012,.05,.037],[.035,.04,.039],
    [.089,.029,.045],[.132,.022,.046],[.164,.018,.04],[.18,.006,.029]])
  return foot
}
const armRows=[[-.28,.018],[-.222,.063],[-.145,.081],[-.07,.091],[.018,.094],[.14,.088],[.25,.075],[.39,.066,1.14],
  [.5,.062,1.18],[.64,.058,1.12],[.8,.048],[.89,.044],[.96,.044],[1,.043],[1.04,.043],[1.12,.044],[1.26,.05,1.08],[1.46,.046],
  [1.71,.036],[1.92,.029],[2,.028],[2.05,.021],[2.08,.005]]
const legRows=[[.64,.063],[.73,.074],[.85,.065],[.96,.059],[1,.058],[1.12,.06],[1.32,.066,1.1],
  [1.45,.062,1.09],[1.62,.05],[1.85,.036],[2,.033],[2.07,.018]]
const suitRows=[[-.27,.044],[-.19,.088],[-.08,.106,1.14],[.1,.107,1.16],[.27,.11,1.1],[.51,.101,1.08],
  [.7,.089],[.79,.08],[.795,.071]]

function fabric(color,kit){
  const mat=illustrated(color,0x383c57)
  if(kit.print==='plain')return mat
  mat.color.set(0xffffff)
  mat.map=texture(256,256,(c,w,h)=>{
    c.fillStyle=color;c.fillRect(0,0,w,h)
    c.lineWidth=kit.print==='bolt'?6:3;c.strokeStyle=kit.trim
    c.globalAlpha=kit.print==='graphite'?.2:.72
    for(let i=-1;i<4;i++){
      c.beginPath()
      for(let x=0;x<=w;x++){
        const offset={bolt:x*.4-(x%84)*.89,wave:Math.sin(x*.04)*16,prism:Math.abs(x-128)*.64,
          pixel:Math.floor(x/20)*11,aurora:-x*.58+13*Math.sin(x*.038),graphite:x*.84}[kit.print]
        c.lineTo(x,offset+i*82)
      }
      c.stroke()
    }
  })
  mat.map.wrapS=T.RepeatWrapping
  return mat
}

export function makeAthlete(scene,p,mobile=false){
  const {model,build,width:size}=p
  const look=athleteLook(model)
  const {onePiece,kit,body:[shadow,tone],parts}=look
  const waist=parts.belly-1
  const skin=illustrated(tone,0x543a2b)
  const shade=material(shadow)
  const shorts=fabric(kit.shorts,kit)
  const accent=material(kit.trim)
  const torso=group(scene),legs=group(scene)
  const top=onePiece?fabric(kit.shirt,kit):skin
  profile(torso,top,[[-.09,.07,.092],[-.033,.116,.16],[.05,.119,.162],[.128,.107,.144],
    [.205,.099,.134],[.278,.113,.149],[.363,.128,.173],[.432,.139,.191],[.5,.131,.205],
    [.548,.115,.218],[.581,.094,.198],[.612,.078,.129],[.631,.068,.075]],
    (v,c,s)=>{
      const bell=(x,w)=>Math.exp(-((v.x-x)**2)/w)
      const pecs=bell(.468,.0045)*(.024-.027*Math.exp(-s*s*55))
      const abs=bell(.28,.019)*.007*Math.sin(v.x*79)*Math.exp(-s*s*5)
      const back=bell(.461,.01)*.016*(1-Math.exp(-s*s*30))
      const abdomen=waist*bell(.226,.009)
      v.y+=c<0?(pecs+abs+.17*abdomen)*c:back*c
      v.z*=1+abdomen
      v.z*=size*(1+.07*(build?.shoulders??0)*bell(.514,.018))
    })
  profile(torso,skin,[[.61,.064,.071],[.637,.067,.073],[.72,.062,.059],[.742,.028,.03]])
  if(onePiece){
    profile(torso,accent,[[.611,.079,.13*size],[.623,.073,.097*size]])
    for(const side of [-1,1]){
      curve(torso,accent,.007,[[.086,.038,side*.155],[.23,.035,side*.133*size*parts.belly],[.4,.046,side*.174*size],[.525,.08,side*.159*size]])
      curve(torso,accent,.005,[[.13,-.086,side*.099*size],[.292,-.086-.1*waist,side*.106*size*(1+.6*waist)],[.455,-.108,side*.136*size],[.61,-.049,side*.094*size]])
    }
  }
  profile(torso,shorts,[[-.101,.065,.114],[-.049,.132,.178],[.01,.131,.173],[.09,.12,.158],[.119,.114,.152]])
  profile(torso,accent,[[.092,.122,.16],[.101,.12,.159]])
  const moveSpine=bindSpine(torso.children)
  const ellipsoid=ellipsoids(mobile)
  const segments=mobile?12:22
  const moveHead=face(torso,model,skin,shade,ellipsoid,look,mobile)
  const movers=[1,-1].map(side=>{
    const moveArm=limb(torso,skin,armRows,size*parts.arms*(1+.11*(build?.arms??0)),segments)
    const moveLeg=limb(legs,skin,legRows,size*(1+.09*(build?.calves??0)),segments)
    const thigh=size*parts.thighs*(1+.095*(build?.thighs??0))
    const suit=limb(legs,shorts,suitRows,thigh,segments)
    const stripe=limb(legs,accent,[[.733,.087],[.769,.084]],thigh,segments)
    const palm=hand(torso,skin,side,ellipsoid),toe=foot(legs,skin)
    if(mobile)batchDetails(palm)
    // Keep the fingertips on the wall at exactly the recorded finish.
    palm.scale.setScalar(parts.hands)
    const palmOrigin=vec()
    const seam=group(legs)
    curve(seam,accent,.005,[[0,0,side*.1*thigh],[.106,-.027,side*.109*thigh],[.25,.004,side*.1*thigh],[.337,.012,side*.083*thigh]])
    return ({arm,leg})=>{
      const {shoulder,elbow,wrist,hand}=arm
      palmOrigin.copy(wrist).addScaledVector(hand,.19*(1-parts.hands))
      moveArm(shoulder,elbow,palmOrigin,Z)
      palm.position.copy(palmOrigin)
      if(arm.twist){
        // Keep the hand frame continuous as the arm passes the hip (-X).
        palm.rotation.set(arm.twist,-Math.asin(T.MathUtils.clamp(hand.z,-1,1)),Math.atan2(hand.y,hand.x),'ZYX')
      }else palm.quaternion.setFromUnitVectors(X,hand)
      const {hip,knee,ankle,foot}=leg
      moveLeg(hip,knee,ankle,Z);suit(hip,knee,ankle,Z);stripe(hip,knee,ankle,Z)
      seam.position.copy(hip);seam.quaternion.setFromUnitVectors(X,knee.clone().sub(hip).normalize())
      toe.position.copy(ankle);toe.quaternion.setFromUnitVectors(X,foot)
    }
  })
  torso.scale.setScalar(p.size);legs.scale.setScalar(p.size)
  return (time,pose=skeleton(p,time))=>{
    torso.position.copy(pose.center);torso.quaternion.copy(pose.trunk)
    legs.position.copy(pose.center);legs.quaternion.copy(pose.lower)
    moveSpine(pose.wave)
    moveHead(pose)
    pose.limbs.forEach((limb,i)=>movers[i](limb))
    return pose
  }
}
