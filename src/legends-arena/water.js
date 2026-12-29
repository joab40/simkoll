import * as T from 'three'
import { randomSequence, rippleMap } from './procedural.js'

const vertexShader=`
varying vec2 coord;
void main(){
  coord=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`

// The opaque pass supplies both sides of the waterline. Intersect the eye
// ray with the surface in world coordinates, so a diving hand or an airborne
// swimmer masks the refraction, even as the TV camera crosses the surface.
const fragmentShader=`
varying vec2 coord;
uniform sampler2D frame,depth,ripples;
uniform mat4 invViewProj;
uniform vec3 eye;
uniform float time;
uniform vec4 lanes[8];
uniform float pool,edge;
#ifdef REMATCH
uniform bool comparison;
#endif
vec3 world(vec2 uv) {
  vec4 p=invViewProj*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
  return p.xyz/p.w;
}
vec3 wake(vec2 q,vec4 lane){
  vec2 rel=vec2((q.x-lane.x)*lane.y,q.y-lane.z);
  float mask=smoothstep(-3.,-.6,rel.x)*(1.-smoothstep(.38,1.1,rel.x));
  float wave=abs(rel.y)+rel.x*.29-.32;
  float foam=exp(-19.*wave*wave)+exp(-8.*dot(rel+vec2(.83,0),rel+vec2(.83,0)));
  return vec3(sin(wave*22.-time*6.)*vec2(.65,sign(rel.y)),foam)*lane.w*mask*exp(-wave*wave*3.);
}
vec3 shimmer(vec2 q){
  vec2 scroll=time*vec2(.11,-.079);
  vec3 a=texture2D(ripples,(q+scroll)*.385).rgb-.5;
  vec3 b=texture2D(ripples,(q.yx-scroll)*.72+a.rg*.079).rgb-.5;
  return a+b*.59;
}
float caustics(vec2 q){
  vec2 v=shimmer(q*.72).xy;
  float line=abs(v.x*v.y);
  return .72*exp(-line*220.)+.35*exp(-line*39.);
}
void main(){
  vec3 p=world(coord);
  vec3 ray=normalize(p-eye);
  float dy=abs(ray.y)<.0001?.0001:ray.y;
  vec2 q=eye.xz-ray.xz*(eye.y/dy);
  int lane=int(clamp(floor((edge-q.y)/2.5),0.,7.));
  vec3 w=wake(q,lanes[lane]);
  vec3 n=shimmer(q);
  float level=(n.x*.046+w.x*.04)*smoothstep(.012,.22,abs(dy));
  vec3 color=texture2D(frame,coord).rgb;
  float d=distance(eye,p);
  if(eye.y>=0. && p.y<level && ray.y<0. && q.x>-.06 && q.x<pool+.06 && abs(q.y)<edge+.08){
    float len=abs(eye.y/dy);
    float path=max(0.,d-len);
    vec3 normal=normalize(vec3(n.x*.25+w.x*.22,1.,n.y*.23+w.y*.2));
    vec3 R=reflect(ray,normal);
    float fresnel=pow(1.-clamp(-dot(ray,normal),0.,1.),3.);
    vec2 shift=normal.xz*.19*min(path,.75)/max(1.,len*.46);
    #ifdef REMATCH
      // In the overhead drill, clear the view down to both swimmers.
      // Preserve absorption at the pool floor and the wave at the surface.
      if(comparison){
        path*=mix(.12,1.,smoothstep(1.7,2.25,-p.y));
        shift*=.18;
      }
    #endif
    vec2 uv=clamp(coord+shift,.001,.999);
    vec3 hit=world(uv);
    if(hit.y>.012){uv=coord;hit=p;}
    vec3 wet=texture2D(frame,uv).rgb;
    float c=caustics(q*.54+hit.xz*.19+hit.y*.24);
    wet*=vec3(.69,.94,1.)*(.6+c*.96);
    vec3 sea=mix(vec3(.001,.115,.294),vec3(.001,.35,.47),smoothstep(.06,.68,-ray.y));
    float strands=exp(-19.*abs(n.y+.18*n.z));
    sea*=.48+.85*c;
    sea+=vec3(.01,.18,.19)*strands;
    #ifdef REMATCH
      if(comparison)sea=mix(sea,vec3(.005,.135,.34),.75);
    #endif
    wet=mix(wet,sea,1.-exp(-path*1.1));
    wet.r*=exp(-path*.86);
    wet.gb*=vec2(1.,1.04);
    vec3 sky=mix(vec3(.007,.079,.215),vec3(.09,.48,.73),smoothstep(-.04,.34,R.y));
    vec2 window=R.xy/(.12+abs(R.z));
    float bars=step(.16,fract(window.x*9.))*step(.09,fract(window.y*7.));
    sky+=vec3(.24,.31,.39)*bars*smoothstep(.04,.31,R.y)*smoothstep(.27,.75,abs(R.z));
    color=mix(wet,sky,.03+.36*fresnel);
    float flash=pow(max(0.,dot(R,normalize(vec3(-.26,.42,-.9)))),145.);
    float glitter=smoothstep(.24,.56,n.x+n.z*.37+w.x*.3);
    color+=vec3(1.,.94,.7)*flash*.32+glitter*vec3(.36,.64,.76)*(.21+fresnel);
    float foam=smoothstep(.6,1.52,w.z*(.49+n.z+n.x+.87*texture2D(ripples,q*.75).a));
    float sprayDetail=texture2D(ripples,q*.32).a;
    foam=max(foam,w.z*smoothstep(.64,.97,sprayDetail)*.61);
    color=mix(color,vec3(.83,.98,1.),min(1.,foam*.91));
    color+=vec3(.055,.105,.126)*exp(-path*49.);
  }else if(eye.y<0.){
    float above=step(0.,p.y);
    #ifdef TURN_LANE
      // In the turn drill, let the head and trailing feet cross the
      // waterline in profile. Keep the opaque surface behind the swimmer.
      vec4 swimmer=lanes[TURN_LANE];
      if(abs(p.z-swimmer.z)<.97 && abs(p.x-swimmer.x)<1.7 && p.x<pool-.005)above=0.;
    #endif
    float dist=mix(d,abs(eye.y/dy),above);
    float c=caustics(p.xz+p.y*.41);
    color*=vec3(.66,.93,1.)*(.72+c*.79);
    if(above>.5){
      color=mix(vec3(.006,.21,.45),vec3(.31,.9,1.),.36+n.x*.85+n.y*.55);
      color+=smoothstep(.49,.79,ray.y)*.45;
    }
    color=mix(color,vec3(.002,.25,.49),1.-exp(-.092*dist));
    color+=vec3(.04,.12,.15)*pow(max(0.,.5+.5*sin(ray.x*46.+ray.y*21.+time*.8)),8.)*.47;
  }
  if(eye.y>0. && abs(p.y)<.07 && color.r>color.b*1.1){
    // Broken water edge on shoulders, hands and cap straps.
    vec3 edge=shimmer(p.xz*2.7);
    float line=p.y-edge.r*.084;
    float froth=exp(-abs(line)*82.)*(.46+edge.b+edge.g);
    color=mix(color,vec3(.72,.96,1.),clamp(froth,0.,.87));
  }
  color*=1.067-.36*dot(coord-.5,coord-.5);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`

