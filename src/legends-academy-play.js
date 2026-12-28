import { academyResult, airMs, clamp, diveMs, landingMs, releaseMs, entryAngle, glideMeters, glidePlan, maxHold, maxReaction,
  aimMs, entryMs, startSkills, takeoff, waitMs } from '../shared/legends-academy.js'
import { degrees } from '../shared/legends-entry.js'

// One clock for drawing and input. Only the player's timings are sent on finish.
export function runDrill({mode,id,gainz,entry,ghost,draw,gauge,readout,change,finish,reduced}){
  const skills=startSkills(gainz,entry), push=mode==='glide', combined=mode==='fifteen'
  const angleBar=ms=>bar(ms/airMs,aimMs/airMs,skills.angleWindow/(entryAngle(airMs)-entryAngle(0)))
  let stage,entered,signal,launch,plan,air,angle,run,moves,frameId,painted,driveMs
  const finishMs=()=>combined?run.replay.swim*530:releaseMs
  const enter=(name,now)=>{
    stage=name;entered=now;change(name)
  }
  function ready(now){
    moves=[];launch=null;air=0;angle=skills.target
    plan=glidePlan(mode,skills,null)
    signal=now+waitMs(id)+Math.random()*450
    enter(push?'ready':'wait',now)
  }
  const airProgress=ms=>.48*clamp(ms/480)+.48*ms/airMs
  function down(now){
    if(['false','miss','early','pause'].includes(stage)){ready(now);return}
    if(stage==='wait'){enter('false',now);return}
    const elapsed=Math.round(now-entered)
    if(stage==='signal' && elapsed<=maxReaction){
      moves=[elapsed]
      // The reaction clock stops at takeoff. The slow-motion angle
      // challenge starts afterwards, with the full aiming window.
      launch=takeoff(skills,elapsed,aimMs)
      driveMs=launch.block*10-elapsed
      enter('drive',now)
    }else if(stage==='aim' && elapsed<=airMs){
      moves.push(elapsed)
      launch=takeoff(skills,moves[0],elapsed)
      angle=launch.angle
      air=airProgress(elapsed)
      plan=glidePlan(mode,skills,launch)
      enter('dive',now)
    }else if(stage==='ready')enter('hold',now)
  }
  function up(now){
    if(stage==='dive'&&combined){enter('early',now);return}
    if(stage!=='hold')return
    const elapsed=Math.round(now-entered)
    if(elapsed<100){enter('early',now);return}
    moves.push(Math.min(elapsed,maxHold))
    run=academyResult(mode,gainz,moves,entry)
    enter('swim',now)
  }
  function bar(f,mid,half){
    gauge.style.setProperty('--pos',clamp(f)*100+'%')
    gauge.style.setProperty('--target',mid*100+'%')
    gauge.style.setProperty('--zone',half*100+'%')
  }
  function frame(now){
    if(document.hidden)return
    const t=Math.max(0,now-entered)
    if(stage==='wait'&&now>=signal)enter('signal',now)
    else if(stage==='drive'&&t>=driveMs)enter('aim',now)
    else if((stage==='signal'&&t>=maxReaction) || (stage==='aim'&&t>=airMs))enter('miss',now)
    else if(stage==='dive'&&t>=diveMs)enter(combined?'hold':'land',now)
    else if(stage==='hold'&&t>=maxHold)up(entered+maxHold)
    else if((stage==='land'&&t>landingMs) || (stage==='swim'&&t>finishMs())){
      stage='done';finish(moves);return
    }
    if(stage===painted&&!['drive','aim','dive','hold','land','swim'].includes(stage)){
      frameId=requestAnimationFrame(frame)
      return
    }
    painted=stage
    const age=Math.max(0,now-entered)
    const scene={push,flight:push?0:launch?.flight||takeoff(skills,moves[0]||0,aimMs).flight,
      angle:push?0:angle,air:push?1:0,finish:combined,reduced}
    let label=''
    if(stage==='drive'){
      const progress=clamp(age/driveMs)
      if(!reduced)scene.drive=Math.sin(progress*Math.PI)**2
      label=((moves[0]+age)/1000).toFixed(2).replace('.',',')+' s'
    }else if(stage==='aim'){
      scene.air=airProgress(age)
      scene.angle=entryAngle(age,skills.target)
      label=degrees(Math.round(scene.angle*10)/10)
      angleBar(age)
    }else if(stage==='dive'){
      scene.air=mixAir(air,age)
      label=degrees(Math.round(angle*10)/10)
      angleBar(moves[1])
    }else if(['ready','hold','swim','land'].includes(stage)){
      const hold=stage==='ready'?0:stage==='swim'?run.replay.hold:age
      const swim=stage==='swim'&&combined?clamp(age/finishMs()):0
      const glide=glideMeters(plan,hold)
      scene.air=1
      scene.distance=glide+swim*(15-scene.flight-glide)
      scene.stroke=clamp(swim*6)
      scene.beat=swim*Math.PI*7
      scene.time=(launch?entryMs(launch):0)+hold+(swim?swim*run.replay.swim*1000:0)
      if(stage!=='ready')scene.ghost=ghost
      label=(scene.flight+scene.distance).toFixed(2).replace('.',',')+' m'
      const span=plan.ideal+800
      bar(hold/span,plan.ideal/span,plan.window/span)
    }else bar(stage==='signal'?1:0,.5,0)
    if(readout.textContent!==label)readout.textContent=label
    if(reduced){
      scene.air=scene.air<1?0:1;scene.distance=Math.floor((scene.distance||0)/2)*2
      scene.beat=0
    }
    draw(scene)
    frameId=requestAnimationFrame(frame)
  }
  function mixAir(start,t){return start+(1-start)*clamp(t/diveMs)}
  function visibility(){
    cancelAnimationFrame(frameId)
    if(stage==='done')return
    if(document.hidden && !['land','swim'].includes(stage))enter('pause',performance.now())
    if(!document.hidden)frameId=requestAnimationFrame(frame)
  }
  ready(performance.now())
  frameId=requestAnimationFrame(frame)
  document.addEventListener('visibilitychange',visibility)
  return {
    down:()=>down(performance.now()),up:()=>up(performance.now()),
    cancel:()=>{if(stage==='hold'||(stage==='dive'&&combined))enter('pause',performance.now())},
    stop:()=>{cancelAnimationFrame(frameId);document.removeEventListener('visibilitychange',visibility)},
  }
}
