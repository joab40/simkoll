import * as T from 'three'
import { ramp } from './race.js'
import { detailIndices,ringIndices } from './detail.js'

// The hand frame starts at the wrist. Local +X follows the middle finger,
// -Y is the palm and the thumb is on the inside of the streamline.
// Model the palm, then the five tapered digits as one indexed surface.
export function makeHand(parent,side,skin,nail,ellipsoid,mobile){
  const palm=new T.Group()
  palm.name='hand'
  parent.add(palm)
  const straight=[],relaxed=[],grip=[],indices=[],medium=[],far=[],nails=[]
  const segments=mobile?8:14
  function section(rows,point){
    const first=straight.length/3
    ringIndices(indices,first,rows-1,segments,1,1)
    ringIndices(medium,first,rows-1,segments,2,2)
    ringIndices(far,first,rows-1,segments,3,mobile?2:3)
    for(let i=0;i<rows;i++)for(let j=0;j<segments;j++){
      const a=2*Math.PI*j/segments
      for(const [pose,out] of [straight,relaxed,grip].entries()){
        const [x,y,z]=point(i,Math.cos(a),Math.sin(a),pose)
        out.push(x/1000,y/1000,z/1000)
      }
    }
  }
  // Wrist, heel of the hand, thumb pad, knuckles and the finger webs.
  const rings=[[-18,9,13],[0,23,29],[17,24,34],[34,23,39],[56,20,42],
    [77,17,43],[91,15,42],[99,12,39],[105,6,30],[106,0,0]]
  section(rings.length,(i,c,s,pose)=>{
    const [x,r,w]=rings[i]
    const edge=s*side
    const base=1-Math.abs(x-42)/55
    const arch=-(s*s)*r*.23
    const pad=base*Math.max(0,-edge)*6
    return [x-Math.max(0,edge)*ramp(x,65,108)*12,
      c*r+arch-pad-ramp(x,55,106)*pose*3,s*w-side*pad]
  })
  for(let finger=0;finger<5;finger++){
    const thumb=finger===4
    const root=thumb?20:[94,96,93,85][finger]
    const length=[87,94,88,74,91][finger]
    const radius=[10.2,10.6,9.7,8.5,12][finger]
    const cross=[1.17,1.08,.94,.98,.85,.85,.72,.76,.67,.47,0]
    const steps=[-.1,.04,.32,.45,.54,.67,.76,.84,.91,.97,1]
    const start=thumb?-24:(finger-1.5)*20.3
    // First knuckle, middle and end joint flex progressively. The
    // little finger curls more than the index in a relaxed hand.
    const paths=[0,1,2].map(pose=>{
      let x=root,y=thumb?-7:-.0019*start*start-(pose?2:0),z=start,last=0
      return steps.map(t=>{
        const bend=thumb?[.14,.36,.52][pose]:[.022,.24+.049*finger,.72][pose]
        const angle=bend*(t<.45?.54:t<.76?1.67:2.41)
        const spread=thumb?(t<.45?-.59:t<.76?-.29:.04)+pose*.074:start*.0013
        const reach=(t-last)*length
        x+=Math.cos(angle)*Math.cos(spread)*reach
        y-=Math.sin(angle)*reach
        z+=Math.sin(spread)*Math.cos(angle)*reach
        last=t
        return {x,y,z,angle}
      })
    })
    section(steps.length,(i,c,s,pose)=>{
      const {x,y,z,angle}=paths[pose][i]
      const r=radius*cross[i]
      return [x+Math.sin(angle)*c*r,y+Math.cos(angle)*c*r,side*z+s*r]
    })
    if(!mobile){
      const shape=ellipsoid(palm,nail,[.006,.0016,.0048],[0,0,0])
      const targets=paths.map(path=>{
        const {x,y,z,angle}=path[7]
        const r=radius*.69
        return {position:new T.Vector3((x+Math.sin(angle)*r)/1000,(y+Math.cos(angle)*r)/1000,side*z/1000),angle}
      })
      nails.push({shape,targets})
    }
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  const poses=[straight,relaxed,grip].map(points=>{
    const position=new T.Float32BufferAttribute(points,3)
    geo.setAttribute('position',position)
    geo.computeVertexNormals()
    return {position,normal:geo.attributes.normal.clone()}
  })
  for(const key of ['position','normal']){
    geo.setAttribute(key,poses[0][key])
    geo.morphAttributes[key]=poses.slice(1).map(frame=>frame[key])
  }
  const mesh=new T.Mesh(geo,skin)
  mesh.name='fingers'
  palm.add(mesh)
  const detail=detailIndices(geo,medium,far)
  function curl(m,level){
    detail(level)
    const deck=1-(m.blockStart?ramp(m.launch,-.04,.04):ramp(m.launch,0,.24))
    const grip=deck*(m.backStart?1:m.exchange?0:m.set)
    const rest=deck*(m.backStart?0:1-m.set)
    const recovery=m.swim*.21*ramp(-m.until,-1,-.65)
    const loose=Math.max(rest,.12*m.swim-recovery,.32*ramp(m.done,.08,.54))
    mesh.morphTargetInfluences[0]=loose
    mesh.morphTargetInfluences[1]=grip
    for(const {shape,targets:[open,relaxed,closed]} of nails){
      shape.visible=level===0
      if(!shape.visible)continue
      shape.position.copy(open.position).multiplyScalar(1-loose-grip)
        .addScaledVector(relaxed.position,loose).addScaledVector(closed.position,grip)
      shape.rotation.z=-(open.angle*(1-loose-grip)+relaxed.angle*loose+closed.angle*grip)
    }
    return side*rest*1.22
  }
  return {palm,curl}
}
