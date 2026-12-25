import * as T from 'three'

// One moulded shell per eye. The stepped rim, frame and mirror share a
// texture, with a different cross-section for each family's temple and cup.
export function raceLens(style,texture,mobile){
  const small=style.compact
  const blade=style.shape==='blade',wing=style.shape==='wing',edge=style.shape==='edge'
  const color=texture(128,128,c=>{
    c.fillStyle='#06132a';c.fillRect(0,0,128,128)
    const disc=(r,fill)=>{
      c.fillStyle=fill;c.beginPath();c.arc(64,64,r,0,Math.PI*2);c.fill()
    }
    disc(58,style.frame)
    disc(53,'#09162e')
    const g=c.createLinearGradient(10,38,116,68)
    style.colors.forEach((v,i)=>g.addColorStop(i/(style.colors.length-1),v.slice(0,7)))
    disc(49,g)
    c.save()
    c.clip()
    c.fillStyle='#061c4e60'
    c.fill(new Path2D('M0 65Q65 110 128 55V128H0Z'))
    c.fillStyle='#e2ffff65'
    c.fill(new Path2D('M0 45Q45 21 128 53V0H0Z'))
    c.fillStyle='#ffffffed'
    c.fill(new Path2D('M26 13H44L65 86L52 76ZM51 10H59L71 55L65 51Z'))
    c.strokeStyle='#e5fffc';c.lineWidth=3
    c.beginPath();c.arc(64,64,46,3.8,5.3);c.stroke()
    c.restore()
  })
  const mat=new T.MeshPhongMaterial({map:color,specular:0x183341,shininess:85})
  mat.name='race-lens'
  const geo=new T.BufferGeometry(),positions=[],uv=[],indices=[]
  const n=mobile?18:32
  const rings=[[0,-.021],[.48,-.020],[.78,-.017],[.9,-.016],[1,-.011],[.94,.008],[.79,.015],[0,.015]]
  for(const [i,[r,y]] of rings.entries())for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n,u=r*Math.cos(a),v=-r*Math.sin(a)
    const tilt=small?0:blade?.006:wing?.008:edge?.003:.004
    const taper=small?0:wing?.37:edge?.16:.25
    const x=(small?.021:blade?.019:.022)*u*(1-taper*v)+tilt*v
    const z=(small?.031:blade?.048:.043)*v
    positions.push(x,y+.008*v*v,z)
    uv.push(.5+.5*v,.5+.5*u)
    if(i){
      const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n
      if(i>1)indices.push(k,l,k+n)
      if(i<rings.length-1)indices.push(k+n,l,l+n)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  return (parent,side,spread)=>{
    const eye=new T.Mesh(geo,mat)
    eye.scale.z=side
    eye.position.set(.004,-.096,side*(spread+.001))
    eye.rotation.x=-side*.43
    parent.add(eye)
  }
}
