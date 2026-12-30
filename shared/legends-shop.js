import { landModes } from './legends-venues.js'
import { drills, isDrill } from './legends-academy.js'
import { originalSuitPrices, techSuits } from './legends-tech-suits.js'

// Persisted keys for the original three kits must stay stable across upgrades.
export const tiers = [
  {label:'Bas',    cost:0,   level:1, speed:1,    bonus:0,  color:'#76c8f2'},
  {label:'Pro',    cost:75,  level:1, speed:1.15, bonus:10, color:'#60f8d7'},
  {label:'Elite',  cost:200, level:3, speed:1.32, bonus:20, color:'#ffd65a'},
  {label:'Apex',   cost:400, level:5, speed:1.48, bonus:28, color:'#c299ff'},
  {label:'Legend', cost:650, level:11, speed:1.65, bonus:35, color:'#ff7996'},
]
export const stationGainz = (center,area) => (area.id==='swim' ? [...area.modes,...Object.keys(drills)] : area.modes).reduce((sum,key)=>sum+(center.gainz[key]||0),0)
export const stations = [
  { id:'swim', name:'Simhallen', label:'Simning', title:'Vändningsjakten', equipment:'Simglasögon', modes:['turn'] },
  { id:'strength', name:'Gymmet', label:'Styrka', title:'Styrkegymmet', equipment:'Gympaket', modes:['squat','bench','deadlift','pullup'] },
  { id:'dryland', name:'Landträningen', label:'Land', title:'Landträning', equipment:'Landpaket', modes:landModes },
]
export const stationFor = mode => stations.find(s=>s.modes.includes(mode) || (s.id==='swim' && isDrill(mode)))
const ropes=['Träningsrep','Speed Rope','Turbo Rope','Apex Rope','Legend Rope']
export const equipmentName = (area,tier,mode) => mode==='rope' ? ropes[tier] : area.equipment+' '+tiers[tier].label

// One bonus per exercise, independent of how many cosmetics the player wears.
const effects={
  shield:[1,2,3], precision:[10,20,30], control:[4,7,10], boost:[2,4,6],
}
const accessories=[
  ['cap','Badmössa','turn','shield',[20,110,400]],
  ['fins','Fenor','turn','precision',[40,150,480]],
  ['watch','Simklocka','turn','control',[60,230,620]],
  ['suit','Träningsdräkt','turn','boost',[90,320,900]],
  ['shoes','Lyftarskor','squat','shield',[55,180,550]],
  ['wraps','Handledslindor','bench','shield',[25,110,360]],
  ['straps','Dragremmar','pullup','precision',[35,140,450]],
  ['belt','Lyftarbälte','squat','boost',[65,220,650]],
  ['grips','Rephandtag','rope','precision',[15,95,320]],
  ['sneakers','Hoppskor','jump','shield',[50,190,560]],
  ['mat','Balansmatta','core','control',[30,130,420]],
  ['band','Pulsband','rope','boost',[45,175,500]],
]

export const families=stations.flatMap(area=>[
  {key:area.id,name:area.id==='dryland'?'Hopprep':area.equipment,area,items:tiers.map((t,tier)=>({
    ...t,id:area.id+'-'+tier,icon:area.id,station:area.id,tier,name:equipmentName(area,tier,area.modes[0]),
  }))},
  ...accessories.filter(([, ,mode])=>area.modes.includes(mode)).map(([key,name,mode,effect,prices])=>({
    key,name,area,mode,items:prices.map((cost,i)=>({
      id:key+'-'+(i+1),icon:key,station:area.id,mode,effect,value:effects[effect][i],
      name:name+' '+['Start','Plus','Max'][i],label:['Start','Plus','Max'][i],
      cost,level:[1,4,9][i],color:tiers[i+1].color,
    })),
  })),
  ...(area.id==='swim'?[{key:'tech',name:'Techdräkter',area,items:techSuits}]:[]),
])
export const catalog=families.flatMap(f=>f.items)
const byId=new Map(catalog.map(item=>[item.id,item]))
const series=new Map(families.flatMap(f=>f.items.map(item=>[item.id,f])))
export const product=id=>byId.get(id)
export const legacyPrices=[0,75,250,650,1500]
export const upgradeCost=(price,credit)=>Math.max(0,price-credit)

// Old purchases used the same slot for race wear and a turning bonus.
// Only replace that legacy selection, never an intentionally empty slot.
export function trainingTurnBonus(turn,owned=[]){
  if(product(turn)?.icon!=='tech')return turn
  return series.get('suit-1').items.findLast(item=>owned.includes(item.id))?.id
}

