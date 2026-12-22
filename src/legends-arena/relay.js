import { lengthsFor } from '../../shared/legends-km-engine.js'

// Start lists contain no race times. Only present complete, visible teams.
export function startingTeams(entries,event,pool,people){
  const strokes=lengthsFor(event,pool)
  return entries.filter(row=>!row.dns&&event.teams[row.id].ids.every(id=>people.has(id))).map(row=>{
    const {name,color,crest,ids}=event.teams[row.id]
    const legs=ids.map((id,i)=>{
      const {model,nickname,build,growth}=people.get(id)
      return {model,name:nickname,build,growth,strokes:[strokes[i*event.distance/pool]]}
    })
    return {name,color,crest,lane:row.lane,legs}
  }).sort((a,b)=>a.lane-b.lane)
}

// Both the official results and the replay controls use integer hundredths.
// A team's first reaction is a start. Only reactions 2–4 are takeovers,
// and they are already included in the outgoing swimmers' splits.
export function relayAnalysis(team){
  const changes=team.legs.slice(1).map((outgoing,i)=>{
    const touch=Math.round(outgoing.start*100)
    const delay=team.reactions[i+1]
    return {incoming:team.legs[i],outgoing,touch,delay,release:touch+delay}
  })
  const times=changes.map(c=>c.delay)
  return {changes,total:times.reduce((a,b)=>a+b,0),spread:Math.max(...times)-Math.min(...times)}
}

// The wall is the shared origin of two replays, even when the teams
// reached it many seconds apart. No alteration of either race clock.
export const clipStart=-185
export const clipEnd=145
export function clipFrame(change,offset){
  const phase=offset<0?'In mot väggen':offset===0?'Hand i väggen':
    offset<change.delay?'På pallen':offset===change.delay?'Fötterna lämnar pallen':
    offset<change.delay+88?'Dyk':'Under vatten'
  return {stamp:change.touch+offset,phase}
}
export function clipPosition(start,elapsedMs,speed,pauseAtWall){
  const end=pauseAtWall&&start<0?0:clipEnd
  const position=Math.min(end,start+Math.round(elapsedMs*speed/10))
  return {position,paused:position===end}
}
export const seconds=n=>(n/100).toFixed(2).replace('.',',')+' s'

export function exchangeQuestion(change){
  const stroke=change.incoming.strokes[0]
  if(stroke==='backstroke')return 'Vad har nästa simmare hunnit göra på pallen när handen når väggen?'
  if(stroke==='breaststroke')return 'Titta på sista brösttaget och sedan på fötterna på pallen. Hur hänger rörelserna ihop?'
  if(stroke==='butterfly')return 'Var är nästa simmares armar när båda händerna når väggen?'
  return 'Följ det sista armtaget in mot väggen. När börjar nästa simmare svinga armarna?'
}
