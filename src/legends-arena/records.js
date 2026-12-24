// Reference snapshots, not a live feed. Each row is keyed by pool and
// eventCode. Times in hundredths, women SR/WR then men SR/WR. A missing
// discipline (e.g. 4x25) must never inherit a different pool or distance.
export const sources={
  SR:'https://en.wikipedia.org/wiki/List_of_Swedish_records_in_swimming',
  VR:'https://en.wikipedia.org/wiki/List_of_world_records_in_swimming',
}
const times={
  '50-50-freestyle': [2361,2319,2145,2088],
  '50-100-freestyle': [5171,5168,4737,4640],
  '50-200-freestyle': [11408,11223,10591,10200],
  '50-400-freestyle': [24604,23418,22468,21996],
  '50-800-freestyle': [51667,48412,46481,45212],
  '50-1500-freestyle': [98599,92048,89859,86679],
  '50-50-backstroke': [2780,2656,2479,2355],
  '50-100-backstroke': [5962,5713,5470,5160],
  '50-200-backstroke': [13056,12314,11929,11192],
  '50-50-breaststroke': [3005,2916,2702,2595],
  '50-100-breaststroke': [6566,6413,6008,5688],
  '50-200-breaststroke': [14224,13755,12766,12483],
  '50-50-butterfly': [2443,2443,2346,2227],
  '50-100-butterfly': [5548,5433,5200,4945],
  '50-200-butterfly': [12783,12165,11646,11034],
  '50-200-medley': [13229,12570,11802,11269],
  '50-400-medley': [27846,26365,25732,24250],
  '50-4x50-freestyle': [10181,null,9097,null],
  '50-4x100-freestyle': [21379,20796,19192,18824],
  '50-4x50-medley': [10891,null,10101,null],
  '50-4x100-medley': [23427,22934,21583,20678],
  '25-50-freestyle': [2300,2257,2070,1990],
  '25-100-freestyle': [5058,4947,4554,4464],
  '25-200-freestyle': [11043,10936,10181,9842],
  '25-400-freestyle': [24233,22935,21773,21181],
  '25-800-freestyle': [49928,47170,45138,44046],
  '25-1500-freestyle': [96645,90824,86398,84688],
  '25-50-backstroke': [2583,2503,2317,2202],
  '25-100-backstroke': [5520,5363,5082,4789],
  '25-200-backstroke': [12326,11685,11246,10440],
  '25-50-breaststroke': [2953,2837,2617,2495],
  '25-100-breaststroke': [6350,6217,5751,5478],
  '25-200-breaststroke': [13813,13250,12218,11952],
  '25-50-butterfly': [2438,2362,2258,2128],
  '25-100-butterfly': [5461,5271,5044,4768],
  '25-200-butterfly': [12382,11932,11289,10630],
  '25-100-medley': [5710,5511,5251,4928],
  '25-200-medley': [12629,12055,11417,10698],
  '25-400-medley': [27170,25548,24506,23223],
  '25-4x50-freestyle': [9454,9250,8419,8114],
  '25-4x100-freestyle': [20880,20114,18953,18133],
  '25-4x50-medley': [10238,10235,9334,8972],
  '25-4x100-medley': [22620,21797,20619,19479],
}

export function recordsFor(code,category){
  const values=times[code]
  if(!values||!['Dam','Herr'].includes(category))return {}
  const i=category==='Dam'?0:2
  return {SR:values[i],VR:values[i+1]}
}

export function relayBests(results,heat){
  const {event,pool,meetId,heatIndex,lanes}=heat
  const bests={}
  let club
  const found=results.some(r=>r.meetId===meetId&&r.heat===heatIndex)
  for(const row of results){
    if(!found&&(!heat.meetDate||row.date>=heat.meetDate))continue
    if(row.meetId===meetId&&row.heat===heatIndex)break
    if(row.kind!=='km'||row.pool!==pool||row.distance!==event.distance||row.stroke!==event.stroke)continue
    if(!club||row.total<club)club=row.total
    for(const lane of lanes){
      const team=event.teams[lane.id]
      if(team.ids.every((id,i)=>row.team.ids[i]===id)){
        bests[lane.lane]=Math.min(bests[lane.lane]??Infinity,row.total)
      }
    }
  }
  return {bests,club}
}

export function referenceLines(race,tracks,focus,refs,category){
  const ghost=tracks.find(t=>t.p.ghost)
  const {SR,VR}=recordsFor(race.code,category)
  const total=ghost?.p.total??refs?.bests?.[focus.lane]??focus.best
  const local=race.relay?'Lagbästa':'Personbästa'
  return [
    {id:'PB',label:local,color:'#4dffa1',total,track:ghost,offset:race.clip?.offset},
    {id:'KR',label:race.relay?'Bästa synliga lagtid':'Klubbrekord',color:'#67b4ff',total:refs?.club},
    {id:'SR',label:'Svenskt rekord',color:'#ffdc36',total:SR},
    {id:'VR',label:'Världsrekord',color:'#ff596e',total:VR},
  ]
}
