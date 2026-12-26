// The reset follows the Swedish calendar, even when the swimmer travels.
const formatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm'})
export const energyDate=(now=Date.now())=>formatter.format(now)

// Find the first minute of tomorrow. A Stockholm day can be 23 or 25 hours.
let cached
export function nextEnergyTime(now){
  const day=energyDate(now)
  if(cached?.day===day)return cached.time
  let lo=Math.floor(now/60000),hi=lo+25*60
  while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2)
    if(energyDate(mid*60000)===day)lo=mid
    else hi=mid
  }
  cached={day,time:hi*60000}
  return cached.time
}

export function energyCountdown(now){
  const left=nextEnergyTime(now)-now
  const minutes=Math.ceil(left/60000)
  const hours=Math.floor(minutes/60)
  if(left<=60000)return Math.ceil(left/1000)+' s'
  return [hours&&hours+' h',minutes%60&&minutes%60+' min'].filter(Boolean).join(' ')
}
