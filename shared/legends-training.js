import { earnedXp } from './legends-experience.js'
import { levelAt, levelRules } from './legends-levels.js'
import { raceCredit,recordGainz } from './legends-history.js'
import { addStroke,poolKicks,specialAction,specialRules,strokeReceipt,strokes,trainStroke } from './legends-special.js'
import { lessonPasses,useLesson } from './legends-learning.js'
import { raceRates,raceWeek,settleRace,socialAward,socialTerms } from './legends-competition.js'
import { planningMonday,planningAddDays } from './weekly-planning.js'
import { recordDrill, separateStartClocks } from './legends-practice.js'
import { stations, stationFor, tiers, product, priced, availability, settleShop } from './legends-shop.js'
import { renewSuit, replacementPrice, suitCondition } from './legends-tech-suits.js'
import { isDrill, drills, academyResult, validDrill } from './legends-academy.js'
import { angleScale } from './legends-entry.js'
import { favoriteStrokes,shopCapPrints } from './legends-player.js'
import { simulateTraining } from './legends-coach-plan.js'
import { gymDay,strengthClass,strengthProgress,strengthen,gymTotal,pullupEndurance,pushupEndurance } from './legends-strength.js'
import { defaultGym, gymRules, gymWindow, gymPeriod, recordGym } from './legends-gym.js'
import { exchangeRecord,scoreExchange } from './legends-exchange.js'
import { turnRecord, turnRules, validTurn } from './legends-turn.js'
import { rhythmRecord, breakoutRules, finishRules, rhythmScore, validRhythm } from './legends-rhythm.js'
import { addHuntStar,huntView,recordBreakout,scoreHunt } from './legends-hunt.js'
export { stations, stationFor, tiers, equipmentName } from './legends-shop.js'

export const exercises = {
  turn: { title:'Vändningar', skill:'Vändningar', tap:'Vänd', count:6, period:2450, target:.88, window:.11,
    guide:'Tryck när simmaren når den gröna zonen vid väggen. Växla mellan höger och vänster vägg.' },
  squat: { title:'Knäböj', skill:'Benstyrka', tap:'Böj', count:5, period:2800, target:.55, window:.17 },
  deadlift: { title:'Marklyft', skill:'Markstyrka', tap:'Lyft', count:5, period:3000, target:.61, window:.16 },
  bench: { title:'Bänkpress', skill:'Pressstyrka', tap:'Pressa', count:5, period:2700, target:.68, window:.16 },
  pullup: { title:'Chins', skill:'Dragstyrka', tap:'Dra', count:5, period:3000, target:.58, window:.16 },
  rope: { title:'Hopprep', skill:'Spänst', tap:'Hoppa', count:10, period:1520, target:.72, window:.17,
    guide:'Tryck precis innan repet når fötterna. Sikta på grönt en gång per varv.' },
  jump: { title:'Upphopp', skill:'Explosivitet', tap:'Hoppa', count:7, period:2100, target:.65, window:.13,
    guide:'Tryck när markören träffar grönt för att hoppa över hindret.' },
  core: { title:'Bålbalans', skill:'Bålstyrka', tap:'Balansera', count:7, period:2150, target:.5, window:.13,
    guide:'Tryck när balansbrädan är vågrät och markören står i mitten.' },
  pushup: { title:'Armhävningar', skill:'Pressuthållighet', tap:'Pressa', count:6, period:2200, target:.6, window:.14,
    guide:'Tryck i det gröna fältet när bröstet är som närmast mattan.' },
  crunch: { title:'Mage · core', skill:'Bålkontroll', tap:'Spänn', count:8, period:1900, target:.55, window:.15,
    guide:'Tryck i grönt när axlarna är som högst i varje crunch.' },
  handstand: { title:'Handstående', skill:'Kroppslinje', tap:'Balansera', count:6, period:2400, target:.5, window:.12,
    guide:'Tryck i grönt när fötterna är rakt ovanför händerna.' },
}