export function waterPass(race,mobile=false){
  const scene=new T.Scene(),camera=new T.Camera()
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:mobile?0:2})
  const ripples=rippleMap()
  const uniforms={
    frame:{value:target.texture},depth:{value:target.depthTexture},eye:{value:new T.Vector3()},
    invViewProj:{value:new T.Matrix4()},time:{value:0},ripples:{value:ripples},
    lanes:{value:Array.from({length:8},()=>new T.Vector4(0,0,0,0))},
    pool:{value:race.pool},edge:{value:race.lanes*1.25},
  }
  const defines=race.turnCutaway?{TURN_LANE:race.winner.lane-1}:{}
  if(race.rematch){
    defines.REMATCH=1
    uniforms.comparison={value:false}
  }
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,defines,depthTest:false,depthWrite:false})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  scene.add(quad)
  return {
    render(renderer,world,cam,time,poses){
      target.setSize(renderer.domElement.width,renderer.domElement.height)
      renderer.setRenderTarget(target)
      renderer.render(world,cam)
      renderer.setRenderTarget(null)
      uniforms.eye.value.copy(cam.position)
      uniforms.invViewProj.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse)
      uniforms.time.value=time
      if(race.rematch)uniforms.comparison.value=!race.rematch.hidden
      poses.forEach(({m},i)=>{
        const lane=race.swimmers[i]
        uniforms.lanes.value[lane.lane-1].set(m.x,m.dir,m.z,lane.hidden?0:m.swim+.45*m.dolphin)
      })
      renderer.render(scene,camera)
    },
    dispose(){ripples.dispose();target.dispose();material.dispose();quad.geometry.dispose()},
  }
}

