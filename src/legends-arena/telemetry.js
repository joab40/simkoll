import { laneTime, legAt, loadAt, sectionPlan } from './race.js'
import { raceGain } from './underwater.js'

// Use the same free-swimming track as the animation. At a wall we measure
// the touch, not the pelvis (which turns before ever reaching the wall).
export function laneTrack(p){
  const points=[{t:0,d:0}],splits=[]
  let distance=0
  for(const leg of p.legs||[p]){
    leg.marks.forEach((mark,i)=>{
      const plan=sectionPlan(leg,i)
      const end=leg.start+mark
      const push=leg.start+(i?plan.start+(plan.turn?.release??.36):leg.reaction)
      const into=end-plan.out
      const glide=leg.start+plan.start+2.8
      if(push>points.at(-1).t&&push<glide&&glide<into){
        points.push({t:push,d:distance})
        if(plan.flow){
          const zero=leg.start+plan.start
          const samples=[{t:leg.start+plan.outTen,d:distance+10},{t:leg.start+plan.outFifteen,d:distance+15}]
          // Sample the continuous track for the speed display. Keep exact
          // crossings for the two race analysis splits and the five-metre flags.
          const sample=dt=>{
            const d=plan.from+(dt-2.8)/plan.secondsPerMeter+raceGain(plan.flow,dt)
            samples.push({t:zero+dt,d:distance+d})
          }
          const {settle,returnAt}=plan.flow
          for(let dt=2.8;dt<settle;dt+=.12)sample(dt)
          // The remaining surface stretch is a single smooth curve,
          // even in a 50 m pool. No need to sample it at kick frequency.
          for(let j=0;j<20;j++)sample(settle+(returnAt-settle)*j/20)
          samples.push({t:leg.start+plan.inFive,d:distance+leg.pool-5})
          points.push(...samples.sort((a,b)=>a.t-b.t))
        }else points.push({t:glide,d:distance+plan.from})
        points.push({t:into,d:distance+plan.into})
      }
      distance+=p.pool
      points.push({t:Math.round(end*100)/100,d:distance})
    })
  }
  const track={p,points,distance,splits}
  for(let base=0;base<distance;base+=p.pool){
    for(const n of p.pool===50?[15,25,50]:[15,25]){
      const d=n+base
      splits.push({d,t:timeAt(track,d),wall:n===p.pool})
    }
  }
  return track
}

function interpolate(points,from,to,value){
  if(value<=0)return 0
  if(value>=points.at(-1)[from])return points.at(-1)[to]
  let lo=0,hi=points.length-1
  while(hi>lo+1){
    const mid=(hi+lo)>>1
    if(points[mid][from]<value)lo=mid
    else hi=mid
  }
  const a=points[lo],b=points[hi]
  return a[to]+(b[to]-a[to])*(value-a[from])/(b[from]-a[from])
}
export const metersAt=(track,t)=>interpolate(track.points,'t','d',t)
export const timeAt=(track,d)=>interpolate(track.points,'d','t',d)
export const poolX=(d,pool)=>pool-Math.abs(pool-d%(pool*2))

// Avoid projecting a swimmer's final margin while the field is still racing.
// Compare both clocks at the distance reached by the trailing swimmer.
export function margin(a,b){
  const d=Math.min(a.d,b.d)
  if(d===0&&a.d===b.d)return 0
  if(d===0)return a.d===0?a.t-b.p.reaction:a.p.reaction-b.t
  return timeAt(a.track,d)-timeAt(b.track,d)
}

export function telemetry(race,tracks,time){
  const rows=tracks.map(track=>{
    const {p}=track,t=laneTime(race,p,time),leg=legAt(p,t)
    const d=metersAt(track,t),done=t>=p.finish
    const elapsed=Math.max(0,t-leg.start-leg.reaction)
    const speed=done||!elapsed?0:(d-metersAt(track,t-.8))/Math.min(elapsed,.8)
    // An illustrative game value only. No health data or player attributes.
    const pulse=elapsed&&!done?Math.round(108+74*(1-Math.exp(-elapsed/19))+Math.min(7,speed*2)):null
    const fatigue=leg.effort?Math.round(100*loadAt(leg,t-leg.start)):null
    return {track,p,leg,d,t,done,speed,pulse,fatigue}
  })
  // Two swimmers can share a wall position during the turn. Keep the
  // earlier touch ahead until one moves, using lane number only for ties.
  const field=rows.filter(r=>!r.p.ghost).sort((a,b)=>b.d-a.d||margin(a,b)||a.p.lane-b.p.lane)
  field.forEach((row,i)=>{
    const prev=field[i-1]
    row.rank=prev&&prev.d===row.d&&margin(row,prev)===0?prev.rank:i+1
    row.gap=margin(row,field[0])
    row.meters=field[0].d-row.d
  })
  return {rows,field}
}

// Places won from touch to release. Only count a takeover once the outgoing
// swimmer has left the block. The other lanes need not have touched yet.
export function exchanges(field,row){
  return row.p.legs.slice(1).map((leg,i)=>{
    const others=field.map(r=>r.p.legs[i+1])
    const release=leg.start+leg.reaction
    if(row.t+1e-8<release)return null
    const gained=others.filter(o=>o.start<leg.start).length-
      others.filter(o=>o.start+o.reaction<release-1e-8).length
    return {leg,release,gained}
  })
}

export function referenceDistance(line,t,distance){
  if(line.track)return metersAt(line.track,t+(line.offset||0))
  return Math.min(1,Math.max(0,t*100/line.total))*distance
}

export function referenceTime(line,d,distance){
  return line.track?timeAt(line.track,d)-(line.offset||0):line.total*d/(100*distance)
}
