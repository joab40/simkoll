import { stations, tiers, legacyPrices, upgradeCost } from '../shared/legends-shop.js'
import { exercises } from '../shared/legends-training.js'
import { defaultLevels,levelAt,levelGains,xpForLevel } from '../shared/legends-levels.js'
import { gameXp, trainingXp } from './legends-graphics/development.js'

export const seasonWeeks=52
export const liveRules={
  gear:tiers.slice(1).map(({label,cost,bonus,level})=>({label,cost,bonus,level})),
  tradeIn:true,energy:100,levels:defaultLevels,shared:true,gearXp:false,coinsPerPoint:1,
}
export const beforeSharedRules={...liveRules,gainzPerLevel:100,
  gear:liveRules.gear.map(item=>({...item,level:Math.min(item.level,8)})),levels:null,xpPerLevel:250,shared:false,gearXp:true}
export const previousRules={
  ...beforeSharedRules,tradeIn:false,
  gear:beforeSharedRules.gear.map((item,i)=>({...item,cost:legacyPrices[i+1]})),
}
export const profiles=[
  {name:'Ny simmare',coins:0,points:27,goals:1,completion:100},
  {name:'Erfaren simmare',coins:1000,points:27,goals:1,completion:100},
  {name:'Tre träningsmål',coins:0,points:27,goals:3,completion:100},
  {name:'Halva veckomålet',coins:0,points:12,goals:1,completion:50},
]
export const defaultPlan={area:'swim',hits:4,use:100,save:false,rest:[]}

export function exerciseFor(area){
  const station=stations.find(s=>s.id===area)
  return exercises[station.modes[0]]
}

// At most 100 energy can be spent in a single round. Round the bonus per
// round, just like trainingAction; a partially filled last round counts too.
function play(spent,bonus,hits,count){
  const extra=amount=>Math.round(amount*bonus/100*hits/count)
  return Math.floor(spent/100)*extra(100)+extra(spent%100)
}

// Each step is reduced only by what has actually been paid in this series.
// This also handles hypothetical non-monotone prices without granting coins.
export function pricePath(rules,save){
  let total=0
  return rules.gear.map((gear,i)=>{
    const skipped=save && i<rules.gear.length-1
    const price=skipped?0:upgradeCost(gear.cost,rules.tradeIn?total:0)
    total+=price
    const required=rules.gainzPerLevel?(gear.level-1)*rules.gainzPerLevel:
      rules.xpPerLevel?(gear.level-1)*rules.xpPerLevel:xpForLevel(gear.level,rules.levels)
    return {...gear,price,total,skipped,required}
  })
}

// Earlier purchases may have stricter requirements than the final one when
// a coach edits the prices and levels. Only count steps the player will take.
export function purchaseGap({purchases,end,legacy},index){
  const required=purchases.slice(0,index+1).reduce((max,p)=>p.skipped?max:Math.max(max,p.required),0)
  return {
    coins:Math.max(0,purchases[index].total-end.coins-end.paid),
    ...(legacy?{gainz:Math.max(0,required-end.areaGainz)}:{xp:Math.max(0,required-end.xp)}),
  }
}

// No user data or writes. Both scenarios get the exact same schedule. Income
// is an assumption, separate from the number of goals, to isolate each effect.
export function simulateSeason(profile,plan,rules){
  const {count}=exerciseFor(plan.area)
  const legacy=!!rules.gainzPerLevel
  const purchases=pricePath(rules,plan.save)
  const path=purchases.filter(item=>!item.skipped)
  const rows=[]
  const budgets=rules.shared?1:profile.goals
  let coins=profile.coins,paid=0,energy=0,used=0,gainz=0,areaGainz=0,tier=0,bonusTotal=0
  let level=1,levelEnergy=0,levelCoins=0
  for(let week=0;week<=seasonWeeks;week++){
    const rest=plan.rest.includes(week)
    const active=week>0&&!rest
    const income=active?profile.points*rules.coinsPerPoint:0
    const earned=active?Math.round(profile.completion*rules.energy/100):0
    const spent=Math.round(earned*plan.use/100)
    const bonus=play(spent,path[tier-1]?.bonus||0,plan.hits,count)
    coins+=income
    energy+=earned*budgets
    used+=spent*budgets
    areaGainz+=spent+bonus
    gainz+=spent*budgets+bonus
    bonusTotal+=bonus
    const xp=Math.round(trainingXp(energy)+gameXp(rules.gearXp?gainz:used))
    if(rules.xpPerLevel)level=1+Math.floor(xp/rules.xpPerLevel)
    else{
      const reached=levelAt(xp,rules.levels).level
      const reward=levelGains(level,reached,rules.levels)
      level=reached
      levelCoins+=reward.coins
      levelEnergy+=reward.energy
      coins+=reward.coins
    }
    // Week zero is the initial shop visit. Subsequent purchases happen
    // after that week's rounds and can only improve future workouts.
    const bought=[]
    while(tier<path.length){
      const item=path[tier]
      if((legacy?areaGainz:xp)<item.required||coins<item.price)break
      coins-=item.price
      paid+=item.price
      item.week=week
      bought.push(item.label)
      tier++
    }
    rows.push({week,rest,coins,paid,energy:energy+levelEnergy,used,gainz,areaGainz,bonusTotal,xp,
      level,levelEnergy,levelCoins,
      income,earned:earned*budgets,spent:spent*budgets,bonus,bought,
      model:path[tier-1]?.label||tiers[0].label})
  }
  return {rows,purchases,legacy,end:rows.at(-1)}
}
