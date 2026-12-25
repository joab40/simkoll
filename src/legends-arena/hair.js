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
  const buzz=hair===4,curly=hair===6||hair===2
  strand(14,mobile?36:60,(t,c,s,a)=>{
    const rim=1.62+.53*c+.08*Math.sin(5*a)+.035*Math.cos(8*a)
    const theta=rim*(1-t),r=Math.sin(theta)
    const volume=1+(buzz?.005:curly?.15:.07)*Math.sin(1.7*t)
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
  if(hair===0)bun(.103,.109,0,.065)
  if(hair===9)for(const side of [-1,1])bun(.105,.058,side*.082,.053)
  if(hair===7){
    for(let i=-2;i<=2;i++)lock([.092,.075,0],[.15,.202,i*.036],[-.188,.141+i*.007,i*.012],.032,2+.21*i)
  }
  if(hair===3)for(let i=0;i<6;i++)bun(.028-i*.044,.115,.014*(i%2),.044-i*.004)
  if(curly){
    for(let i=0;i<(hair===6?44:23);i++){
      const a=i*2.4,r=Math.sqrt(i/45)
      const x=.108-.065*r*r+(hair===6?.026:0)
      const y=.129*Math.sin(a)*r,z=.112*Math.cos(a)*r
      lock([x-.03,y,z],[x+.11,y+.065,z-.034],[x-.027,y-.043,z+.025],hair===6?.043:.036,1.95+.42*Math.cos(i),.89)
    }
  }
  if(hair===8){
    for(let i=-3;i<=3;i++)lock([.069,.026*i,0],[.178,.045*i-.027,.013],[.176-.009*i*i,.043*i+.06,-.013],.039,2+.15*i)
  }else if(hair===2){
    // Swept copper waves with a broken, asymmetrical hairline above the brows.
    for(let i=-4;i<=4;i++){
      const z=i*.022,k=Math.abs(i/4)
      const dir=i<0?-1:1
      const lift=.022*Math.sin(i*2.52)
      lock([.094-.04*k,-.045,z*.54],[.175-.093*k+lift,-.164,z*.80],
        [.054-.038*k+lift,-.108+.045*k*k,z+.024*dir],.030,2.38+.23*Math.sin(i),.72)
      lock([.055,-.01,z*.48],[.156-.092*k,.032,z],[.09-.055*k+lift,.078,z+.022*dir],.030,2.2,.72)
    }
    lock([.11,-.06,-.045],[.185,-.15,-.013],[.122,-.081,.061],.038,2.48,.66)
  }else if(!buzz){
    const tied=[0,3,7,9].includes(hair)
    for(let i=-5;i<=5;i++){
      const z=i*.017,k=Math.abs(i/5)
      const sweep=hair===5?.077:curly?.061:tied?-.028:.035
      const fringe=tied?.076:hair===1?.051:hair===5?.048:.038
      const tip=fringe-.051*k*k+.018*Math.sin(i*2.3)
      lock([.1-.05*k,.051,z-sweep],[.183-.061*k,-.121,z+sweep],
        [tip,-.124+.066*k*k,z+sweep*.48],.026+.008*Math.cos(i),2.34+.31*Math.sin(i),.79)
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
