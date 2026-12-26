import { landModes as land } from './legends-venues.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { coachPlan } from './legends-coach-plan.js'
import { trialPace,kmTime } from './legends-km-engine.js'
import { playerCategory,strokeName } from './legends-player.js'
import { lookupRecord } from '../src/legends-arena/records.js'
import { addStroke,favoriteRate,parts,poolKicks,recordClass,specialRules,specialties,strokes,totalStroke } from './legends-special.js'

const gym=['squat','deadlift','bench','pullup']
const exercises={squat:'Knäböj',deadlift:'Marklyft',bench:'Bänkpress',pullup:'Chins',jump:'Upphopp',rope:'Hopprep',core:'Bålbalans',pushup:'Armhävningar',crunch:'Mage · core',handstand:'Handstående'}
const clock=(context,data,model=context.model)=>trialPace(context.event,context.pool,model,
  careerProgress(data,{levels:context.levels,strokeCurve:context.rules.curve}),'even').total

// Reintroduce one group at a time. Shared skills, rounding and diminishing
// returns are attributed once, so the rows always reconcile to the clock.
export function speedBreakdown(context){
  const {data,model,event:{stroke}}=context
  const {real={},played={},special}=data
  const base=clock(context,{skillAdjustments:data.skillAdjustments},{...model,outfits:undefined,raceSuit:-1})
  const rows=[]
  let time=base
  const add=(id,label,state)=>{
    const current=clock(context,state)
    rows.push({id,label,saved:time-current})
    time=current
  }
  add('kit','Tävlingsdräkt',{skillAdjustments:data.skillAdjustments})
  const state={...data,real:{...real,gym:0,land:0},special:undefined,played:{...played}}
  for(const key of [...gym,...land,'launch','turn'])delete state.played[key]
  state.played.jump=poolKicks(data)
  state.poolKickGainz=state.played.jump
  add('swim','Simning och teknik',state)
  for(const id of ['launch','turn'])state.played[id]=played[id]
  add('starts','Starter och vändningar',state)
  state.real.gym=real.gym
  for(const id of gym)state.played[id]=played[id]
  add('gym','Gym',state)
  state.real.land=real.land
  for(const id of land)state.played[id]=played[id]
  add('land','Landträning',state)
  add('transfer','Övriga simsätt',{...state,special:{...special,[stroke]:undefined}})
  add('special','Specialträning',data)
  return {rows,base,current:time,saved:base-time}
}

// Project base Gainz only. Never debit a wallet, issue an award or save a PB.
function train(data,stroke,lines,rate){
  const next={...data,played:{...data.played},poolKickGainz:poolKicks(data)}
  for(const {mode,part,gainz} of lines){
    next.played[mode]=(next.played[mode]||0)+gainz
    if(part)addStroke(next,stroke,part,gainz,rate)
    if(part==='kick')next.poolKickGainz+=gainz
  }
  return next
}

export function bestDrill(context,energy=Infinity){
  const {event:{stroke,distance},data,pool,rules,model}=context
  const options=[]
  const current=clock(context,data)
  const rate=favoriteRate(model.favoriteStroke,stroke,rules)
  const compare=(mode,part,price)=>{
    if(price.energy>energy)return
    const next=train(data,stroke,[{mode,part,gainz:price.gainz}],rate)
    const saved=current-clock(context,next)
    const label=part?specialties[part].label:exercises[mode]
    if(saved>0)options.push({mode,part,label,saved,energy:price.energy})
  }
  for(const part of parts){
    if(part!=='turn'||distance>pool)compare(specialties[part].mode,part,rules[part])
  }
  for(const mode of [...gym,...land])compare(mode,null,{energy:5,gainz:5})
  const pick=options.sort((a,b)=>b.saved/b.energy-a.saved/a.energy||a.energy-b.energy)[0]
  if(pick)return {...pick,screen:pick.part?'special':'center',options:pick.part?
    {stroke,distance,pool,part:pick.part}:{mode:pick.mode,advice:true}}
}

