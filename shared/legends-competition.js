import { planningMonday,planningAddDays } from './weekly-planning.js'
import { recordGainz } from './legends-history.js'
import { addStroke,favoriteRate,poolKicks,recordClass,strokes } from './legends-special.js'

export const distancesByBand={sprint:'50–100 m',middle:'200–400 m',long:'800–1 500 m'}
export const raceBand=meters=>meters<=100?'sprint':meters<=400?'middle':'long'
export const standardFees={
  sprint:{energy:0,gainz:10,xp:6},middle:{energy:0,gainz:15,xp:9},long:{energy:0,gainz:20,xp:12},
}
export const standardCompetition={
  wholeWeek:true,starts:6,bonusLimit:250,
  social:{duel:{gainz:10,xp:6},relay:{gainz:10,xp:6}},
  podium:[15,10,5],
  bonuses:{
    first:{xp:5,coins:5},pb:{xp:15,coins:10},club:{xp:40,coins:50},
    national:{xp:75,coins:100},world:{xp:150,coins:250},
  },
}
export const rewardLabels={first:'Första tid',pb:'Nytt PB',club:'Klubbrekord',national:'Svenskt rekord',world:'Världsrekord'}
export const competitionRules=config=>({...standardCompetition,...config?.competition})
// Older publications have either a single Gainz price or energy per distance.
// Retain the club's rewards but never restore an entry fee.
export const feesFor=season=>Object.fromEntries(Object.keys(standardFees).map(id=>
  [id,{...(season.fees?.[id]||{gainz:season.gainz,xp:season.gainz*.6}),energy:0}]))
export const feeFor=(season,distance)=>feesFor(season)[raceBand(distance)]
const exact=(value,shape)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===Object.keys(shape).length&&Object.keys(shape).every(k=>Object.hasOwn(value,k))
const within=(n,max,min=0)=>Number.isInteger(n)&&n>=min&&n<=max
export function competitionError(r){
  if(!r||!exact({social:standardCompetition.social,...r},standardCompetition)||typeof r.wholeWeek!=='boolean'||!within(r.starts,30)||!within(r.bonusLimit,1000))
    return 'Välj 0–30 belönade lopp och 0–1 000 bonus-XP per vecka.'
  if(Object.hasOwn(r,'social')&&(!exact(r.social,standardCompetition.social)||!Object.values(r.social).every(v=>
    exact(v,standardCompetition.social.duel)&&within(v.gainz,50,1)&&within(v.xp,100))))
    return 'Välj 1–50 Gainz och 0–100 XP för dueller och lagkapper.'
  if(!Array.isArray(r.podium)||r.podium.length!==3||!r.podium.every((v,i)=>within(v,100)&&(!i||v<=r.podium[i-1])))
    return 'Välj 0–100 XP för medaljer i fallande ordning.'
  if(!exact(r.bonuses,standardCompetition.bonuses)||!Object.values(r.bonuses).every(b=>
    exact(b,standardCompetition.bonuses.first)&&within(b.xp,500)&&within(b.coins,500)))
    return 'Ange 0–500 för varje bonus.'
}
export const validFees=fees=>exact(fees,standardFees)&&Object.values(fees).every(f=>
  exact(f,standardFees.sprint)&&within(f.energy,50)&&within(f.gainz,50,1)&&within(f.xp,100))

// Weeks are tied to the Stockholm start date, including Sunday night finishes.
export function raceWeek(ledger,today,config,socialStarts){
  const monday=planningMonday(today)
  const {starts,bonusLimit}=competitionRules(config)
  // Another race may already have finished after midnight in the same week.
  const sunday=planningAddDays(monday,6)
  const rows=Object.values(ledger||{}).flat().filter(a=>a.played>=monday&&a.played<=sunday&&!a.free&&a.gainz>0)
  const used=rows.reduce((n,a)=>n+(a.bonus||0),0)
  const count=rows.length+(socialStarts?.[monday]||0)
  return {monday,count,limit:starts,left:Math.max(0,starts-count),
    bonusLeft:Math.max(0,bonusLimit-used)}
}

export function socialTerms(kind,date,config){
  const {starts,social}=competitionRules(config)
  return {kind,date,starts,...social[kind]}
}

// Use the latest player snapshot at the finish. A leg and a trial can be
// in flight at the same time, even when only one rewarded start remains.
export function socialAward(terms,event,ledger,socialStarts,participated=true){
  const {kind,date,starts,gainz,xp}=terms
  const week=raceWeek(ledger,date,{competition:{starts}},socialStarts)
  const base={kind,stroke:event.stroke,distance:event.distance,played:date,energy:0,coins:0,bonus:0}
  if(!participated||!week.left)return {...base,gainz:0,xp:0,free:participated?'limit':'miss'}
  return {...base,gainz,xp}
}