export function roundRules(mode,tier,extraId,set) {
  const exercise=exercises[mode], kit=tiers[tier], extra=product(extraId)
  const hold=stationFor(mode).id==='strength'
  const value=effect=>extra?.mode===mode && extra.effect===effect ? extra.value : 0
  const speed=kit.speed*(1-value('control')/100)
  const window=exercise.window*(1+value('precision')/100)
  const rules={ ...exercise, hold, speed, period:Math.round(exercise.period/speed),
    window, target:Math.min(exercise.target,1-window),
    shields:value('shield'), bonus:kit.bonus+value('boost'),
    guide:hold ? 'Håll in knappen och släpp i det gröna fältet. En repetition per varv.' : exercise.guide }
  return set&&(hold||mode==='pushup'&&set.pb)?gymRules(rules,mode,set):rules
}
export function shotPoints(rules, ms, i=0) {
  if (ms===null) return 0
  const gap=Math.abs(ms/gymPeriod(rules,i)-rules.target)
  const window=gymWindow(rules,i)
  return gap>window ? 0 : Math.round(100-50*gap/window)
}
// A shield converts an attempted miss into a minimum hit. It cannot play for you.
export function scoreMoves(rules,moves) {
  let saves=0
  const scores=moves.map((ms,i)=>{
    const points=shotPoints(rules.steps?.[i]??rules,ms,i)
    if(ms===null || points || saves>=rules.shields)return points
    saves++
    return 50
  })
  return {scores,saves,hits:scores.filter(Boolean).length,score:scores.reduce((a,b)=>a+b,0)}
}
function check(ok,message,status=400) {
  if (!ok) throw Object.assign(new Error(message),{status})
}
// Round the combined goal completion once, then apportion the integer
// credit by largest remainder. Three completed goals yield 100, never 99.
export function weeklyBudget(areas) {
  const active=stations.filter(({id})=>areas[id].target>0&&!areas[id].rest)
  const shares=active.map(({id})=>{
    const {target,done}=areas[id]
    return {id,value:100*Math.min(1,done/target)/active.length}
  })
  const sum=shares.reduce((a,s)=>a+s.value,0)
  const credit=Object.fromEntries(stations.map(({id})=>[id,0]))
  let left=Math.round(sum)
  for(const {id,value} of shares){
    credit[id]=Math.floor(value)
    left-=credit[id]
  }
  const fraction=s=>s.value-Math.floor(s.value)
  for(const s of shares.sort((a,b)=>fraction(b)-fraction(a)).slice(0,left))credit[s.id]++
  return credit
}

// Old saves carry separate amounts per station. Collapse them exactly once
// on the next write, including a round already in progress at the cutover.
export const pooled=values=>Object.values(values||{}).reduce((sum,n)=>sum+n,0)
export const earnedTotal=week=>stations.reduce((sum,{id})=>sum+week[id].earned,0)

const limits=[0,5,25,100]
export const roundLimits=energy=>limits.filter(n=>n===0||n===100||n<energy)

export function trainingView(state,week,points,revision,shop,training=0,levels) {
  state=settleShop(state,revision)
  const owned=state.owned||[]
  const reserve=pooled(state.reserve),earned=earnedTotal(week)
  const energy=reserve+Math.max(0,earned-pooled(state.spent))
  const gifts=state.giftCoins||0
  // A round start may load only this week. Keep the last complete avatar
  // progress in the client until the round ends and lifetime XP is available.
  const avatar={}
  if(training!==null){
    avatar.avatarXp=earnedXp(state,training)
    avatar.avatarLevels=levelRules(levels)
    avatar.avatarLevel=levelAt(avatar.avatarXp,avatar.avatarLevels).level
  }
  return { ...avatar,revision, ...raceCredit(state), ...(state.special&&{special:state.special}),...(state.strokeGoals&&{strokeGoals:state.strokeGoals}), ...(shop&&{shop}), week:state.week, areas:week, energy, reserve, earned, gearBonus:state.gearBonus||0,
    ...lessonPasses(state.techniqueMemory),
    ...(state.techStats&&{techStats:state.techStats}),
    ...(state.poolKickGainz!=null&&{poolKickGainz:state.poolKickGainz}),...(state.ambition&&{ambition:state.ambition}),
    ...(state.levelRewards&&{levelRewards:state.levelRewards}),
    owned, coins:Math.max(0,points+gifts+(state.levelRewards?.coins||0)+(state.prizeCoins||0)-(state.cost||0)), points, gifts,
    ...(state.prizeCoins && {prizeCoins:state.prizeCoins}),
    ...(state.energyBonus && {energyBonus:state.energyBonus}),
    ...(state.giftEnergy && {giftEnergy:state.giftEnergy}),
    ...(state.shopRefund && {shopRefund:state.shopRefund}),
    ...(state.strength&&{strength:state.strength}),
    bests:state.bests||{}, gainz:state.gainz||{}, records:state.records||{}, kits:state.kits||{}, extras:state.extras||{} }
}

