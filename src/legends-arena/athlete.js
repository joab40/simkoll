import { makeHand } from './hand.js'
import { portrait } from './portrait.js'
import { ramp } from './race.js'
import { hairShape } from '../../shared/legends-hair.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { drawCapPrint,capColor } from '../legends-graphics/caps.js'
import { athleteLook } from '../legends-graphics/identity.js'
import { techSuit } from '../../shared/legends-tech-suits.js'
import { paintFabric } from '../legends-graphics/tech-fabric.js'
import { goggles } from '../legends-graphics/goggle-styles.js'
import { hairstyle } from './hair.js'
import { raceSkin,paintTrunk,paintArm,paintNeck } from './athlete-art.js'
import { raceLens } from './race-lenses.js'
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
// Batch rigid details only. Materials and animated surfaces stay independent.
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
      const part=child.geometry.clone().applyMatrix4(child.matrix)
      // Three flips winding for a mirrored object. Once both lenses share
      // one draw call we need to preserve that flip in the index buffer.
      if(child.matrix.determinant()<0){
        const index=part.index.array
        for(let i=0;i<index.length;i+=3){
          const first=index[i]
          index[i]=index[i+1]
          index[i+1]=first
        }
      }
      return part
    }))
    if(!geometry)continue
    parent.remove(...meshes)
    mesh(parent,geometry,mat)
  }
}
// One immutable mesh geometry for ears and nails of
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
  if(typeof document==='undefined')return null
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
function surface(parent,mat,count,segments=22,armProfile=null){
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
  for(let i=0;i<n;i++){
    const ring=Math.floor(i/segments)
    if(armProfile)uv.setXY(i,1-Math.acos(cos[i%segments])/pi,1-(armProfile[ring][0]+.28)/2.4)
    else uv.setXY(i,cos[i%segments]*.53+sin[i%segments]*.25,ring/count)
  }
  g.setAttribute('uv',uv)
  return (fn,project)=>{
    for(let i=0;i<count;i++)for(let j=0;j<segments;j++){
      const v=fn(i,cos[j],sin[j])
      attr.setXYZ(i*segments+j,v.x,v.y,v.z)
      if(project)project(uv,i*segments+j,v,cos[j])
    }
    attr.needsUpdate=true
    g.computeVertexNormals()
  }
}
function profile(parent,mat,rows,shape,project){
  surface(parent,mat,rows.length,40)((i,c,s)=>{
    const [x,y,z,offset=0]=rows[i]
    const v=vec(x,y*c+offset,z*s)
    if(shape)shape(v,c,s)
    return v
  },project)
}
function cap(parent,id,hair,{scalp,sides:n},club){
  const {buns,length,curls}=hairShape(hair)
  const tuck=buns?.014:length?.009:curls?.005:0
  const mat=illustrated(0xf1f5ff,0x677487)
  mat.map=texture(400,300,c=>{
    c.scale(4,4)
    if(id>=14){
      c.fillStyle=capColor(id,club)
      c.fillRect(0,0,100,75)
      c.translate(55,28)
      c.rotate(-.16)
      c.scale(id===14?.58:.7,.56)
      c.translate(-50,-37)
    }
    drawCapPrint(c,id,false,club)
  })
  const points=[],uv=[],index=[],rows=n===40?14:22
  // Sample the fitted head at the exact height of the silicone rim.
  // A sphere alone would leave a visor over the brow and a gap at the nape.
  function contour(column,x){
    let b=column+n
    while(b+n<scalp.count&&scalp.getX(b)<x)b+=n
    const a=b-n
    const u=(x-scalp.getX(a))/(scalp.getX(b)-scalp.getX(a))
    return [T.MathUtils.lerp(scalp.getY(a),scalp.getY(b),u),T.MathUtils.lerp(scalp.getZ(a),scalp.getZ(b),u)]
  }
  // Duplicate the back seam so lettering reads left-to-right on both
  // temples without interpolating across the whole print at the join.
  const stride=n+2
  for(let i=0;i<=rows;i++)for(let j=0;j<stride;j++){
    const near=j<=n/2
    const column=(near?j:j-1)%n
    const a=2*pi*column/n
    const c=Math.cos(a),s=Math.sin(a)
    const theta=(1.615+.48*c-.035*s*s)*(1-Math.max(0,i-1)/(rows-1))
    // A slim rolled hem lies flush to the brow and sweeps behind the ear.
    const edge=i===0?-.004:i===1?.002:i===2?.004:.0035
    const r=Math.sin(theta)
    const x=.13*Math.cos(theta)
    const rounded=ramp(x,.012,.091)*ramp(i,1,6)
    const [sy,sz]=contour(column,Math.min(x,.116))
    const volume=tuck*Math.max(0,c)*ramp(i,1,7)
    const y=T.MathUtils.lerp(sy+edge*c,.118*r*c+.002,rounded)+c*r*volume
    const z=T.MathUtils.lerp(sz+edge*s,.102*r*s,rounded)+s*r*volume*.6
    points.push(x,y,z)
    uv.push(.5+(near?-1:1)*(y-.008)/.243,(x+.056)/.19)
    const k=i*stride+j
    if(i<rows&&j!==n/2&&j<stride-1)index.push(k,k+1,k+stride,k+1,k+stride+1,k+stride)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index);geo.computeVertexNormals()
  const normals=geo.attributes.normal
  for(let i=0;i<=rows;i++)for(const seam of [0,n/2]){
    const a=i*stride+seam,b=a+(seam?1:stride-1)
    const normal=vec().fromBufferAttribute(normals,a).add(vec().fromBufferAttribute(normals,b)).normalize()
    normals.setXYZ(a,normal.x,normal.y,normal.z)
    normals.setXYZ(b,normal.x,normal.y,normal.z)
  }
  mesh(parent,geo,mat).name='race-cap'
}

