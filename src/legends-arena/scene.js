import { athleteDetail } from './detail.js'
import * as T from 'three'
import { ramp,mix,cameraSwimmer,exchangeAt,legAt,laneTime } from './race.js'
import { makeAthlete } from './athlete.js'
import { blockContacts,skeleton } from './skeleton.js'
import { buildHall } from './hall.js'
import { spray,waterPass } from './water.js'
import { arenaResolution,mobileArena } from './quality.js'

// TV follows the field at the start, then a close-up and the fastest
// finish. A manual lane camera stays on that swimmer through every turn.
function direct(cam,poses,t,mode,race){
  const {swimmers,pool,lanes,back}=race
  const focus=typeof mode==='number'
  const following=cameraSwimmer(race,mode,t)
  const exchange=exchangeAt(following,t)
  const main=swimmers.indexOf(following)
  const m=poses[main].m
  const xs=poses.map(p=>p.m.x)
  const low=Math.min(...xs),high=Math.max(...xs)
  const middle=(swimmers[0].z+swimmers.at(-1).z)/2
  const across=Math.abs(swimmers[0].z-swimmers.at(-1).z)
  const mobile=Math.max(1,1.72/cam.aspect)
  const {dir,x,z}=m
  const starting=m.blockStart||m.backStart
  const followStart=starting&&(focus||swimmers.length===1)
  const side=z>lanes*1.25-3.85?-1:1
  const target=new T.Vector3()
  let tags=false
  function frame(fov,px,py,pz,tx,ty,tz,zoom=Math.min(1.48,Math.pow(mobile,.78))){
    cam.fov=fov*zoom
    cam.position.set(px,py,pz)
    target.set(tx,ty,tz)
  }
  function field(){
    const mid=(low+high)*.5
    // See all lanes including gaps. Frame long races from the side
    // when the field stretches out along the length of the pool.
    const long=high-low+4
    const width=across+2.9
    if(long>width*1.25){
      const height=Math.max(width*1.32,long*.72/cam.aspect,6)
      frame(54,mid,height,middle+3,mid,0,middle)
    }else{
      // Allow for swimmers standing above the surface at the edge of a
      // landscape screen. Ease back down as the field dives into the pool.
      const clearance=back?0:2.35*(1-ramp(t,-1.7,1.65))
      const height=Math.max(5.8,long*1.12,width*1.04/cam.aspect+clearance)
      frame(54,mid+height*.31,height,middle,mid,0,middle)
    }
    tags=true
  }
  if(race.practiceCamera){
    race.practiceCamera(cam,m,target,mode)
  }else if(race.chase&&mode==='tv'&&t<1.46){
    // Both lanes stay visible through the flight, including a late tap.
    const aim=(low+high)*.5
    const gap=high-low
    const height=back?.43:1.13
    frame(30+gap*2,aim+3.1,back?6.54:7.15,middle+4.25,aim,height,middle-.16,
      Math.max(1,Math.min(1.48,1.42/cam.aspect)))
  }else if(race.chase&&mode==='tv'){
    const mid=(low+high)*.5
    const span=high-low
    if(t<3.6&&span<4){
      frame(48,mid+1.55,-.84,middle+5.25+span,mid,-.60,middle,
        Math.min(1.48,Math.max(1,1.56/cam.aspect)))
    }else{
      // Pull back along the length of the pool as the record pulls away.
      const zoom=Math.max(1,(span+3.9)/(5.25*cam.aspect))
      frame(43,mid+1.9,5.25*zoom,middle+4.9*zoom,mid,0,middle,1)
    }
  }else if(race.clip?.kind==='turn'&&mode==='tv'){
    // Both lanes in the frame, looking diagonally towards the same wall.
    // Track the push-off from the pool side so the lens never crosses it.
    const far=race.clip.index%2===1,sign=far?-1:1
    const wall=far?pool:0
    const aim=Math.max(1.05,Math.abs((low+high)*.5-wall))
    const distance=swimmers.length===1?2.45:4.15
    const pull=1-ramp(t-race.clip.at,.15,1.9)
    frame(49,wall+sign*(aim+distance*(.22+.56*pull)),-.84,middle+distance,
      wall+sign*aim,-.37,middle,Math.min(1.48,Math.max(1,1.64/cam.aspect)))
  }else if(race.review&&exchange){
    // Isolate the same wall in both panes. Keep the dive moving screen
    // right even on the opposite end of the pool or the outer lanes.
    const sign=exchange.fromFar?-1:1
    const wall=exchange.fromFar?pool:0
    const dt=t-exchange.start
    const flight=dt-exchange.reaction
    if(flight<.88){
      const inwards=1-ramp(dt,-1.92,-.27)
      const dive=ramp(flight,.02,1.05)
      const aim=.5+inwards*1.12+dive*2.85
      frame(42+inwards*13+dive*5,wall+sign*(aim+1.85+1.45*inwards),
        1.77+inwards*.7,z+sign*(2.99+inwards*.64),wall+sign*aim,.71+inwards*.49-dive*.38,z,
        Math.min(1.47,Math.max(1,1.26/cam.aspect)))
    }else{
      // The underwater lens must remain inside the tiled side walls.
      const outward=sign*z>lanes*1.25-2.7
      frame(outward?94:51,x+sign*.22,-.65,z+sign*(outward?1.19:2.52),x,Math.min(-.26,m.y+.07),z,
        Math.min(1.24,Math.max(1,1.08/cam.aspect)))
    }
  }else if(mode==='wide'){
    field()
  }else if(exchange&&t<exchange.start+1.15&&mode!=='under'){
    // Keep both swimmers in the shot across the touch. Do not pan with
    // the active body here: the hip jumps from the water to the block.
    const dt=t-exchange.start
    const from=exchange.fromFar?pool:0
    const sign=exchange.fromFar?-1:1
    // Leave room for the athlete standing upright and the final strokes,
    // then ease into a closer angle as the arms swing back.
    const approach=1-ramp(dt,-2.55,-.29)
    const offset=approach*1.67+ramp(dt,.3,1.34)*2.65
    if(focus||swimmers.length===1){
      frame(44+approach*3,from+sign*(3.47+offset),1.86+approach*.8,z+side*(3.54+approach*2.35),
        from+sign*(.72+offset),.85+approach*.38,z)
    }else{
      const center=across<=2.5?middle:z+side*1.25
      frame(39+approach*6,from+sign*(5.8+.78*offset),3.54-.68*approach,center+side*(3.74+3*approach),
        from+sign*(.81+offset),.78+approach*.47,center+side*.08)
    }
  }else if(race.relay&&mode==='tv'&&t>=race.winner.finish+1.15&&swimmers.length>1){
    field()
  }else if(mode!=='under'&&(followStart?m.since<.16:t<.78)){
    const pull=ramp(t,-1.7,-.12)
    const zoom=focus||swimmers.length===1?3.12:Math.max(4.65,(across+2.35)/(.635*cam.aspect))
    const y=back?.05+.3*ramp(m.since,-.16,.16):1.55-.32*pull
    const center=focus?z:middle
    const tilt=focus||swimmers.length===1?.59:Math.min(.42,1.05/zoom)
    // Keep the release and the arm swing in the same shot, even
    // for a swimmer with a slower reaction to the starting signal.
    if(followStart&&!back){
      // Move to the side as the swimmer takes the mark so the rear
      // foot, both straight arms and the front edge remain visible.
      const drive=ramp(m.since,-.22,.19)
      frame(36,mix(zoom,1.12+1.36*drive,pull),2.06-.4*pull,
        z+side*mix(zoom*tilt,2.5+1.24*drive,pull),-.3+.12*pull+1.41*drive,y+.245*drive,z)
    }else{
      frame(focus?36:39,zoom+pull*.5,back?.82:2.06-pull*.38+Math.max(0,zoom-5)*.24,
        center+side*zoom*tilt,back?.42:-.3,y,center)
    }
    tags=!focus&&swimmers.length>1
  }else if(mode==='under'&&m.launch<.8&&!m.backStart){
    const pad=dir>0?0:pool
    frame(43,pad+dir*2.51,-.66,z+side*1.89,pad+dir*1.66,-.02,z)
  }else if(starting&&mode!=='under'&&m.since<(back?.72:.98)){
    // Keep the arc and the hands entering in view before diving underwater.
    if(focus||across<=3){
      // Stay at hip height through the rear leg sweep, then follow
      // the hands down. The tallest swimmers otherwise leave the frame.
      const lift=m.blockStart?1-ramp(m.since,.34,.82):0
      frame(38,x+.8,back?1.06:1.25+.41*lift,z+side*4.2,x+.07,back?.45:.72+.71*lift,z)
    }else field()
  }else if(m.done>-.94&&mode!=='under'){
    const rise=ramp(m.done,0,1.17)
    const pad=x+dir*m.gap
    frame(37,pad-dir*(2.46+rise*.55),2.89-rise*1.98,z+side*2.74,pad-dir*mix(m.gap,.31,rise),rise*.1,z)
  }else if(Math.abs(m.wall)<1.17){
    const toward=m.wall<0?dir:-dir
    const pad=toward>0?pool:0
    const offset=Math.min(0,Math.abs(x-(pool-pad))-(pool-1.2))
    frame(54,pad-toward*(2.14-offset),-.59,z+side*1.89,pad-toward*(1.17-offset),-.37,z)
  }else if(mode==='under'||m.since<m.origin+.24){
    frame(47,x+dir*Math.min(.59,m.gap-.2),-.66,z+side*1.93,x+dir*.03,Math.min(-.26,m.y+.07),z)
  }else if(mode==='tv'&&(m.until<3.68||m.done> -4.48||m.index>0&&m.since<5.4)){
    field()
  }else{
    const pull=mode==='tv'?1-ramp(m.since,m.origin+.24,m.origin+2.35):0
    const fov=m.stroke==='freestyle'?34:41
    const breast=m.stroke==='breaststroke'
    const fly=m.stroke==='butterfly'
    const ahead=fly?2.34:breast?2.23:1.37
    const offset=fly?.78:breast?.94:1.67
    frame(fov,x+dir*(ahead+.34*pull),(breast||fly?.29:.56)+.55*pull,
      z+side*Math.min(2.04,offset+.34*pull+.32*(mobile-1)),x+dir*.344,breast?.16:fly?.068:.108,z-side*.15)
  }
  cam.lookAt(target)
  cam.updateProjectionMatrix()
  return tags
}

