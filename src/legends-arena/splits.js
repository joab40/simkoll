import { raceFromHeat } from './race.js'
import { laneTrack } from './telemetry.js'

// Reuse the replay path even for the non-wall marker in a 50 m pool.
// All deltas are differences of rounded clock readings, in hundredths.
export function resultTrack(event,pool,row,swimmers,techniques){
  const lanes=[{...row,lane:row.lane||4,swimmers}]
  return laneTrack(raceFromHeat({event,pool,lanes,laneCount:8,techniques}).swimmers[0])
}

// Training heats in the club room only have a 25 m clock and no reaction data.
export function trainingTrack(row,lane){
  let total=0
  const splits=row.times.map((n,i)=>({d:(i+1)*25,t:(total+=n)/100,wall:true}))
  return {p:{pool:25,lane},distance:25*splits.length,splits}
}

export function splitRows({p,splits,distance}){
  const legMeters=p.legs?distance/p.legs.length:distance
  const rows=[]
  let last25=0,last50=0
  for(const {d,t,wall} of splits){
    if(d%25)continue
    const total=Math.round(t*100)
    const index=Math.ceil(d/legMeters)-1
    const leg=p.legs?.[index]
    const meters=d-index*legMeters
    const lap25=total-last25
    const lap50=meters%50?null:total-last50
    last25=total
    if(meters%50===0||meters===legMeters)last50=total
    if(legMeters>200&&meters%50)continue
    rows.push({d,t,total,wall,lap25:legMeters<=200?lap25:null,lap50,leg,
      legTime:total-Math.round((leg?.start||0)*100),meters,end:meters===legMeters})
  }
  return rows
}

export function lastSplit(rows,time){
  return rows.findLast(row=>row.t<=time+1e-8)
}