// Only send the balances needed on the player's home screen. Lifetime points
// and coach grants stay separate so a purchase cannot hide a new reward.
export function homeBalances(center) {
  const {points,coins,energy,earned,reserve,gifts}=center
  return {points,coins,energy,earned,reserve,gifts,...(center.levelRewards&&{levelRewards:center.levelRewards}),...(center.prizeCoins && {prizeCoins:center.prizeCoins}),...(center.giftEnergy && {giftEnergy:center.giftEnergy}),
    ...(center.energyBonus&&{welcomeEnergy:center.energyBonus.welcome,dailyEnergy:center.energyBonus.daily,weeklyEnergy:center.energyBonus.weekly}),
    ...(center.energyBonus?.day&&{energyDay:center.energyBonus.day,energyToday:center.energyBonus.today}),
    ...(center.shopRefund && {shopRefund:center.shopRefund})}
}

// A timed sprint and its optional start workout are saved in one revision.
// An interrupted or superseded workout can still keep the swimmer's time.
export function sprintTraining({state,week,points,revision},attempt,now){
  const round=state.specialRound
  if(!round?.sprint||round.id!==attempt.id||round.stroke!==attempt.stroke)return {next:state}
  const view=trainingView(state,week,points,revision)
  const elapsed=now-round.start
  const charge=elapsed>=1400&&elapsed<7200000&&view.energy>=round.price.energy
  const next=charge?trainStroke(state,view,round.price,round.stroke,'start',now,'sprint'):{...state}
  delete next.specialRound
  const result={id:round.id,part:'start',...(charge?strokeReceipt(state,round.stroke,round.price,'start'):{stroke:round.stroke,skipped:true})}
  next.specialReceipt=result
  return {next,center:trainingView(next,week,points,revision+1),result}
}

// The exercise team swims four lengths, but the player earns credit only
// for their own opening leg. Reuse the normal special-round retry receipt.
function practiceRelay(state,view,body,now,newId,day,tour,ledger,prices){
  if(body.action==='special-start'){
    check(strokes.includes(body.stroke),'Välj ett simsätt.')
    const specialRound={id:newId,part:'relay',start:now,stroke:body.stroke,terms:socialTerms('relay',day,tour),
      rates:raceRates(view.favoriteStroke,prices)}
    return {next:{...state,specialRound},roundId:newId}
  }
  const {specialRound:round,...rest}=state
  const {moves}=body
  check(round.id===body.roundId,'Lagkappen är inte aktiv längre.',409)
  check(Array.isArray(moves)&&moves.length===4&&moves.every(ms=>Number.isInteger(ms)&&ms>=0&&ms<=1000),'Kontrollera växlingarna.')
  check(now-round.start>=6000&&now-round.start<7200000,'Kontrollera lagkappens tid.')
  const award=socialAward(round.terms||socialTerms('relay',gymDay(round.start),tour),
    {stroke:round.stroke,distance:25},ledger,state.socialStarts)
  const result={id:round.id,...award,part:'relay',hits:moves.filter(v=>Math.abs(v-500)<=100).length}
  const next=settleRace(rest,view,award,25,round.rates,result)
  return {next:{...next,specialReceipt:result},result}
}