// Deterministic ballistic spray and trailing bubbles. No stateful simulation
// to drift when the coach pauses or scrubs back across the wall.
export function spray(scene,lane,pool,mobile=false,entryPath=null){
  const count=mobile?795:1590,positions=new T.BufferAttribute(new Float32Array(count*3),3)
  const handDrops=mobile?96:191,trailStart=mobile?418:836
  const random=randomSequence(53+lane)
  const drops=new Float64Array(count*6)
  for(let i=0;i<drops.length;i++)drops[i]=random()
  positions.setUsage(T.DynamicDrawUsage)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',positions)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:true,uniforms:{scale:{value:1}},
    vertexShader:`
      uniform float scale;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(scale*(.003+.014*fract(float(gl_VertexID)*.7721))/gl_Position.w,1.,12.);
      }`,
    fragmentShader:`
      void main(){
        float r=distance(gl_PointCoord,vec2(.5));
        if(r>.5)discard;
        gl_FragColor=vec4(.83,.99,1.,.95-.64*smoothstep(.09,.5,r));
      }`,
  })
  const cloud=new T.Points(geo,mat)
  cloud.frustumCulled=false
  scene.add(cloud)
  return (pose,t,height)=>{
    const {m,limbs,center,trunk}=pose
    const turn=m.wall>-.65&&m.wall<.22
    const underwater=m.launch>0&&m.y<-.31&&m.done<0&&!turn
    const path=(m.blockStart||m.backStart)&&entryPath
    // A live start tap can change the reaction after the lane was built.
    const elapsed=path?m.since-path.hands.since:m.launch-.685
    const duration=path?path.feet.time-path.hands.time:.364
    const diving=(!m.backStart||!!path)&&elapsed>0&&elapsed<duration+.65
    cloud.visible=diving||turn||underwater||m.swim>=.1
    if(!cloud.visible)return
    const dir=m.returning?-1:1
    const hands=limbs.map(({arm})=>arm.tip.clone().multiplyScalar(pose.scale).applyQuaternion(trunk).add(center))
    mat.uniforms.scale.value=height
    for(let i=0,p=0;i<count;i++,p+=6){
      const offset=drops[p],u=drops[p+1],v=drops[p+2],s=drops[p+3],h=drops[p+4],k=drops[p+5]
      const age=((t+6)*1.72+offset)%1
      const dive=elapsed-offset*duration
      const splash=diving&&dive>0&&dive<.65
      const a=splash?dive:age*.49
      const hand=hands[i%2]
      const entry=i<handDrops&&Math.abs(hand.y)<.105&&m.swim>.1
      const bubble=underwater&&!splash
      let x=m.x-dir*(.76+age*1.13),y=.011,z=m.z+(s-.5)*.37
      let speed=.55+2.03*u*u
      if(splash){
        const entryX=path?path.hands.x+offset*(path.feet.x-path.hands.x)+(u-.5)*.24:3.12+u*.88
        x=dir>0?entryX:pool-entryX
        speed=1.2+v*2.7
      }else if(turn){
        x=(m.wall<0?dir:-dir)>0?pool-.65-.6*u:.65+.6*u;speed=2*v
      }else if(bubble){
        x=m.x-dir*(age*2+.6)
        y=m.y+.32*age
        speed=.25
      }else if(entry){
        x=hand.x-dir*a;z=hand.z
      }else if(i>=trailStart&&m.swim>.18){
        x=m.x+dir*(.78-age*1.02)
        z=m.z+(s>.5?1:-1)*.201
        speed=.26+u*u*1.38
      }else if(m.swim<.1||m.done>0||i<handDrops){
        positions.setXYZ(i,0,-12,0);continue
      }
      x+=(s-.5)*a*1.3
      z+=(h-.5)*(.1+2.06*a)
      y+=bubble?(k-.5)*.38:Math.max(-.1*k,a*(speed-4.9*a))+.024*k
      positions.setXYZ(i,x,y,z)
    }
    positions.needsUpdate=true
  }
}
