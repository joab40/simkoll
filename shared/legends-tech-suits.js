// The same purchase fits either cut. Prices, tiers, wear and the small pace
// adjustment are game rules, not measured properties of commercial suits.
export const suitLife = 20
const models = [
  // id, brand, model, short name, level, original price, profile, base, panel, highlight
  ['glide','arena','Powerskin Carbon Glide','Glide',3,120,0,'#111831','#0b91ac','#84fff2'],
  ['air3','arena','Powerskin Air³','Air³',5,190,3,'#222162','#a848ef','#ff9df2'],
  ['et','Mizuno','GX・SONIC 6 ET','6 ET',7,265,2,'#121329','#bc173b','#ff868d'],
  ['venzo','TYR','Venzo','Venzo',9,340,1,'#101425','#ff5728','#ffcb6b'],
  ['valor','Speedo','Fastskin LZR Pure Valor 2.0','Valor 2.0',11,415,2,'#0c182d','#e62654','#ff829b'],
  ['nv','Mizuno','GX・SONIC 6 NV','6 NV',13,500,1,'#0d1222','#64738e','#e7efff'],
  ['cr','Mizuno','GX・SONIC 6 CR','6 CR',15,590,0,'#131933','#ab162e','#ff7960'],
  ['intent','Speedo','Fastskin LZR Pure Intent 2.0','Intent 2.0',18,680,1,'#081e69','#176adb','#eeff66'],
  ['primo','arena','Powerskin Primo','Primo',21,820,1,'#111229','#5537ac','#7dffcf'],
  ['veloce','arena','Powerskin Veloce','Veloce',23,900,0,'#11155b','#254ee3','#e69bff'],
  ['valor-pink','Speedo','Fastskin LZR Pure Valor 2.0 · Pink Nova','Valor · Pink Nova',26,975,2,'#ff278c','#730e69','#ffafd9','rare'],
]
export const originalSuitPrices=Object.fromEntries(models.map(([key,,,,,price])=>['tech-'+key,price]))
export const techSuits=models.map(([key,brand,model,label,level,original,profile,base,panel,color,rarity])=>({
  id:'tech-'+key,brand,name:brand+' '+model,label,level,cost:Math.round(original/10),profile,base,panel,color,
  icon:'tech',station:'swim',effect:'race',...(rarity&&{rarity}),
}))
const byId=new Map(techSuits.map(suit=>[suit.id,suit]))
export const techSuit=id=>byId.get(id)
export function suitCondition(state,id){
  const {used=0,races=0,meters=0,pbs=0,renewals=0}=state?.techStats?.[id]||{}
  const left=Math.max(0,suitLife-used)
  return {used,left,races,meters,pbs,renewals,compression:Math.min(100,left*10)}
}

// Snapshot at the start. A different outfit chosen mid-race cannot change
// the clock or move the wear to another suit.
export function raceSuitStatus(model,state){
  const id=model?.design?.print
  if(!techSuit(id)||!state?.owned?.includes(id))return
  const {left,compression,renewals}=suitCondition(state,id)
  return {id,left,compression,renewals}
}

export const replacementPrice=item=>Math.ceil(item.cost/4)
export function renewSuit(state,id){
  const {races,meters,pbs,renewals}=suitCondition(state,id)
  return {...state.techStats,[id]:{used:0,races,meters,pbs,renewals:renewals+1}}
}

// Called only as part of the guarded, idempotent finish, including when
// the swimmer keeps racing in an old suit without a compression bonus.
export function recordSuitRace(state,active,result){
  if(!active.tech)return state
  const {id,renewals}=active.tech
  const previous=suitCondition(state,id)
  if(previous.renewals!==renewals||previous.left!==active.tech.left)
    throw Object.assign(new Error('Dräkten har ändrats. Starta ett nytt lopp.'),{status:409})
  const improved=!!active.ghost&&result.total<active.ghost.total
  const stats={used:Math.min(suitLife,previous.used+1),races:previous.races+1,
    meters:previous.meters+active.event.distance,pbs:previous.pbs+Number(improved),renewals}
  return {...state,techStats:{...state.techStats,[id]:stats}}
}
