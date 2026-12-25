// Avatar-only weights. Early unlocks fit into one short workout, then space
// them out. Existing swimmers start at the step their leg Gainz have earned.
const unlocks=[0,0,5,15,30,50,80,120,170,230,300,380,470,570,680,800,940,1100,1280,1480,1700,1950,2250,2600,3000]
export const squatLoads=unlocks.map((gainz,i)=>({kg:20+5*i,gainz}))

export function squatProgress(gainz=0){
  const step=squatLoads.findLastIndex(load=>load.gainz<=gainz)
  return {max:squatLoads[step].kg,next:squatLoads[step+1]}
}

export function validSquat(set,gainz){
  return typeof set?.pb==='boolean' && squatLoads.some(load=>load.kg===set.kg && load.gainz<=gainz)
}

export function squatRules(rules,{kg,pb}){
  // Use one standard clock and no equipment saves for every personal best.
  // Normal workouts keep their kit, score and energy rules.
  const window=(pb?.136:rules.window)/(1+(kg-20)/135)
  return {...rules,window,...(pb&&{count:3,period:2800,speed:1,shields:0,bonus:0}),
    guide:pb?'Håll in och släpp i grönt tre gånger i rad. Varje lyft måste sitta.':
      'Håll in för att gå ner. Släpp i grönt för att lyfta. Tyngre vikter kräver bättre tajming.'}
}