// v1 charged full price for every purchase. Only reconcile a verifiable
// legacy collection. A gift or a missing/unknown item is never a payment.
export function settleShop(state,revision){
  if(product(state.extras?.turn)?.icon==='tech'){
    const extras={...state.extras}
    const bonus=trainingTurnBonus(extras.turn,state.owned)
    if(bonus)extras.turn=bonus
    else delete extras.turn
    state={...state,extras}
    if(state.round)state.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  }
  if(state.shopVersion || !Array.isArray(state.owned) || !state.owned.length || !Number.isSafeInteger(state.cost))return state
  const paid=new Map()
  let total=0
  for(const id of new Set(state.owned)){
    const item=product(id)
    if(!item||item.icon==='tech')return state
    total+=item.mode?item.cost:legacyPrices[item.tier]
    const family=series.get(id)
    paid.set(family,Math.max(paid.get(family)||0,item.cost))
  }
  const cost=[...paid.values()].reduce((sum,n)=>sum+n,0)
  if(total!==state.cost || cost>=total)return state
  const next={...state,shopVersion:2,cost,shopRefund:total-cost}
  // An automatic credit, like a coach grant, must not interrupt a timed round.
  if(state.round) next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return next
}
export function effectText(item){
  switch(item.effect){
    case 'race': return 'Upp till 0,2 % kortare tid · 20 lopp'
    case 'shield': return 'Räddar '+(item.value===1?'1 miss':item.value+' missar')+' per omgång'
    case 'precision': return item.value+' % bredare träffzon'
    case 'control': return item.value+' % lugnare tempo'
    case 'boost': return 'Upp till +'+item.value+' % Gainz'
    default: return Math.round(item.speed*100)+' % tempo · '+(item.bonus?'upp till +'+item.bonus+' % Gainz':'grundbelöning')
  }
}
export const owns = (center,item) => item.cost===0||center.owned.includes(item.id)
export const bestOwned = (center,family) => family.items.findLast(entry=>owns(center,entry))
export function kitTier(center,area) {
  // Before the shop was added the highest owned tier was selected automatically.
  return center.kits?.[area.id]??tiers.reduce((best,_,i)=>center.owned.includes(area.id+'-'+i)?i:best,0)
}
export const activeItem = (center,area,item) => item.icon==='tech'?false:item.mode
  ? center.extras?.[item.mode]===item.id : kitTier(center,area)===item.tier
export function availability(center,item){
  item=priced(item,center.shop)
  const area=stations.find(s=>s.id===item.station)
  const owned=owns(center,item)
  // Prices increase within a series. Changing equipped gear never changes
  // the credit, nor do we add together the costs of earlier tiers.
  // Each tech suit starts with its own 20 races. A Veloce purchase must
  // not grant other fresh suits, or make an owned one cost money to wear.
  const best=item.icon==='tech'?(owned?item:undefined):bestOwned(center,series.get(item.id))
  const value=best?priced(best,center.shop).cost:0
  const credit=Math.min(item.cost,value)
  const price=upgradeCost(item.cost,credit)
  return {owned,active:activeItem(center,area,item),best,credit,price,
    missing:owned?0:Math.max(0,item.level-(center.avatarLevel??1)),
    short:Math.max(0,price-center.coins)}
}

// Presentation order is independent of upgrade order and saved ownership.
export const defaultShop={
  techPricing:2,avatarLevels:1,
  featured:{},
  order:families.map(f=>f.key),
  items:Object.fromEntries(catalog.filter(p=>p.cost).map(({id,cost,level})=>[id,{cost,level}])),
}
export const minimumShopLevel=item=>item.icon==='tech'&&item.level>=11?11:1
// Only reprice old defaults. A coach can still intentionally set the
// original price after the split, including on an archived draft.
function currentRule(value,item){
  const rule=value?.items?.[item.id]
  if(!rule)return
  // Published area levels predate avatar unlocks. Keep stricter coach rules.
  const level=Math.max(rule.level,value.avatarLevels===1?minimumShopLevel(item):item.level)
  const cost=item.icon==='tech'&&value.techPricing!==2&&rule.cost===originalSuitPrices[item.id]?item.cost:rule.cost
  return {level,cost}
}
export function shopConfig(value){
  if(!Array.isArray(value?.order))return defaultShop
  if(value.avatarLevels===1&&value.techPricing===2&&value.order.includes('tech')&&value.items?.['tech-valor-pink'])return value
  const order=[...value.order]
  if(!order.includes('tech'))order.splice(order.indexOf('suit')+1,0,'tech')
  const items={...value.items}
  for(const item of catalog)if(item.cost)items[item.id]=currentRule(value,item)??defaultShop.items[item.id]
  return {...value,techPricing:2,avatarLevels:1,order,items}
}
export function shopError(value){
  const {order,items,featured}=value||{}
  if(!featured||typeof featured!=='object'||Array.isArray(featured)||
    Object.entries(featured).some(([key,id])=>series.get(id)?.key!==key))return 'Välj en modell som hör till utrustningen.'
  if(!Array.isArray(order)||order.length!==families.length||!families.every(f=>order.includes(f.key))||
    !items||Object.keys(items).length!==Object.keys(defaultShop.items).length)return 'Kontrollera sortimentet.'
  for(const family of families){
    let previous
    for(const entry of family.items){
      if(!entry.cost)continue
      const item=items[entry.id]
      if(!item||Object.keys(item).length!==2||!Number.isInteger(item.cost)||item.cost<1||item.cost>9999||
        !Number.isInteger(item.level)||item.level<1||item.level>50)return entry.name+' behöver ett pris på 1–9 999 mynt och en nivå mellan 1 och 50.'
      if(item.level<minimumShopLevel(entry))return entry.name+' kräver minst avatarnivå 11 (Klubbnivå).'
      if(family.key!=='tech'&&previous&&(item.cost<=previous.cost||item.level<previous.level))
        return entry.name+' behöver ett högre pris och minst samma nivå som föregående modell.'
      previous=item
    }
  }
  return ''
}
export function priced(item,shop){
  const rule=currentRule(shop?.value,item)
  return rule&&item.cost?{...item,cost:rule.cost,level:rule.level}:item
}
export const selection=(area,shop)=>shopConfig(shop?.value).order
  .map(key=>families.find(f=>f.key===key)).filter(f=>f?.area===area)