// Compare against published reference times, never a player-supplied line.
// A player who already crossed a line cannot collect it again on a new PB.
export function raceLines(active,lookup,changes){
  if(!active.raceClass)return {}
  const {category,level}=recordClass(active.raceClass,active.stage)
  const lines={}
  for(const id of ['VR','SR',level]){
    const record=lookup(active.key,category,id,changes)
    if(record)lines[id]=record.total
  }
  return lines
}
export function seniorLimit(sr,qualify){
  return sr&&Math.round(sr*qualify/100)
}
export function confirmRace(active,lookup,changes){
  const terms=active.tour.terms
  terms.lines=raceLines(active,lookup,changes)
  if(active.stage==='junior'&&active.ghost?.total<=seniorLimit(terms.lines.SR,active.tour.qualify)){
    terms.seniorStart=true
    const senior=lookup(active.key,recordClass(active.raceClass).category,'KR',changes)
    if(senior)terms.lines.KR=senior.total
  }
}
const rewardFor=id=>id==='VR'?'world':id==='SR'?'national':'club'
export function competitionAward(placed,terms,previous,participated){
  const {total,place}=placed
  const {fee,remaining,bonusLeft,podium,bonuses,lines={},pbUsed,limited}=terms
  const improved=!previous||total<previous.total
  const record=improved&&['VR','SR','KR','KJR'].find(id=>total<lines[id]&&(!previous||previous.total>=lines[id]))
  const personal=improved&&!pbUsed?(previous?'pb':'first'):null
  const extra=[personal,record&&rewardFor(record)].filter(Boolean)
  const prize=(key,n)=>extra.reduce((sum,id)=>sum+bonuses[id][key],n||0)
  const coins=prize('coins',terms.prizes[place-1]),bonus=prize('xp',podium[place-1])
  const base={stroke:placed.stroke,distance:placed.distance,total,place,...(record&&{record})}
  if(!participated||limited)return {...base,energy:0,gainz:0,xp:0,coins:0,bonus:0,free:limited?'limit':'miss'}
  const paid=Math.min(bonus,bonusLeft)
  return {...base,...fee,energy:0,coins:Math.min(coins,remaining),xp:fee.xp+paid,bonus:paid,
    ...(personal&&{personal}),...(coins>remaining&&{capped:true}),...(paid<bonus&&{xpCapped:true})}
}

export const gainLabels={fifteen:'Fart',glide:'Teknik',launch:'Start',turn:'Vändning',distance:'Uthållighet'}
// Apportion integer Gainz by largest remainder. The stroke ledger mirrors
// the same work, it never creates extra XP or a second set of Gainz.
export function raceGains({kind,distance,gainz},pool){
  if(kind==='relay')return {launch:gainz}
  const weights=distance<=100?[4,3,2,1,0]:distance<=400?[2,3,1,2,2]:[1,2,0,2,5]
  if(pool===distance){weights[1]+=weights[3];weights[3]=0}
  const keys=Object.keys(gainLabels)
  const parts=weights.map((n,i)=>({key:keys[i],n:Math.floor(n*gainz/10),rem:n*gainz%10}))
  const left=gainz-parts.reduce((sum,p)=>sum+p.n,0)
  for(const p of [...parts].sort((a,b)=>b.rem-a.rem).slice(0,left))p.n++
  return Object.fromEntries(parts.filter(p=>p.n).map(p=>[p.key,p.n]))
}

// Capture the same offer for a played or simulated race, even if the club
// publishes new rules while a swimmer is in the water.
export function raceRates(favorite,config){
  return Object.fromEntries(strokes.map(id=>[id,favoriteRate(favorite,id,config)]))
}

export function settleRace(state,view,award,pool,rates,receipt){
  if(award.free||!award.gainz)return state
  const {coins,stroke,xp,gainz,played}=award
  const week=planningMonday(played)
  const old=state.raceCredit
  const weeks={...old?.weeks,[week]:[(old?.weeks[week]?.[0]||0)+xp,(old?.weeks[week]?.[1]||0)+gainz]}
  for(const key of Object.keys(weeks).sort().slice(0,-13))delete weeks[key]
  const next={...state,
    prizeCoins:(state.prizeCoins||0)+coins,gainz:{...view.gainz},special:{...state.special},poolKickGainz:poolKicks(state),
    raceCredit:{xp:(old?.xp||0)+xp,gainz:(old?.gainz||0)+gainz,weeks}}
  // Tour starts already live in the permanent medal ledger. Other races
  // only need a bounded count, no other player's identity or PB.
  if(award.kind){
    next.socialStarts={...state.socialStarts,[week]:(state.socialStarts?.[week]||0)+1}
    for(const key of Object.keys(next.socialStarts).sort().slice(0,-2))delete next.socialStarts[key]
  }
  const styles=stroke==='medley'?['butterfly','backstroke','breaststroke','freestyle']:[stroke]
  const skills={fifteen:'kick',glide:'under',launch:'start',turn:'turn',distance:'timing'}
  let cursor=0,bonus=0
  for(const [mode,n] of Object.entries(raceGains(award,pool))){
    next.history=recordGainz({...next,week},mode,n)
    next.gainz[mode]=(next.gainz[mode]||0)+n
    const part=skills[mode]
    for(let i=0;i<n;i++){
      const id=mode==='launch'?styles[0]:styles[cursor++%styles.length]
      bonus+=addStroke(next,id,part,1,rates?.[id])
    }
  }
  if(bonus&&receipt)receipt.strokeBonus=bonus
  return next
}
