import { initial,presets,options } from '../shared/legends-player.js'
import { eventChoices,eventCode,trialPace } from '../shared/legends-km-engine.js'
import { addStroke,favoriteRate,parts,specialties,specialRules,strokes } from '../shared/legends-special.js'
import { careerProgress } from './legends-graphics/development.js'

export const openingLab={pool:25,code:'400-freestyle',category:'Herr',weeks:44,budget:100,
  horizon:12,season:8,profiles:['sprint','distance'],plan:'even'}
export const programmes={
  sprint:{label:'Sprint',mix:{sprint:50,technique:20,gym:20,land:10}},
  distance:{label:'Distans',mix:{distance:50,technique:20,gym:20,land:10}},
  all:{label:'Allround',mix:{sprint:25,distance:25,technique:20,gym:15,land:15}},
  technique:{label:'Teknik',mix:{sprint:15,distance:15,technique:50,gym:10,land:10}},
}
const multiply=(mix,n)=>Object.fromEntries(Object.entries(mix).map(([id,value])=>[id,value*n]))

// Equal weekly budgets. Buy whole rounds of stroke practice from one third
// of the game budget. The remainder goes to regular drills at base rates.
export function simulateCareers(settings,config,levels){
  const {pool,code,weeks,budget,profiles,horizon,category}=settings
  const events=eventChoices(pool).filter(e=>!e.relay)
  const event=events.find(e=>eventCode(e)===code)||events[0]
  const plan=event.distance<100?'even':settings.plan
  const rules=specialRules(config)
  const price=parts.reduce((sum,id)=>sum+rules[id].energy,0)
  const target=event.stroke==='medley'?strokes:[event.stroke]
  const lanes=profiles.map((id,i)=>{
    const model={...initial,...presets[(category==='Dam'?[2,0]:[1,4])[i]],raceClass:category,favoriteStroke:event.stroke}
    const {mix,label}=programmes[id]
    return Array.from({length:horizon+1},(_,season)=>{
      const energy=budget*weeks*season
      const rounds=Math.floor(energy/(3*price))
      const real=multiply(mix,energy/100)
      const {sprint=0,distance=0,technique,gym,land}=multiply(mix,(energy-rounds*price)/100)
      const played={launch:sprint*.4,fifteen:sprint*.6,distance,turn:technique*.4,glide:technique*.6,
        squat:gym*.7,bench:gym*.3,jump:land*.6,core:land*.4}
      const skills={}
      target.forEach((stroke,j)=>{
        const count=Math.floor(rounds/target.length)+Number(j<rounds%target.length)
        const rate=favoriteRate(model.favoriteStroke,stroke,rules)
        for(const id of parts)addStroke(skills,stroke,id,count*rules[id].gainz,rate)
      })
      for(const id of parts)played[specialties[id].mode]+=rounds*rules[id].gainz
      const progress=careerProgress({real,played,special:skills.special,poolKickGainz:rounds*rules.kick.gainz},{levels,strokeCurve:rules.curve})
      const {growth,build}=progress
      const nickname=options.avatar[model.avatar]+' · '+label
      return {season,progress,rounds,lane:i+4,swimmers:[{model,nickname,growth,build}],
        ...trialPace(event,pool,model,progress,plan)}
    })
  })
  return {event,events,lanes}
}