// Same transitions for the local coach demo and the server. No balances, rewards,
// identity, points or unlocked items are read from the browser request.
export function trainingAction({state,week,points,revision,shop,training=0,special,gym=defaultGym,levels,raceClass,favoriteStroke,tour,ledger,raceDay,technique,turnLevel,underLevel,huntGroup},body,now=Date.now(),newId) {
  const day=gymDay(now),monday=planningMonday(day)
  const prices=specialRules(special)
  function project(snapshot,rev,favorite=favoriteStroke){
    const center=trainingView(snapshot,week,points,rev,shop,training,levels)
    const used=snapshot.favoriteChanges?.week===monday?snapshot.favoriteChanges.count:0
    return {...center,gymDay:day,gymProfile:strengthClass(raceClass),gym,specialPrices:prices,
      hunt:huntView(snapshot,day),huntCaps:snapshot.huntCaps??[],lastBreakouts:snapshot.lastBreakouts,
      ...(snapshot.round?.entry&&{startEntry:snapshot.round.entry}),
      ...(snapshot.round?.mode==='pullup'&&snapshot.round.gym?.endurance&&{pullupEndurance:snapshot.round.gym.endurance}),
      pushupEndurance:pushupEndurance(center,gym,levels),
      ...(snapshot.round?.gym?.capacity&&{liftCapacity:snapshot.round.gym.capacity}),
      ...(ledger&&{raceWeek:raceWeek(ledger,raceDay||day,tour,snapshot.socialStarts)}),
      favoriteStroke:favorite,strokeRemainders:snapshot.strokeRemainders,
      favoriteStatus:{used,left:Math.max(0,prices.favorite.changes-used),reset:planningAddDays(monday,7)}}
  }
  state=separateStartClocks(settleShop(state,revision))
  const view=project(state,revision)
  if (body.action==='center') return {center:view}
  if (body.action==='round-end' && body.roundId && body.roundId===state.last?.id)
    return {center:view, result:state.last}
  if (body.action==='special-end' && body.roundId && body.roundId===state.specialReceipt?.id)
    return {center:view,result:state.specialReceipt}
  if(['special-goal','special-direction','special-start','special-end'].includes(body.action)){
    check(body.revision===revision || (body.action==='special-end'&&body.roundId&&body.roundId===state.specialRound?.id),
      'Spelet har uppdaterats. Hämta dina framsteg igen.',409)
    const relay=body.action==='special-start'?body.part==='relay':body.action==='special-end'&&state.specialRound?.part==='relay'
    const result=relay?practiceRelay(state,view,body,now,newId,raceDay||day,tour,ledger,prices):
      specialAction(state,view,body,now,newId,special)
    return {...result,center:project(result.next,revision+1)}
  }
  const creditedRound = body.action==='round-end' && state.round?.id===body.roundId &&
    Number.isInteger(body.revision) && body.revision===state.round?.beforeGrant
  check(body.revision===revision || creditedRound,'Spelet har uppdaterats. Hämta dina framsteg igen.',409)
  if(body.action==='special-change'){
    check(favoriteStrokes.includes(body.stroke)&&body.stroke!==favoriteStroke,'Välj ett nytt specialsimsätt.')
    check(!favoriteStroke||view.favoriteStatus.left>0,prices.favorite.changes?'Du har använt veckans byten.':'Din tränare har stängt av egna byten.',409)
    const next={...state,favoriteChanges:{week:monday,count:view.favoriteStatus.used+Number(!!favoriteStroke)}}
    return {next,center:project(next,revision+1,body.stroke)}
  }
  if(body.action==='coach-train'){
    const {next,plan}=simulateTraining(state,view,body,now)
    return {next,center:project(next,revision+1),plan}
  }
  const next={...state}
  let roundId, result
  if (body.action==='gear' || body.action==='equip') {
    // Older clients buy station kits with mode + tier. Both routes use the
    // same catalog, avatar level requirements and server-calculated balance.
    let item=product(body.product)
    if (body.product===undefined && body.action==='gear' && Number.isInteger(body.tier)) {
      const area=stationFor(body.mode)
      if(area)item=product(area.id+'-'+body.tier)
    }
    check(item,'Välj utrustning i Simbutiken.')
    if(body.capPrint!==undefined)check(item.icon==='cap' && shopCapPrints.includes(body.capPrint) &&
      !body.remove && Number.isInteger(body.wearRevision),'Välj ett giltigt mössmotiv.')
    item=priced(item,shop)
    const {owned,missing,short,active,price}=availability(view,item)
    const tech=item.icon==='tech'
    if(body.renew!==undefined){
      check(body.renew===true&&body.action==='gear'&&item.icon==='tech'&&owned&&!body.remove&&
        !suitCondition(state,item.id).left,'Du kan ersätta en utsliten techdräkt som du äger.')
      const renewal=replacementPrice(item)
      check((body.shopRevision??0)===(shop?.revision??0)&&body.quotedPrice===renewal,'Kontrollera priset i butiken igen.',409)
      check(view.coins>=renewal,'Du har inte tillräckligt med spelmynt.')
      next.cost=(state.cost||0)+renewal
      next.shopVersion=2
      next.techStats=renewSuit(state,item.id)
    }else if (body.action==='gear') {
      check((body.shopRevision??0)===(shop?.revision??0)&&(!shop||body.quotedPrice===price),'Butiken har uppdaterats. Hämta sortimentet igen.',409)
      check(!owned,'Du äger redan utrustningen.')
      check(!missing,'Du behöver avatarnivå '+item.level+' för att köpa '+item.name+'.')
      check(!short,'Du har inte tillräckligt med spelmynt.')
      check(body.quotedPrice===undefined||body.quotedPrice===price,'Priset har ändrats. Hämta shoppen igen.',409)
      next.shopVersion=2
      next.cost=(state.cost||0)+price
      next.owned=[...view.owned,item.id]
    } else {
      check(owned,'Välj utrustning som du äger.')
      if(tech)check(Number.isInteger(body.wearRevision),'Öppna Simbutiken igen för att välja tävlingsdräkt.',409)
      else if(body.remove)check(item.mode && active,'Tillbehöret används inte.')
    }
    if(item.mode){
      next.extras={...view.extras,[item.mode]:item.id}
      if(body.action==='equip' && body.remove)delete next.extras[item.mode]
    }else if(!tech)next.kits={...view.kits,[item.station]:item.tier}
  } else if (body.action==='round-start') {
    const {mode,tier}=body
    const area=stationFor(mode)
    check(area && Number.isInteger(tier) && tier>=0 && tier<tiers.length,'Välj övning och utrustning.')
    check(!tier||view.owned.includes(area.id+'-'+tier),'Välj utrustning som du äger.')
    const limit=body.limit??100
    check(limits.includes(limit),'Välj hur mycket energi du vill använda.')
    const extra=view.extras[mode]
    check(!extra || (view.owned.includes(extra) && product(extra)?.mode===mode),'Kontrollera ditt tillbehör.')
    roundId=newId
    next.round={id:roundId,mode,tier,extra,start:now,energy:Math.min(limit,view.energy)}
    if(mode==='launch'||mode==='fifteen'){
      const {target,zone}=angleScale(false,technique?.freestyle)
      next.round.entry={target,zone}
    }
    if(body.exchange!==undefined){
      const {stroke,calm,guide}=body.exchange||{}
      check(mode==='launch'&&strokes.includes(stroke)&&typeof calm==='boolean'&&typeof guide==='boolean'&&
        (limit===0||limit===5),'Kontrollera växling, tempo och energi.')
      next.round.exchange={stroke,calm,guide}
    }
    if(body.turn!==undefined){
      check(mode==='turn'&&strokes.includes(body.turn?.stroke)&&typeof body.turn.calm==='boolean'&&
        (limit===0||limit===5),'Kontrollera simsätt, tempo och energi för 3D-vändningen.')
      next.round.turn={stroke:body.turn.stroke,calm:body.turn.calm}
    }
    if(body.breakout!==undefined||body.finish!==undefined){
      const kind=body.finish!==undefined?'finish':'breakout'
      const options=body[kind]
      check(mode==='fifteen'&&!(body.finish!==undefined&&body.breakout!==undefined)&&
        strokes.includes(options?.stroke)&&typeof options.calm==='boolean'&&
        (limit===0||limit===5),'Kontrollera simsätt, tempo och energi för 3D-övningen.')
      next.round[kind]={stroke:options.stroke,calm:options.calm}
      if(options.week!==undefined){
        check(kind==='breakout'&&limit===0,'Teknikjakten spelas utan energi.')
        check(options.week===view.hunt.week&&options.stroke===view.hunt.stroke,
          'Veckans teknikjakt har ändrats. Hämta den nya utmaningen.',409)
        next.round.hunt={week:view.hunt.week,group:huntGroup??null}
      }
    }
    if(mode==='pushup'&&body.gym!==undefined){
      check(body.gym?.pb===true&&body.gym.kg===0&&body.squat===undefined,'Välj PB i armhävningar utan vikt.')
      next.round.gym={kg:0,pb:true,endurance:view.pushupEndurance}
      next.round.energy=0
    }else if(body.gym!==undefined||body.squat!==undefined){
      const legacy=body.squat!==undefined
      const set=legacy?body.squat:body.gym
      check(area.id==='strength'&&(!legacy||(mode==='squat'&&body.gym===undefined))&&typeof set?.pb==='boolean','Välj en upplåst vikt i gymmet.')
      const progress=strengthProgress(mode,view,gym)
      check(progress.loads.some(row=>row.kg===set.kg),'Välj en upplåst vikt i gymmet.')
      // Store only the approved load and timing, including for old clients.
      next.round[legacy?'squat':'gym']={kg:set.kg,pb:set.pb,window:gym[mode].window}
      if(!legacy&&set.kg>0)next.round.gym.capacity=progress.capacity
      if(mode==='pullup'&&set.pb&&set.kg===0){
        next.round.gym.endurance=pullupEndurance(view.levelRewards?.through??1,progress.points,gym,levels)
      }
      if(set.pb)next.round.energy=0
    }
    if(area.id==='strength'&&next.round.energy){
      next.round.training={row:gym[mode],progression:gym.progression,profile:view.gymProfile}
    }
  } else {
    const round=state.round
    check(body.action==='round-end' && round && round.id===body.roundId,'Omgången är inte längre aktiv.',409)
    const {mode,tier}=round
    const ms=body.moves
    const set=round.gym||round.squat
    let rules, outcome
    if(round.exchange){
      outcome=scoreExchange(round,ms,now-round.start)
      check(outcome,'Kontrollera växlingstiden och försök igen.')
      rules={count:1,bonus:tiers[tier].bonus}
    }else if(round.turn){
      rules=turnRules(roundRules('turn',tier,round.extra),round.turn.stroke,round.turn.calm)
      check(validTurn(rules,ms,now-round.start),'Kontrollera vändningens tider och försök igen.')
      outcome=scoreMoves(rules,ms)
      const {stroke}=round.turn
      const first=state.practice?.firstTurns
      if(!first?.[stroke]&&Number.isInteger(turnLevel)&&turnLevel>=0&&turnLevel<=100){
        next.practice={...state.practice,firstTurns:{...first,[stroke]:{turnLevel,at:now}}}
      }
    }else if(round.breakout||round.finish){
      // Share sprint training credit, never compare rhythm points with a 15 m time.
      const {stroke,calm}=round.finish||round.breakout
      const rhythm=round.finish?finishRules(stroke,calm):breakoutRules(stroke,calm)
      check(validRhythm(rhythm,ms,now-round.start),'Kontrollera rytmen och försök igen.')
      if(round.hunt){
        check(round.hunt.week===view.hunt.week&&stroke===view.hunt.stroke,
          'En ny teknikvecka har börjat. Hämta nästa utmaning.',409)
        const {hunt,contributes,...score}=scoreHunt(view.hunt,calm,ms)
        next.hunt=hunt
        if(contributes&&huntGroup&&huntGroup===round.hunt.group)
          next.huntTeam=addHuntStar(state.huntTeam,hunt.week,huntGroup)
        result={id:round.id,huntWeek:hunt.week,...score,energy:0,bonus:0,saved:0}
        next.last=result
        delete next.round
        return {next,center:project(next,revision+1),result}
      }
      if(round.breakout)next.lastBreakouts=recordBreakout(state,stroke,calm,ms)
      rules={count:rhythm.targets.length,bonus:tiers[tier].bonus}
      const {score,hits}=rhythmScore(rhythm,ms)
      outcome={score,hits,saves:0}
      const first=state.practice?.firstBreakouts
      if(round.breakout&&!first?.[stroke]&&Number.isInteger(underLevel)&&underLevel>=0&&underLevel<=100){
        next.practice={...state.practice,firstBreakouts:{...first,[stroke]:{underLevel,at:now}}}
      }
    }else if(isDrill(mode)){
      check(validDrill(mode,ms,now-round.start,round.id),'Kontrollera tiderna och starta om övningen.')
      rules={count:drills[mode].count,bonus:tiers[tier].bonus}
      const run=academyResult(mode,view.gainz,ms,round.entry)
      next.practice=recordDrill(state,mode,run,now)
      const best=view.bests[mode]
      const record=!best || (mode==='fifteen'?run.value<best.value:run.value>best.value)
      if(record)next.bests={...view.bests,[mode]:{value:run.value,replay:run.replay}}
      outcome={score:run.value,hits:run.hits,saves:0,run,record,previous:best?.value}
    }else{
      rules=roundRules(mode,tier,round.extra,set)
      // Finish attempts already on screen at deployment on their original clock.
      if(rules.streak&&set.endurance===undefined)rules={...rules,legacyStreak:true,count:30}
      check(Array.isArray(ms) && (rules.streak?ms.length>0&&ms.length<=rules.count:ms.length===rules.count) && ms.every((n,i)=>n===null || (Number.isInteger(n) && n>=0 && n<=gymPeriod(rules,i))),
        'Omgången kunde inte läsas.')
      const duration=ms.reduce((sum,_,i)=>sum+gymPeriod(rules,i),0)
      check(now-round.start>=duration-150,'Omgången är inte klar.')
      outcome=scoreMoves(rules,ms)
      if(rules.streak){
        const miss=outcome.scores.indexOf(0)
        check(miss<0||miss===ms.length-1,'Serien avslutas vid första missen.')
      }
      if(set||mode==='pushup'){
        const {kg,pb}=set||{kg:0,pb:false}
        if(set)outcome[round.gym?'gym':'squat']={kg,pb}
        const {gymHistory,bests,record,previous}=recordGym(state,mode,{kg,pb},rules,outcome,now)
        next.gymHistory=gymHistory
        if(bests){
          next.bests=bests
          const total=gymTotal(bests)
          if(total.kg&&kg>0&&mode!=='pullup')outcome.total={kg:total.kg,previous:gymTotal(view.bests).kg}
        }
        if(pb)Object.assign(outcome,{record,previous})
      }
    }
    const {score,hits}=outcome
    if(set?.pb){
      result={id:round.id,energy:0,bonus:0,saved:0,...outcome}
      next.last=result
      delete next.round
      return {next,center:project(next,revision+1),result}
    }
    // A missed attempt still earns its base Gainz. Skipped repetitions leave
    // the corresponding energy available for another exercise.
    const attempts=ms.filter(n=>n!==null).length
    const available=Math.min(round.energy,view.energy)
    const energy=Math.round(available*attempts/rules.count)
    const bonus=Math.round(available*rules.bonus/100*hits/rules.count)
    const reserve=view.reserve
    const used=Math.min(reserve,energy)
    next.reserve={shared:reserve-used}
    next.spent={shared:pooled(state.spent)+energy-used}
    next.gearBonus=(state.gearBonus||0)+bonus
    next.gainz={...view.gainz,[mode]:(view.gainz[mode]||0)+energy+bonus}
    // Attribute this exercise's existing Gainz to one stroke. Neither the
    // finish drill nor older, undifferentiated 15 m totals are underwater work.
    if(round.breakout&&energy)addStroke(next,round.breakout.stroke,'under',energy+bonus)
    if(energy&&(round.turn||round.breakout)){
      const {stroke}=round.turn||round.breakout
      const lesson=useLesson(next,stroke,round.turn?'turn':'under',energy,round.turn?'turn':'breakout',now)
      if(lesson)outcome.lesson=lesson
    }
    if(mode==='jump')next.poolKickGainz=poolKicks(state)
    if(stationFor(mode).id==='strength'&&energy){
      const snapshot=round.training
      const config=snapshot?{...gym,[mode]:snapshot.row,progression:snapshot.progression}:gym
      const quality=(attempts*.2+(hits-outcome.saves)*.8)/rules.count
      const credit=strengthen({...view,gymProfile:snapshot?.profile||view.gymProfile},mode,config,
        {quality:quality*Math.min(1,available/5)})
      next.strength=credit.strength
      outcome.strength={earned:credit.earned,unlocked:credit.unlocked}
    }
    if(energy+bonus)next.history=recordGainz(state,mode,energy+bonus,bonus)
    const rhythm=round.finish||round.breakout
    if(!isDrill(mode)||rhythm||round.exchange){
      const key=round.exchange?exchangeRecord(round.exchange):
        rhythm?rhythmRecord(round.finish?'finish':'breakout',rhythm.stroke,rhythm.calm):
        round.turn?turnRecord(round.turn.stroke,tier,round.turn.calm):mode+'-'+tier
      next.records={...view.records,[key]:Math.max(score,view.records[key]||0)}
      outcome.record=score>(view.records[key]||0)
    }
    result={id:round.id,energy,bonus,saved:available-energy,...outcome}
    next.last=result
    delete next.round
  }
  return { next, center:project(next,revision+1), roundId, result }
}
