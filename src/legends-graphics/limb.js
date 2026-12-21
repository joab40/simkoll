// Continuous silhouette across elbow/knee. Width changes from muscle belly to
// tendon, with no outlined circles or separate rods at the joints.
export function drawLimb(c,root,joint,tip,widths,colors) {
  const edge=(a,b)=>{
    const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y)||1
    return [-y/d,x/d]
  }
  const u=edge(root,joint), v=edge(joint,tip)
  const sections=[]
  const slice=(a,b,n,t,r)=>sections.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,n,r])
  const [a,b,d]=widths
  slice(root,joint,u,0,a*.84)
  slice(root,joint,u,.32,a)
  slice(root,joint,u,.8,b*1.04)
  slice(root,joint,[(u[0]+v[0])/2,(u[1]+v[1])/2],1,b)
  slice(joint,tip,v,.24,b*1.13)
  slice(joint,tip,v,.63,b*.86)
  slice(joint,tip,v,1,d)
  const trace=(s,r)=>s.map(([x,y,n,w])=>[x+n[0]*w*r,y+n[1]*w*r])
  const shape=(from,to,color,outline=false)=>{
    const points=[...trace(sections,from),...trace(sections,to).reverse()]
    c.beginPath()
    for(let i=0;i<points.length;i++){
      const p=points[i],q=points[(i+1)%points.length]
      c.quadraticCurveTo(...p,(p[0]+q[0])/2,(p[1]+q[1])/2)
    }
    c.closePath()
    c.fillStyle=color;c.fill()
    if(outline){c.strokeStyle='#07132b';c.lineWidth=1.6;c.stroke()}
  }
  shape(-1,1,colors[0],true)
  shape(-.9,.53,colors[1])
  shape(-.79,-.56,colors[2])
}
