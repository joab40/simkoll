// The promenade is a single continuous path, measured in the original
// illustration. A new destination can reverse a walk at its current distance.
export const mapWidth=1672, mapHeight=941
export const places={
  outdoor:{name:'Utegymmet',short:'Utegym',pin:[293,297],color:'#ff9d73',actions:[
    ['Mage · core','center',{venue:'outdoor',mode:'crunch'}],
    ['Handstående','center',{venue:'outdoor',mode:'handstand'}],
    ['Pullups','center',{venue:'outdoor',mode:'pullup'}],
  ]},
  pool:{name:'Utebadet',pin:[653,324],color:'#49ffe2',actions:[
    ['Testlopp · långbana','trial',{pool:50}],['Specialträning','special',{pool:50}],
  ]},
  hall:{name:'Simhallen',pin:[1063,482],color:'#46e9ff',actions:[
    ['Landträning','center',{venue:'deck'}],['Lilla gymmet','center',{venue:'loft'}],
    ['Tävlingar','tour'],['Lagkapp','relay'],['Testlopp · 25 m bassäng','trial',{pool:25}],
  ]},
  club:{name:'Klubbrummet',short:'Klubben',pin:[1321,440],color:'#d3a6ff',actions:[
    ['Mitt lag','club'],['Kompisdueller','trial',{panel:'challenges'}],
  ]},
  gym:{name:'Styrkegymmet',short:'Styrka',pin:[1175,276],color:'#ffc759',actions:[
    ['Styrketräning','center',{gym:true}],['Träningscenter','center'],
  ]},
}

const path=[
  [432,318,'outdoor'],[445,332],[467,365],[488,387],[488,450],[496,470],
  [527,491,'pool'],[548,513],[582,535],[618,540],[639,558],[650,603],
  [664,639],[688,645],[807,640,'quay'],[924,634,'hall'],[997,629],
  [1033,628],[1236,620],[1368,613,'club'],[1398,598],[1418,561],
  [1427,490],[1434,414],[1445,372],[1486,341,'gym'],
]
export const stops={}
let length=0
const route=path.map(([x,y,id],i)=>{
  if(i)length+=Math.hypot(x-path[i-1][0],y-path[i-1][1])
  if(id)stops[id]=length
  return {x,y,d:length}
})

export function pointAt(distance){
  const i=route.findIndex(p=>p.d>=distance)
  if(i<1){
    const {x,y}=i===0?route[0]:route.at(-1)
    return {x,y}
  }
  const a=route[i-1],b=route[i],t=(distance-a.d)/(b.d-a.d)
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
}

export function remainingPath(distance,end){
  const between=route.filter(p=>p.d>Math.min(distance,end)&&p.d<Math.max(distance,end))
  if(end<distance)between.reverse()
  return [pointAt(distance),...between,pointAt(end)].map(p=>p.x+','+p.y).join(' ')
}

export function walkFrame(start,end,elapsed){
  const distance=Math.abs(end-start)
  const duration=Math.min(5800,500+distance*4.8)
  const t=distance?Math.max(0,Math.min(1,elapsed/duration)):1
  // Short acceleration and braking ramps, with constant speed between them.
  const ramp=.12
  const edge=Math.min(t,1-t)
  const u=(edge<ramp?edge*edge/(2*ramp):edge-ramp/2)/(1-ramp)
  const fraction=t===1?1:t>.5?1-u:u
  return {distance:t===1?end:start+(end-start)*fraction,fraction,
    stride:Math.min(1,edge/ramp,distance/65)}
}

const clock=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Stockholm',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
})

export function worldLight(now,mode='auto'){
  const time=clock.format(now)
  const [hours,minutes]=time.split(':').map(Number)
  const hour=hours+minutes/60
  const night=mode==='day'?0:mode==='evening'?1:
    Math.min(1,Math.max(0,(8-hour)/2,(hour-18)/2))
  return {time,night}
}

// Foot positions in the illustration. Leave room at the player's five
// doorways, and keep the first route by the hall for a pending challenger.
const paths=[
  [[1120,627],[1260,617]],[[510,632],[641,640]],
  [[1510,504],[1572,380]],[[296,480],[373,560]],
  [[842,251],[938,269]],[[1430,643],[1442,710]],
]
export const guestLimit=paths.length
export function waveLift(seconds){
  return Math.max(0,Math.min(1,seconds*4,(2.3-seconds)*4))
}
export function guestPose(index,seconds,still=false){
  const [[x,y],[toX,toY]]=paths[index]
  const length=Math.hypot(toX-x,toY-y)
  const walk=length/(49+index*2)
  const leg=walk+3.1
  const time=still?0:(seconds+index*3.39)%(leg*2)
  const reverse=time>=leg
  const t=time%leg
  const progress=still ? .5 : Math.min(1,t/walk)
  const u=reverse?1-progress:progress
  return {x:x+(toX-x)*u,y:y+(toY-y)*u,direction:reverse?-1:1,seconds:still?0:seconds,
    stride:still?0:Math.max(0,Math.min(1,4*t,4*(walk-t))),
    phase:progress*length/80%1,wave:still?0:waveLift(t-walk-.3)}
}

export function mapVisitors(people,items,focus){
  const incoming=new Set(items.filter(i=>i.incoming&&!i.result).map(i=>i.peer))
  const rank=p=>incoming.has(p.id)?2:p.here?1:0
  const ranked=[...people].sort((a,b)=>rank(b)-rank(a))
  const visible=ranked.slice(0,guestLimit)
  // Keep the paths of players already on screen when a wave is sent.
  const waiting=ranked.slice(guestLimit).filter(p=>p.wave||p.id===focus)
  let slot=guestLimit-1
  for(const p of waiting.sort((a,b)=>Number(b.id===focus)-Number(a.id===focus))){
    while(slot>0&&(visible[slot].id===focus||visible[slot].wave&&p.id!==focus))slot--
    if(slot===0)break
    visible[slot--]=p
  }
  return visible
}

// Two session-only practice squads. The player swims the first leg in
// either team. A teammate can occupy just one of the six remaining slots.
export function practiceSquads(squads,people){
  const available=new Map(people.map(p=>[p.id,p]))
  return [0,1].map(i=>(squads?.[i]||[]).flatMap(id=>{
    const person=available.get(id)
    available.delete(id)
    return person?[person]:[]
  }).slice(0,3))
}
export function pickTeammate(teams,index,id){
  const ids=teams.map(team=>team.map(p=>p.id))
  const remove=ids[index].includes(id)
  if(!remove&&ids[index].length===3)return ids
  return ids.map((team,i)=>i===index&&!remove?[...team,id]:team.filter(key=>key!==id))
}
