import React,{useLayoutEffect,useRef} from 'react'
import { Vector4 } from 'three'
import { cameraSwimmer } from './race.js'
import { guideX } from './guide-position.js'
import './guides.css'

// Clip in homogeneous coordinates before perspective division. This matters
// for low cameras where one end of the stripe can be behind the viewer.
export function clipSegment(a,b){
  for(const axis of ['z','x','y']){
    for(const sign of [-1,1]){
      const u=a.w+sign*a[axis],v=b.w+sign*b[axis]
      if(u<0&&v<0)return false
      if(u<0)a.lerp(b,u/(u-v))
      else if(v<0)b.lerp(a,v/(v-u))
    }
  }
  return a.w>0&&b.w>0
}

// Keep one imperative projection callback for the viewport. Changing a
// reference or hiding the overlay never reconstructs a WebGL scene.
export function Guides({guides,race,lines,lane}){
  const root=useRef(null),shot=useRef(null)
  useLayoutEffect(()=>{
    const a=new Vector4(),b=new Vector4()
    const width=race.lanes*1.25-.15
    const elements=Array.from(root.current.children)
    const last=shot.current
    function draw(camera,time,view,poses){
      shot.current={camera,time,view,poses}
      if(!lines.length)return
      const z=(race.swimmers.find(p=>p.lane===(lane??race.followLane))??cameraSwimmer(race,view,time)).z
      const tags=[]
      for(let i=0;i<lines.length;i++){
        const line=lines[i],el=elements[i]
        const swimmer=line.track?.p
        const x=guideX(line,race,time,poses?.[race.swimmers.indexOf(swimmer)])
        const point=(v,depth)=>v.set(x,.052,depth,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
        const depth=line.id==='PB'?(race.personal?.z??z):line.id==='PB 5'?swimmer.z:null
        point(a,depth==null?-width:depth-1.17)
        point(b,depth==null?width:depth+1.17)
        const hide=time<0||time>race.finish||!clipSegment(a,b)
        el.hidden=hide
        if(hide)continue
        const x1=50*(1+a.x/a.w),y1=50*(1-a.y/a.w)
        const x2=50*(1+b.x/b.w),y2=50*(1-b.y/b.w)
        el.firstChild.firstChild.setAttribute('d','M'+x1+' '+y1+'L'+x2+' '+y2)
        const tag=el.lastChild
        // Stagger labels if record times are close, including at a wall.
        const fraction=[.87,.14,.67,.34].find(f=>{
          const x=x1+(x2-x1)*f,y=y1+(y2-y1)*f
          if(x<4||x>96||y<17||y>85||tags.some(p=>Math.abs(p.x-x)<8&&Math.abs(p.y-y)<9))return false
          tags.push({x,y})
          tag.style.left=x+'%'
          tag.style.top=y+'%'
          return true
        })
        tag.hidden=!fraction
      }
    }
    guides.current=draw
    if(last)draw(last.camera,last.time,last.view,last.poses)
    return ()=>{guides.current=null}
  },[race,lines,guides,lane])
  return <div ref={root} className="ar-guides" aria-hidden="true">
    {lines.map(line=><div key={line.id} style={{'--guide':line.color}} hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke"/></svg>
      <b>{line.id}</b>
    </div>)}
  </div>
}
