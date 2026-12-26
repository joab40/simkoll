import { raceCategory } from './legends-special.js'

// World Aquatics 2026 base times, in hundredths [men, women].
// https://resources.fina.org/fina/document/2026/09/05/9b48fb98-233c-4ce9-b67b-bc6163319bbd/Points-Base-times-SCM-and-LCM-2026_09.2026.pdf
// Score the whole game on one edition, independent of editable record lines.
const baseTimes={
  '25-50-freestyle':[1990,2283],
  '25-100-freestyle':[4484,4993],
  '25-200-freestyle':[9861,10936],
  '25-400-freestyle':[21225,23025],
  '25-800-freestyle':[44046,47400],
  '25-1500-freestyle':[84688,90824],
  '25-50-backstroke':[2211,2523],
  '25-100-backstroke':[4816,5402],
  '25-200-backstroke':[10512,11733],
  '25-50-breaststroke':[2495,2837],
  '25-100-breaststroke':[5528,6236],
  '25-200-breaststroke':[11952,13250],
  '25-50-butterfly':[2132,2372],
  '25-100-butterfly':[4768,5271],
  '25-200-butterfly':[10685,11932],
  '25-100-medley':[4928,5511],
  '25-200-medley':[10888,12163],
  '25-400-medley':[23481,25548],
  '50-50-freestyle':[2091,2361],
  '50-100-freestyle':[4640,5171],
  '50-200-freestyle':[10200,11223],
  '50-400-freestyle':[21996,23418],
  '50-800-freestyle':[45212,48412],
  '50-1500-freestyle':[87067,92048],
  '50-50-backstroke':[2355,2686],
  '50-100-backstroke':[5160,5713],
  '50-200-backstroke':[11192,12314],
  '50-50-breaststroke':[2595,2916],
  '50-100-breaststroke':[5688,6413],
  '50-200-breaststroke':[12548,13755],
  '50-50-butterfly':[2227,2443],
  '50-100-butterfly':[4945,5460],
  '50-200-butterfly':[11034,12181],
  '50-200-medley':[11269,12570],
  '50-400-medley':[24250,26365],
}

export function aquaPoints({key,raceClass,total}){
  const category=raceCategory(raceClass)
  if(!category||!Object.hasOwn(baseTimes,key)||!Number.isSafeInteger(total)||total<=0)return null
  const base=baseTimes[key][category==='Herr'?0:1]
  // Truncate only once. Integer arithmetic avoids rounding down an exact score.
  return Number(1000n*BigInt(base)**3n/BigInt(total)**3n)
}

// Keep only the best scoring race per filter combination. A player with
// several events or a new class still gets just one place on the board.
export function aquaBests(eligible){
  const best=new Map()
  for(const row of eligible){
    if(row.source==='Testlopp')continue
    const points=aquaPoints(row)
    if(points===null)continue
    const {key,date,source,total,stage,simulated}=row
    const [pool,,stroke]=key.split('-')
    const category=raceCategory(row.raceClass)
    const slot=[pool,stroke,category,stage].join('/')
    const old=best.get(slot)
    if(!old||points>old.points||points===old.points&&date<old.date)
      best.set(slot,{key,total,date,source,category,points,...(stage&&{stage}),...(simulated&&{simulated:true})})
  }
  return [...best.values()].sort((a,b)=>b.points-a.points||a.date.localeCompare(b.date))
}

export function aquaRanking(people,{pool,stroke,category,stage}={}){
  const ranked=[]
  for(const {nickname,mine,aqua} of people){
    const best=aqua?.find(r=>(!pool||r.key.startsWith(pool+'-'))&&(!stroke||r.key.endsWith('-'+stroke))&&
      (!category||r.category===category)&&(!stage||r.stage===stage))
    if(best)ranked.push({...best,nickname,mine})
  }
  ranked.sort((a,b)=>b.points-a.points||a.nickname.localeCompare(b.nickname,'sv'))
  for(const [i,row] of ranked.entries())
    row.rank=i&&row.points===ranked[i-1].points?ranked[i-1].rank:i+1
  return ranked
}
