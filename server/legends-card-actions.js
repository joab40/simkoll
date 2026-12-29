import { coachPlan } from '../shared/legends-coach-plan.js'
import { tenths } from '../shared/legends-learning.js'
import { coachAdvice } from '../shared/legends-forecast.js'
import { gymConfig } from '../shared/legends-gym.js'
import { playerCategory } from '../shared/legends-player.js'
import { coinsPerEnergy,snacks,snackTarget,snackWait } from '../shared/legends-snacks.js'
import { pooled,trainingAction,trainingView } from '../shared/legends-training.js'

const snackEnergy=5

// Keep the full recommendation on the server. A tap repeats this projection
// against the current wallet and can only accept the displayed price.
export function cardOffer({wallet,development},progress,model,studio,levels,day){
  if(!wallet)return null
  const {revision,state}=wallet
  const feed=state.snackDay>=day?0:snackEnergy
  const quick={day,revision,feed}
  const gym=gymConfig(studio?.gym?.value)
  if(!gym.progression.simulation)return {quick,wallet}
  const context={...wallet,gym,levels,special:studio?.special?.value,
    raceClass:playerCategory(model),favoriteStroke:model.favoriteStroke}
  const now=Date.now()
  const {center}=trainingAction(context,{action:'center'},now)
  quick.coach={half:null,all:null}
  const training={}
  for(const size of ['half','all']){
    const budget=size==='all'?center.energy:Math.floor(center.energy/2)
    if(!budget&&size==='half')continue
    const {focus,stroke,lead,first,goal,practice}=coachAdvice({center,model,budget,progress:{now:progress,levels,data:development},
      records:studio?.records?.value})
    // Expose only the game hint. A conversation is local and never uses this
    // data as a model prompt. Prefer the drill from the short press.
    if(!quick.hint&&(first||size==='all')){
      const {part,mode,label,saved}=first||practice
      quick.hint={stroke,part,mode,label,saved,kind:goal?.kind,distance:goal?.distance,pool:goal?.pool}
    }
    if(!budget)continue
    const input={budget,focus,stroke,lead}
    const plan=coachPlan(center,input)
    if(!plan?.energy)continue
    const lessonBonus=tenths(plan.lines.reduce((sum,row)=>sum+(row.lessonBonus||0),0))
    quick.coach[size]={energy:plan.energy,gainz:plan.gainz,...(lessonBonus&&{lessonBonus})}
    training[size]={...input,action:'coach-train',revision,quote:plan.quote}
  }
  return {quick,wallet,context,now,training}
}

export function acceptCardOffer(offer,body){
  const {quick,wallet,context,training,now}=offer||{}
  const {action,revision,day,energy,gainz,size}=body
  const feed=action==='card-feed'
  const price=(size==='half'||size==='all')&&quick?.coach?.[size]
  if(!quick||revision!==quick.revision||day!==quick.day||!energy||
    (feed?energy!==quick.feed:action!=='card-train'||energy!==price?.energy||gainz!==price.gainz))
    throw Object.assign(new Error('Kortet har ändrats. Kontrollera det nya saldot och försök igen.'),{status:409})
  const {state}=wallet
  const next=feed?{...state,snackDay:quick.day,reserve:{shared:pooled(state.reserve)+quick.feed}}:
    trainingAction(context,training[size],now).next
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return next
}

export function cardResult({action,size},before,after){
  if(action==='card-feed')return {action,energy:before.offer.quick.feed}
  const old=before.state.levelRewards,awards=after.state.levelRewards
  const {energy,lessonBonus}=before.offer.quick.coach[size]
  return {action,energy,...(lessonBonus&&{lessonBonus}),
    gainz:after.progress.gainz-before.progress.gainz,xp:after.progress.xp-before.progress.xp,
    ...(after.progress.level>before.progress.level&&{level:after.progress.level}),
    coins:(awards?.coins||0)-(old?.coins||0),bonusEnergy:(awards?.energy||0)-(old?.energy||0)}
}
export function machineOffer(offer,now){
  if(!offer)throw Object.assign(new Error('Kunde inte kontrollera saldot. Öppna automaten igen.'),{status:503})
  const {quick,wallet}=offer
  const {state,week,points,revision}=wallet
  const {energy,coins}=trainingView(state,week,points,revision)
  const refill=Math.max(0,snackTarget-energy)
  const price=refill*coinsPerEnergy
  const nextPurchase=(state.machine?.at??0)+snackWait
  const reason=!refill?'full':quick.feed?'apple':nextPurchase>now?'wait':coins<price?'coins':null
  return {day:quick.day,revision,energy,coins,refill,price,reason,apple:quick.feed,
    ...(nextPurchase>now&&{nextPurchase})}
}

export function acceptSnack(offer,body,now){
  const quote=machineOffer(offer,now)
  if(body.action==='snack-apple'&&quote.reason==='apple'){
    const next=acceptCardOffer(offer,{...body,action:'card-feed'})
    return {next,receipt:{item:'apple',price:0,energy:quote.apple}}
  }
  const {item,price,energy,day,revision}=body
  if(body.action!=='snack-buy'||quote.reason||typeof item!=='string'||!Object.hasOwn(snacks,item)||
    day!==quote.day||revision!==quote.revision||price!==quote.price||energy!==quote.refill)
    throw Object.assign(new Error('Kontrollera aktuellt saldo och pris i automaten.'),{status:409})
  const {state}=offer.wallet
  const next={...state,shopVersion:2,cost:(state.cost||0)+price,reserve:{shared:pooled(state.reserve)+energy},
    machine:{day,at:now,item,price,energy}}
  if(state.round)next.round={...state.round,beforeGrant:state.round.beforeGrant??revision}
  return {next,receipt:{item,price,energy}}
}
