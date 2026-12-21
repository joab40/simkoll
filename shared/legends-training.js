// Stable keys are used in saved games. Energy belongs to a discipline, Gainz to a skill.
export const stations = [
  { id:'swim', name:'Simhallen', label:'Simning', title:'Vändningsjakten', equipment:'Simglasögon', modes:['turn'] },
  { id:'strength', name:'Gymmet', label:'Styrka', title:'Kraftprovet', equipment:'Gympaket', modes:['squat','bench','pullup'] },
  { id:'dryland', name:'Landträningen', label:'Land', title:'Hitta rytmen', equipment:'Landpaket', modes:['rope','jump','core'] },
]
export const exercises = {
  turn: { title:'Vändningar', skill:'Vändningar', tap:'Vänd', count:6, period:2450, target:.88, window:.11,
    guide:'Tryck när simmaren når den gröna zonen vid väggen. Växla mellan höger och vänster vägg.' },
  squat: { title:'Knäböj', skill:'Benstyrka', tap:'Böj', count:5, period:2800, target:.55, window:.17 },
  bench: { title:'Bänkpress', skill:'Pressstyrka', tap:'Pressa', count:5, period:2700, target:.68, window:.16 },
  pullup: { title:'Viktade pullups', skill:'Dragstyrka', tap:'Dra', count:5, period:3000, target:.58, window:.16 },
  rope: { title:'Hopprep', skill:'Spänst', tap:'Hoppa', count:10, period:1520, target:.72, window:.17,
    guide:'Tryck precis innan repet når fötterna. Sikta på grönt en gång per varv.' },
  jump: { title:'Upphopp', skill:'Explosivitet', tap:'Hoppa', count:7, period:2100, target:.65, window:.13,
    guide:'Tryck när markören träffar grönt för att hoppa över hindret.' },
  core: { title:'Bålbalans', skill:'Bålstyrka', tap:'Balansera', count:7, period:2150, target:.5, window:.13,
    guide:'Tryck när balansbrädan är vågrät och markören står i mitten.' },
}
export const tiers = [
  {label:'Bas',cost:0,speed:1,bonus:0},
  {label:'Pro',cost:75,speed:1.15,bonus:10},
  {label:'Elite',cost:250,speed:1.32,bonus:20},
]
export const stationFor = mode => stations.find(s=>s.modes.includes(mode))
export const level = gainz => Math.floor(gainz/100)+1
export const equipmentName = (area,tier,mode) => mode==='rope'
  ? ['Träningsrep','Speed Rope','Turbo Rope'][tier] : area.equipment+' '+tiers[tier].label

export function roundRules(mode,tier) {
  const exercise=exercises[mode], kit=tiers[tier]
  const hold=stationFor(mode).id==='strength'
  return { ...exercise, hold, period:Math.round(exercise.period/kit.speed),
    guide:hold ? 'Håll in knappen och släpp i det gröna fältet. En repetition per varv.' : exercise.guide }
}
export function shotPoints(rules, ms) {
  if (ms===null) return 0
  const gap=Math.abs(ms/rules.period-rules.target)
  return gap>rules.window ? 0 : Math.round(100-50*gap/rules.window)
}
function check(ok,message,status=400) {
  if (!ok) throw Object.assign(new Error(message),{status})
}
export function trainingView(state,week,points,revision) {
  const owned=state.owned||[]
  const areas=Object.fromEntries(stations.map(({id})=>{
    const row=week[id], reserve=state.reserve?.[id]||0
    const available=Math.max(0,row.earned-(state.spent?.[id]||0))
    return [id,{...row, reserve, energy:available+reserve}]
  }))
  return { revision, week:state.week, areas, owned, coins:Math.max(0,points-(state.cost||0)), points,
    gainz:state.gainz||{}, records:state.records||{} }
}

// Same transitions for the local coach demo and the server. No balances, rewards,
// identity, points or unlocked items are read from the browser request.
export function trainingAction({state,week,points,revision},body,now,newId) {
  const view=trainingView(state,week,points,revision)
  if (body.action==='center') return {center:view}
  if (body.action==='round-end' && body.roundId && body.roundId===state.last?.id)
    return {center:view, result:state.last}
  check(body.revision===revision,'Spelet har uppdaterats. Hämta dina framsteg igen.',409)
  const next={...state}
  let roundId, result
  if (body.action==='gear' || body.action==='round-start') {
    const {mode,tier}=body
    const area=stationFor(mode)
    check(area && Number.isInteger(tier) && tier>=0 && tier<tiers.length,'Välj övning och utrustning.')
    const key=area.id+'-'+tier
    const owned=tier===0||view.owned.includes(key)
    if (body.action==='gear') {
      check(!owned,'Du äger redan utrustningen.')
      check(view.coins>=tiers[tier].cost,'Du har inte tillräckligt med spelmynt.')
      next.cost=(state.cost||0)+tiers[tier].cost
      next.owned=[...view.owned,key]
    } else {
      check(owned,'Välj utrustning som du äger.')
      const limit=body.limit??100
      check([0,25,100].includes(limit),'Välj hur mycket energi du vill använda.')
      roundId=newId
      next.round={id:roundId,mode,tier,start:now,energy:Math.min(limit,view.areas[area.id].energy)}
    }
  } else {
    const round=state.round
    check(body.action==='round-end' && round && round.id===body.roundId,'Omgången är inte längre aktiv.',409)
    const {mode,tier}=round, {id}=stationFor(mode), rules=roundRules(mode,tier)
    const ms=body.moves
    check(Array.isArray(ms) && ms.length===rules.count && ms.every(n=>n===null || (Number.isInteger(n) && n>=0 && n<=rules.period)),
      'Omgången kunde inte läsas.')
    check(now-round.start>=rules.period*rules.count-150,'Omgången är inte klar.')
    const hits=ms.map(n=>shotPoints(rules,n)).filter(Boolean)
    const score=hits.reduce((a,b)=>a+b,0)
    // A missed attempt still earns its base Gainz. Skipped repetitions leave
    // the corresponding energy available for another exercise.
    const attempts=ms.filter(n=>n!==null).length
    const available=Math.min(round.energy,view.areas[id].energy)
    const energy=Math.round(available*attempts/rules.count)
    const bonus=Math.round(available*tiers[tier].bonus/100*hits.length/rules.count)
    const reserve=view.areas[id].reserve, key=mode+'-'+tier
    const used=Math.min(reserve,energy)
    next.reserve={...state.reserve,[id]:reserve-used}
    next.spent={...state.spent,[id]:(state.spent?.[id]||0)+energy-used}
    next.gainz={...view.gainz,[mode]:(view.gainz[mode]||0)+energy+bonus}
    next.records={...view.records,[key]:Math.max(score,view.records[key]||0)}
    result={id:round.id,score,energy,bonus,saved:available-energy,hits:hits.length,record:score>(view.records[key]||0)}
    next.last=result
    delete next.round
  }
  return { next, center:trainingView(next,week,points,revision+1), roundId, result }
}