// Give the record a distinct cyan silhouette, including textured suits and
// skin. A regular PB still uses the swimmer's own kit and translucent tint.
function recordTint(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float rim = dot(normalize(vViewPosition),normal);
    float shine = dot(normal,normalize(vec3(-.25,.84,.48)));
    vec3 cyan = mix(vec3(.015,.23,.47),vec3(.11,.87,.94),smoothstep(-.85,.88,shine));
    outgoingLight = mix(cyan,vec3(.85,1.,1.),1.-smoothstep(.0,.45,rim));
    #include <opaque_fragment>`)
}

// Only animate the swimmers visible around the wall. A lane shares its
// particle buffer and wake across all four legs. Derive visibility from
// the clock on every seek (including backwards and skipping whole legs).
function laneActor(scene,p,pool,mobile){
  const drops=p.ghost?null:spray(scene,p.lane,pool,mobile,p.drill?.contacts??blockContacts(p.legs?.[0]??p))
  const actors=(p.legs??[p]).map(leg=>({leg}))
  const bounds=new T.Sphere()
  return (time,height,active,frustum,camera)=>{
    const current=legAt(p,time)
    drops?.(active,time-current.start,height)
    for(const actor of actors){
      const {leg}=actor
      const local=time-leg.start
      const visible=!leg.hidden&&(leg===current||(local<0&&local>=-6)||(local>=leg.finish&&local<leg.finish+4))
      if(!visible){
        if(actor.group)actor.group.visible=false
        continue
      }
      if(!actor.group){
        actor.group=new T.Group()
        scene.add(actor.group)
        actor.move=makeAthlete(actor.group,leg,mobile)
        if(leg.ghost){
          const seen=new Set()
          actor.group.traverse(({material})=>{
            if(!material||seen.has(material))return
            seen.add(material)
            material.transparent=true
            material.opacity=leg.rematch?.89:leg.chase?.78:.56
            material.color?.lerp(new T.Color(0x43ecff),leg.chase?.91:.68)
            material.emissive?.set(0x086584)
            if((leg.chase||leg.rematch)&&material.isMeshPhongMaterial)material.onBeforeCompile=recordTint
          })
        }
      }
      const pose=leg===current?active:skeleton(leg,local)
      // Include the full reach of the arms. The clock, water and markers
      // still use the current pose when the mesh is outside the camera.
      actor.group.visible=!frustum||frustum.intersectsSphere(bounds.set(pose.center,1.7*pose.scale))
      if(actor.group.visible)actor.move(local,pose,{detail:athleteDetail(camera,pose)})
    }
  }
}

