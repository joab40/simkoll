// Relative screen height of the head, independent of pixel density.
// Choose from the pose alone so a backwards seek gives the same silhouette.
export function athleteDetail(camera,pose){
  const reach=camera.position.distanceTo(pose.center)
  const fraction=.16*pose.scale*camera.projectionMatrix.elements[5]/Math.max(.05,reach)
  return fraction>.115?0:fraction>.042?1:2
}

// Store the shorter index lists alongside the original. UVs, normals,
// expression targets and strand weights all keep the same vertex IDs.
// Only upload when a camera move crosses a detail threshold.
export function detailIndices(geometry,medium,far){
  const attr=geometry.index
  const indices=[attr.array.slice(),medium,far]
  let current=0
  return level=>{
    if(current===level)return
    const data=indices[level]
    attr.array.set(data)
    attr.needsUpdate=true
    geometry.setDrawRange(0,data.length)
    current=level
  }
}

export function ringIndices(out,start,steps,sides,step,skip){
  for(let i=0;i<steps;i+=step){
    const row=start+i*sides,next=start+Math.min(i+step,steps)*sides
    for(let j=0;j<sides;j+=skip){
      const k=j+skip>=sides?0:j+skip
      out.push(row+j,row+k,next+j,next+j,row+k,next+k)
    }
  }
  return out
}