function face(parent,player,skin,shade,ellipsoid,look,mobile){
  const {model}=player
  const head=group(parent)
  const f=model.face??{}
  const adjust=key=>(f[key]??0)/5
  const spread=.042+.005*adjust('space')
  head.scale.set(1.15+.05*adjust('length'),1.1,look.skull+.06*adjust('width'))
  const style=goggles[model.goggles]
  const seal=style&&material(style.frame)
  const band=style&&material(style.band)
  const lens=style&&raceLens(style,texture,mobile)
  const strap=model.cap?.087:.105
  const headForm=portrait(head,player,look,mobile,texture)
  if(model.cap)cap(head,model.cap,model.hair,headForm,model.swimClub)
  const hair=!model.cap?hairstyle(head,model,look.palette.hair,mobile,look.palette.skin.shadow):null
  const details=group(head),equipment=group(head)
  for(const s of [-1,1]){
    const ear=-.028+.008*adjust('earHeight')
    ellipsoid(details,skin,[.032+.006*adjust('ears'),.023,.015],[ear,.008,s*.089],[0,0,.2])
    ellipsoid(details,shade,[.018,.012,.005],[ear+.003,.008,s*.100],[0,0,.2])
    ellipsoid(details,skin,[.013,.009,.004],[ear-.001,.003,s*.103],[0,0,.42])
    ellipsoid(details,shade,[.006,.005,.003],[ear-.005,-.001,s*.106])
    if(style){
      lens(equipment,s,spread)
      const lower=[[.005,-.078,s*.074],[.006,-.047,s*.095],[.01,.003,s*strap]]
      const upper=[[.009,-.078,s*.074],[.012,-.047,s*.092],[.017,.003,s*(strap+.001)]]
      if(model.cap){
        lower.splice(2,0,[.007,-.021,s*.094])
        upper.splice(2,0,[.014,-.021,s*.094])
      }else{
        lower.push([.019,.063,s*(strap-.014)],[.036,.115,s*.018])
        upper.push([.024,.063,s*(strap-.013)],[.041,.114,s*.018])
      }
      curve(equipment,band,.006,lower)
      curve(equipment,seal,.0028,upper)
    }
  }
  if(style)curve(equipment,material(style.bridge),style.compact?.0036:.005,[[.005,-.108,-.023],[.009,-.113,0],[.005,-.108,.023]])
  if(mobile){
    batchDetails(details)
    batchDetails(equipment)
  }
  return (pose,time,level,mood,wet)=>{
    const {m}=pose
    head.position.copy(pose.head);head.quaternion.copy(pose.headRotation)
    headForm.animate(m,time,level,mood)
    details.visible=level<2
    hair?.(time,wet??(m.backStart?1:ramp(m.launch,.54,.88)),level)
  }
}