export function buildScene(canvas,onChange,race,markers,guides){
  const {swimmers}=race
  const mobile=mobileArena()
  const resolution=arenaResolution(mobile,race.review)
  const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'})
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(38,1,.045,100)
  const frustum=mobile?new T.Frustum():null
  const projection=new T.Matrix4()
  let water,rigging,actors
  function dispose(){
    try{
      water?.dispose()
      const resources=new Set()
      scene.traverse(obj=>{
        if(obj.isInstancedMesh)resources.add(obj)
        if(obj.geometry)resources.add(obj.geometry)
        if(obj.material)resources.add(obj.material)
        if(obj.material?.map)resources.add(obj.material.map)
      })
      resources.forEach(r=>r.dispose())
    }finally{
      // React may reuse this canvas for the next heat. Clear texture upload
      // flags before Three initialises the next renderer on the same context.
      if(!renderer.getContext().isContextLost())renderer.resetState()
      renderer.dispose()
    }
  }
  try{
    water=waterPass(race,mobile)
    rigging=buildHall(scene,onChange,race,mobile)
    actors=swimmers.map(p=>laneActor(scene,p,race.pool,mobile))
  }catch(error){
    dispose()
    throw error
  }
  return {
    render(time,view,elapsed){
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const {width,height}=resolution(w,h,window.devicePixelRatio,elapsed)
      if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
      camera.aspect=w/h
      const times=swimmers.map(p=>laneTime(race,p,time))
      const poses=swimmers.map((p,i)=>{
        const leg=legAt(p,times[i])
        return skeleton(leg,times[i]-leg.start)
      })
      const show=direct(camera,poses,time,view,race)
      if(frustum){
        camera.updateMatrixWorld()
        frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      }
      actors.forEach((draw,i)=>draw(times[i],height,poses[i],frustum,camera))
      rigging(camera)
      water.render(renderer,scene,camera,time,poses)
      guides?.current?.(camera,time,view,poses)
      markers.forEach((el,i)=>{
        if(!el)return
        el.hidden=!show
        if(!show)return
        const {m,center}=poses[i]
        const pos=center.clone()
        if(time<.78&&view!=='wide')pos.y+=race.back?1.18:1.29
        else pos.x+=m.dir*1.6
        pos.project(camera)
        el.style.left=50*(1+pos.x)+'%'
        el.style.top=50*(1-pos.y)+'%'
      })
    },
    dispose,
  }
}
