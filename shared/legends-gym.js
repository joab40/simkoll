// Keep the pre-14F thresholds for converting existing unlocks once.
const legs=[0,0,5,15,30,50,80,120,170,230,300,380,470,570,680,800,940,1100,1280,1480,1700,1950,2250,2600,3000]
export const gymModes={
  squat:{title:'Knäböj',skill:'Benstyrka',effect:'Styrka, explosivitet och starter',base:20,steps:[2.5,5,10],thresholds:legs},
  bench:{title:'Bänkpress',skill:'Pressstyrka',effect:'Styrka och explosivitet',base:10,steps:[1.25,2.5,5],
    thresholds:[0,0,5,15,30,50,70,95,120,160,200,250,300,360,430,510,600,710,840,1000,1200,1450,1750,2100,2500,3000]},
  deadlift:{title:'Marklyft',skill:'Markstyrka',effect:'Styrka, explosivitet och starter',base:20,steps:[2.5,5,10]},
  pullup:{title:'Chins',skill:'Dragstyrka',effect:'Styrka, uthållighet och teknik',base:0,steps:[1.25,2.5,5],
    thresholds:[0,5,15,30,50,80,120,200,300,440,620,850,1150,1500,1900,2400,3000]},
}
export const gymMetrics={squat:'Knäböj',bench:'Bänkpress',pullup:'Chins',weighted:'Viktade chins',deadlift:'Marklyft',pushup:'Armhävningar'}
export const repMetric=key=>key==='pullup'||key==='pushup'
export const gymMetric=(mode,kg)=>mode==='pullup'&&kg>0?'weighted':mode
export const liftMode=key=>key==='weighted'?'pullup':key
export const gymNumber=n=>n.toLocaleString('sv-SE',{maximumFractionDigits:2})
export const gymValue=(key,value)=>repMetric(key)?value+' i rad':(key==='weighted'?'+':'')+gymNumber(value)+' kg'
export const gymLoad=(mode,kg)=>mode==='pullup'&&!kg?'Utan vikt':gymValue(gymMetric(mode,kg),kg)
export const defaultGym={...Object.fromEntries(Object.entries(gymModes).map(([id,{steps}])=>[id,{step:steps[1],gainz:100,window:100}])),progression:{repeat:50,coach:65,simulation:true}}
export function gymError(config){
  if(!config||typeof config!=='object'||Object.keys(config).length!==5)return 'Välj regler för alla fyra gymövningar.'
  const p=config.progression
  if(!p||Object.keys(p).length!==3||typeof p.simulation!=='boolean'||!Number.isInteger(p.repeat)||p.repeat<0||p.repeat>75||
    !Number.isInteger(p.coach)||p.coach<0||p.coach>100)return 'Välj 0–75 % för upprepning och 0–100 % för simulering.'
  for(const [id,{title,steps}] of Object.entries(gymModes)){
    const row=config[id]
    if(!row||Object.keys(row).length!==3||!steps.includes(row.step))return 'Kontrollera viktsteget för '+title.toLowerCase()+'.'
    if(!Number.isInteger(row.gainz)||row.gainz<50||row.gainz>200)return 'Välj ett träningskrav mellan 50 och 200 %.'
    if(!Number.isInteger(row.window)||row.window<60||row.window>130)return 'Välj en grön zon mellan 60 och 130 %.'
  }
  return null
}
export function gymConfig(value){
  const merged={...defaultGym,...value}
  return gymError(merged)?defaultGym:merged
}

// Pre-14F migration only. The live game uses strengthProgress. Smaller steps
// interpolate the original thresholds, bigger ones skip intermediate loads.
export function gymLoads(mode,config=defaultGym){
  const {step,gainz}=config[mode]
  const {base,thresholds,steps}=gymModes[mode]
  if(!thresholds)return [{kg:base,gainz:0}]
  const last=thresholds.length-1,interval=step/steps[1]
  if(!gymModes[mode].steps.includes(step))throw new Error('Ogiltigt viktsteg.')
  const loads=[]
  for(let i=0;i<last+interval;i+=interval){
    const index=Math.min(i,last)
    const threshold=(thresholds[Math.floor(index)]+thresholds[Math.ceil(index)])/2
    loads.push({kg:base+index*steps[1],gainz:Math.ceil(threshold*gainz/100)})
  }
  return loads
}
export function gymProgress(mode,gainz=0,config=defaultGym){
  const all=gymLoads(mode,config)
  const loads=all.filter(load=>load.gainz<=gainz)
  return {loads,max:loads.at(-1).kg,next:all[loads.length]}
}