// Parallel transport a radial frame down the limb, maintaining a stable
// plane for the wrist and the five fingers even in full streamline.
function limb(parent,mat,rows,width,segments){
  const update=surface(parent,mat,rows.length,segments,rows===armRows?rows:null)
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
      if(rows===armRows&&t<.22){
        // Sink the inner deltoid towards the clavicle as the humerus
        // rotates overhead. The socket stays attached to the ribs.
        const root=1-ramp(t,-.30,.22)
        center.lerp(a,root*.48)
        center.z-=Math.sign(a.z)*root*.054
        center.x+=root*.029
      }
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
function foot(parent,skin){
  const foot=group(parent)
  profile(foot,skin,[[-.066,.015,.017],[-.047,.042,.034],[-.012,.05,.037],[.035,.04,.039],
    [.089,.029,.045],[.132,.022,.046],[.164,.018,.04],[.18,.006,.029]])
  return foot
}
const armRows=[[-.30,0],[-.28,.036],[-.222,.061],[-.145,.078],[-.07,.087],[.018,.09,1.09],[.14,.086,1.11],[.25,.077,1.09],[.39,.064,1.12],
  [.5,.065,1.21],[.64,.060,1.13],[.8,.048],[.89,.044],[.96,.044],[1,.043],[1.04,.043],[1.12,.044],[1.26,.05,1.08],[1.46,.046],
  [1.71,.036],[1.92,.029],[2,.028],[2.05,.021],[2.08,.005]]
const legRows=[[.64,.063],[.73,.074],[.85,.065],[.96,.059],[1,.058],[1.12,.06],[1.32,.066,1.1],
  [1.45,.062,1.09],[1.62,.05],[1.85,.036],[2,.033],[2.07,.018]]
const suitRows=[[-.27,.044],[-.19,.088],[-.08,.106,1.14],[.1,.107,1.16],[.27,.11,1.1],[.51,.101,1.08],
  [.7,.089],[.79,.08],[.795,.071]]

function fabric(color,kit,top=false){
  const mat=illustrated(color,0x101329)
  if(kit.print==='plain'&&!top)return mat
  mat.color.set(0xffffff)
  mat.map=texture(256,256,(c,w,h)=>{
    const tech=techSuit(kit.print)
    if(tech){
      c.scale(w/200,top?h/200:-h/200)
      if(!top)c.translate(0,-400)
      paintFabric(c,tech)
      return
    }
    c.fillStyle=color;c.fillRect(0,0,w,h)
    c.save()
    c.lineWidth=kit.print==='bolt'?6:3;c.strokeStyle=kit.trim
    c.globalAlpha=kit.print==='graphite'?.2:.72
    for(let i=-1;kit.print!=='plain'&&i<4;i++){
      c.beginPath()
      for(let x=0;x<=w;x++){
        const offset={bolt:x*.4-(x%84)*.89,wave:Math.sin(x*.04)*16,prism:Math.abs(x-128)*.64,
          pixel:Math.floor(x/20)*11,aurora:-x*.58+13*Math.sin(x*.038),graphite:x*.84}[kit.print]
        c.lineTo(x,offset+i*82)
      }
      c.stroke()
    }
    c.restore()
    if(top){
      c.fillStyle='#06132d88'
      c.fill(new Path2D('M75 0Q174 124 36 215H200Q105 150 181 0Z'))
      c.fillStyle=kit.trim
      c.fill(new Path2D('M52 0L100 69Q135 132 47 209Q111 114 90 81ZM197 0Q141 76 189 122L161 98L176 129L126 95Z M194 142L150 129L200 212Z'))
      c.fillStyle='#def4ff40'
      c.fill(new Path2D('M24 50L60 23L95 99L55 52Z M195 60L229 32L247 37L220 43Z'))
    }
  })
  if(mat.map)mat.map.wrapS=T.RepeatWrapping
  return mat
}

export function makeAthlete(scene,p,mobile=false){
  const {model,build,width:size}=p
  const look=athleteLook(model)
  const {onePiece,kit,body:[shadow],parts}=look
  const waist=parts.belly-1
  const palette=look.palette.skin
  const skin=raceSkin(palette)
  const arms=raceSkin(palette,texture(mobile?96:192,mobile?256:512,(c,w,h)=>paintArm(c,w,h,palette)))
  const shade=material(shadow)
  const nail=material(palette.tone,0x100a0a)
  const shorts=fabric(kit.shorts,kit)
  const accent=material(kit.trim)
  const torso=group(scene),legs=group(scene)
  const top=onePiece||p.gym?fabric(kit.shirt,kit,true):raceSkin(palette,
    texture(mobile?192:320,mobile?288:480,(c,w,h)=>paintTrunk(c,w,h,palette)))
  profile(torso,top,[[-.09,.07,.092],[-.033,.116,.16],[.05,.119,.162],[.128,.107,.144],
    [.205,.099,.134],[.278,.113,.149],[.363,.128,.173],[.432,.139,.191],[.5,.131,.205],
    [.543,.12,.224],[.57,.105,.218],[.588,.09,.19],[.608,.077,.139],[.627,.068,.094],[.642,.064,.068]],
    (v,c,s)=>{
      const bell=(x,w)=>Math.exp(-((v.x-x)**2)/w)
      const pecs=bell(.468,.0045)*(.024-.027*Math.exp(-s*s*55))
      const abs=bell(.28,.019)*.007*Math.sin(v.x*79)*Math.exp(-s*s*5)
      const back=bell(.461,.01)*.016*(1-Math.exp(-s*s*30))
      const abdomen=waist*bell(.226,.009)
      v.y+=c<0?(pecs+abs+.17*abdomen)*c:back*c
      v.z*=1+abdomen
      v.z*=size*(1+.07*(build?.shoulders??0)*bell(.514,.018))
    },(uv,i,v,c)=>uv.setXY(i,1-Math.acos(c)/pi,(v.x+.09)/.72))
  const neck=raceSkin(palette,texture(128,96,(c,w,h)=>paintNeck(c,w,h,palette)))
  profile(torso,neck,[[.612,.067,.078],[.642,.066,.071],[.68,.062,.059],[.72,.062,.059],[.765,.037,.04]],
    null,(uv,i,v,c)=>uv.setXY(i,1-Math.acos(c)/pi,(v.x-.612)/.153))
  if(onePiece||p.gym){
    profile(torso,accent,[[.611,.079,.13*size],[.623,.073,.097*size]])
  }
  profile(torso,shorts,[[-.101,.065,.114],[-.049,.132,.178],[.01,.131,.173],[.09,.12,.158],[.119,.114,.152]])
  profile(torso,accent,[[.092,.122,.16],[.101,.12,.159]])
  const moveSpine=bindSpine(torso.children)
  const ellipsoid=ellipsoids(mobile)
  const segments=mobile?12:22
  const moveHead=face(torso,p,skin,shade,ellipsoid,look,mobile)
  const movers=[1,-1].map(side=>{
    const moveArm=limb(torso,arms,armRows,size*parts.arms*(1+.11*(build?.arms??0)),segments)
    const moveLeg=limb(legs,skin,legRows,size*(1+.09*(build?.calves??0)),segments)
    const thigh=size*parts.thighs*(1+.095*(build?.thighs??0))
    const suit=limb(legs,shorts,suitRows,thigh,segments)
    const stripe=limb(legs,accent,[[.733,.087],[.769,.084]],thigh,segments)
    const {palm,curl}=makeHand(torso,side,skin,nail,ellipsoid,mobile)
    const toe=foot(legs,p.gym?material(p.gym.shoes):skin)
    if(p.gym){
      profile(toe,material('#eef8ff'),[[-.069,.004,.018],[-.056,.014,.036],[.005,.014,.044],[.133,.012,.05],[.172,.01,.045],[.185,.004,.024]].map(row=>[...row,-.052]))
      for(const s of [-1,1])curve(toe,accent,.007,[[-.032,-.01,s*.035],[.015,-.027,s*.035],[.087,-.01,s*.045]])
      for(const dx of [.025,.05,.075])curve(toe,accent,.004,[[dx,.012,-.038],[dx,.048-dx*.18,0],[dx,.012,.038]])
    }
    // Keep the fingertips on the wall at exactly the recorded finish.
    palm.scale.setScalar(parts.hands)
    const palmOrigin=vec()
    const seam=group(legs)
    curve(seam,accent,.005,[[0,0,side*.1*thigh],[.106,-.027,side*.109*thigh],[.25,.004,side*.1*thigh],[.337,.012,side*.083*thigh]])
    return ({arm,leg},m,level)=>{
      const {shoulder,elbow,wrist,hand}=arm
      palmOrigin.copy(wrist).addScaledVector(hand,(p.gym?.1:.19)*(1-parts.hands))
      moveArm(shoulder,elbow,palmOrigin,Z)
      palm.position.copy(palmOrigin)
      const twist=arm.twist+curl(m,level)
      palm.rotation.set(twist,-Math.asin(T.MathUtils.clamp(hand.z,-1,1)),Math.atan2(hand.y,hand.x),'ZYX')
      const {hip,knee,ankle,foot}=leg
      moveLeg(hip,knee,ankle,Z);suit(hip,knee,ankle,Z);stripe(hip,knee,ankle,Z)
      seam.visible=level<2
      seam.position.copy(hip);seam.quaternion.setFromUnitVectors(X,knee.clone().sub(hip).normalize())
      toe.position.copy(ankle);toe.quaternion.setFromUnitVectors(X,foot)
    }
  })
  torso.scale.setScalar(p.size);legs.scale.setScalar(p.size)
  return (time,pose=skeleton(p,time),{detail=0,mood,wet,time:clock=time}={})=>{
    torso.position.copy(pose.center);torso.quaternion.copy(pose.trunk)
    legs.position.copy(pose.center);legs.quaternion.copy(pose.lower)
    moveSpine(pose.wave)
    moveHead(pose,clock,detail,mood,wet)
    pose.limbs.forEach((limb,i)=>movers[i](limb,pose.m,detail))
    return pose
  }
}