export function activeGoal(data,favorite){
  const goal=data?.ambition
  if(goal&&goal.kind!=='time')return goal
  const times=data?.strokeGoals
  const stroke=goal?.stroke||(times?.[favorite]?favorite:strokes.find(s=>times?.[s]))
  if(times?.[stroke])return {kind:'time',stroke,...times[stroke]}
}

export function goalTime(goal,model,stage,records){
  if(goal?.kind!=='record')return goal?.time
  const {stroke,pool,distance,record}=goal
  const category=playerCategory(model)
  const level=record==='club'?recordClass(category,stage||'youth').level:record
  return lookupRecord([pool,distance,stroke].join('-'),category,level,records)?.total
}

export function ambitionTip({model,data,config,levels,energy,stage,records}){
  const goal=activeGoal(data,model.favoriteStroke)
  if(!goal)return
  if(goal.kind==='friends')return {screen:'club',text:'Ska vi simma tillsammans eller utmana en kompis?',label:'Till Klubbrummet'}
  if(goal.kind==='avatar')return {screen:'studio',text:'Vi kan prova en ny frisyr eller byta kläder!',label:'Till Avatarstudion'}
  if(goal.kind==='all'){
    const total=id=>totalStroke(data.special,id)
    const stroke=strokes.reduce((a,b)=>total(a)<=total(b)?a:b)
    return {screen:'special',options:{stroke},text:'Jag vill bli bättre på alla fyra simsätten. Ska vi träna '+strokeName(stroke).toLowerCase()+'?',label:'Till specialträningen'}
  }
  const {stroke,pool,distance}=goal
  const time=goalTime(goal,model,stage,records)
  const context={event:{stroke,distance},pool,data,model,rules:specialRules(config),levels}
  const name=distance+' m '+strokeName(stroke).toLowerCase()
  if(time&&clock(context,data)<=time-(goal.record?1:0))return {screen:'trial',options:{pool,event:{distance,stroke}},
    text:'Nu har jag farten för '+(goal.record?'att slå ':'')+kmTime(time)+' på '+name+'!',label:'Testa i 3D'}
  if(!energy)return
  const pick=bestDrill(context,energy)
  if(pick)return {screen:pick.screen,options:pick.options,text:pick.label+' ger mest fart per energi på '+name+' just nu.',label:pick.label+' · '+pick.energy+' energi'}
}

export const plans={swim:'Ett simsätt',focus:'Simsätt + gym + land',mixed:'Tränarens blandpass'}
export function forecast(context,{budget,logged,plan='swim',weeks=52}){
  const {event:{stroke},model,rules}=context
  let data=context.data,reserve=0
  const times=[clock(context,data)]
  const split={swim:0,gym:0,land:0}
  for(let week=1;week<=weeks;week++){
    if(logged){
      const real={...data.real}
      for(const [id,n] of Object.entries({sprint:17,technique:17,gym:33,land:33}))real[id]=(real[id]||0)+n
      data={...data,real}
    }
    reserve+=budget
    const dry=Math.round(budget/25)*5
    const blocks=plan==='focus'?[['gym',dry],['land',dry],['swim',reserve-2*dry]]:[[plan,reserve]]
    for(const [focus,amount] of blocks){
      if(amount<=0)continue
      const view={energy:reserve,gainz:data.played,special:data.special,strokeRemainders:data.strokeRemainders,
        favoriteStroke:model.favoriteStroke,specialPrices:rules}
      const proposal=coachPlan(view,{focus,stroke,budget:amount})
      if(!proposal?.energy)continue
      if(week===1)for(const line of proposal.lines)split[line.group]+=line.energy
      data=train(data,stroke,proposal.lines,proposal.rate)
      reserve-=proposal.energy
    }
    times.push(clock(context,data))
  }
  return {times,split}
}

export const weeksTo=(times,target,record=false)=>target?times.findIndex(t=>record?t<target:t<=target):null