// Bound the move payload and saved receipt even for synthetic perfect play.
export const streakLimit=200
const fatigueAt=(rules,i)=>Math.max(0,i+1-(rules.steady||1))/rules.endurance
export function gymPeriod(rules,i){
  // Tie the pace change to the actual zone change. One extra percentage
  // point of half-width gives 1% more time, keeping previous hits in range.
  if(rules.loadRatio!=null)return Math.round(rules.period*(1+gymWindow(rules,i)-rules.window))
  if(!rules.streak||rules.legacyStreak)return rules.period
  const floor=rules.minPeriod||1050
  return Math.round(floor+(rules.period-floor)/(1+2*fatigueAt(rules,i)))
}
export function gymWindow(rules,i){
  if(rules.loadRatio!=null){
    const fatigue=rules.loadRatio**2*i/(rules.count-1)
    const relief=Math.min(.27-rules.window,1.15*rules.window)*(1-rules.loadRatio)
    return rules.window*(1-.22*fatigue)+relief
  }
  if(!rules.streak)return rules.window
  if(rules.legacyStreak)return rules.window/Math.min(2.6,1+i*.075)
  const fatigue=fatigueAt(rules,i)
  // Taper the cubic ramp into a long tail, so even late reps still
  // visibly narrow without losing the target on a small screen.
  const ramp=Math.min(fatigue**3,fatigue)
  return rules.window*(.12+.88/(1+.5*fatigue+3*ramp))
}
export const gymGreenMs=(rules,i)=>Math.round(2*gymWindow(rules,i)*gymPeriod(rules,i))
export function gymRules(rules,mode,{kg,pb,window=100,endurance=5,capacity}){
  if(mode==='pushup')return {...rules,streak:true,endurance,steady:Math.floor(endurance/3),
    count:streakLimit,period:1450,minPeriod:680,speed:1,window:.14,shields:0,bonus:0,
    guide:'Tryck i grönt när bröstet är nära mattan. Första missen avslutar serien.'}
  const streak=pb&&mode==='pullup'&&kg===0
  const factor=1+(kg-gymModes[mode].base)/({squat:135,bench:78,pullup:48,deadlift:185}[mode])
  return {...rules,title:gymMetrics[gymMetric(mode,kg)],
    window:Math.min(.27,(pb?.136:rules.window)*window/100/factor),
    // Both values are added kilos for pull-ups. Bodyweight uses its own clock.
    ...(kg>0&&capacity>0&&{loadRatio:Math.min(1,kg/capacity)}),
    ...(pb&&{count:streak?streakLimit:3,period:2800,speed:1,shields:0,bonus:0}),
    ...(streak&&{streak:true,endurance}),
    guide:streak?'Håll in och släpp i grönt. För varje rep ökar tempot och zonen krymper. Första missen avslutar serien.':
      pb?'Håll in och släpp i grönt tre gånger i rad. Varje repetition måste sitta.':
      mode==='pullup'?'Håll in för att dra dig upp. Släpp i grönt för att sänka dig igen.':
      mode==='deadlift'?'Håll in för att lyfta från golvet. Släpp i grönt för att sänka stången.':
      'Håll in för att sänka vikten. Släpp i grönt för att lyfta.'}
}

export const gymHistoryLimit=40
// Separate from the swimming practice series shared with the coach. Old
// squat records had a timestamp but no series. Import each just once.
function seriesFor(state,key){
  const best=state.bests?.[key]
  const saved=state.gymHistory?.[key]
  const recent=saved?.recent??(key==='squat'&&best?.at?[[Math.floor(best.at/1000),best.value,3,3,true,true]]:[])
  return {recent,count:saved?.count??recent.length,best:best?.value||0,at:best?.at}
}
export function gymView(state){
  return Object.fromEntries(Object.keys(gymMetrics).map(key=>[key,seriesFor(state,key)]))
}
export function recordGym(state,mode,set,rules,outcome,now){
  const {kg,pb}=set
  const key=gymMetric(mode,kg)
  const {recent,count,best}=seriesFor(state,key)
  const {scores,hits}=outcome
  let run=0,value=kg
  if(repMetric(key)){
    for(const score of scores){
      run=score?run+1:0
      value=Math.max(value,run)
    }
  }
  const record=pb&&value>best&&(rules.streak||hits===rules.count)
  const point=[Math.floor(now/1000),value,hits,scores.length,pb,record]
  return {
    ...(record&&{bests:{...state.bests,[key]:{value,at:now}}}),
    gymHistory:{...state.gymHistory,[key]:{count:count+1,recent:[point,...recent.slice(0,gymHistoryLimit-1)]}},
    previous:best,record,
  }
}
