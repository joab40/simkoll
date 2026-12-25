import { levelAt } from '../shared/legends-levels.js'

// A receipt is only a display hint for this career. All balances, spending
// and XP come from the game, never from the browser's last receipt.
export function rewardReceipt(now,balances,goals) {
  return {points:balances.points,gifts:balances.gifts,training:now.training,xp:now.xp,
    ...((goals?.steps||goals?.count)&&{goalCount:goals.count,goalSteps:goals.steps,goalEnergy:goals.energy,goalXp:goals.xp}),
    ...(balances.welcomeEnergy!=null&&{welcomeEnergy:balances.welcomeEnergy,dailyEnergy:balances.dailyEnergy,weeklyEnergy:balances.weeklyEnergy}),
    ...(balances.levelRewards&&{levelThrough:balances.levelRewards.through,levelCoins:balances.levelRewards.coins,levelEnergy:balances.levelRewards.energy}),
    ...(balances.prizeCoins && {prizeCoins:balances.prizeCoins}),
    ...(balances.giftEnergy && {giftEnergy:balances.giftEnergy}),
    ...(balances.shopRefund && {shopRefund:balances.shopRefund})}
}

export function rewardChanges(current,previous,levels) {
  if(previous&&current.levelThrough)previous={levelThrough:1,levelCoins:0,levelEnergy:0,...previous}
  // Receipts saved before Simbutiken have no refund field.
  if(previous && current.welcomeEnergy!=null)previous={welcomeEnergy:0,dailyEnergy:0,weeklyEnergy:0,...previous}
  if(previous && current.shopRefund)previous={shopRefund:0,...previous}
  if(previous && current.prizeCoins)previous={prizeCoins:0,...previous}
  if(previous && current.giftEnergy)previous={giftEnergy:0,...previous}
  if(previous && (current.goalCount||current.goalSteps))previous={goalCount:0,goalSteps:0,goalEnergy:0,goalXp:0,...previous}
  const keys=Object.keys(current)
  if(!previous || keys.some(k=>!Number.isSafeInteger(previous[k]) || previous[k]<0))return null
  const gains=Object.fromEntries(keys.map(k=>[k,Math.max(0,current[k]-previous[k])]))
  return {...gains,levelUp:current.levelThrough?gains.levelThrough>0:levelAt(current.xp,levels).level>levelAt(previous.xp,levels).level}
}
