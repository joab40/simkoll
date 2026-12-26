// Rooms describe where to play. A station still owns equipment and progress,
// so unweighted pullups use one record in all three gyms.
export const venues={
  deck:{name:'Landträning',location:'Simhallen · Till vänster om läktaren',modes:['rope','jump','core']},
  loft:{name:'Lilla gymmet',location:'Simhallen · Ovanför läktaren',modes:['pushup','pullup']},
  outdoor:{name:'Utegymmet',location:'Vid utebassängen',modes:['crunch','handstand','pullup']},
}
export const landModes=Object.values(venues).flatMap(room=>room.modes.filter(id=>id!=='pullup'))
export function venueFor(mode,preferred){
  if(venues[preferred]?.modes?.includes(mode))return preferred
  if(mode==='pullup')return null
  return Object.keys(venues).find(id=>venues[id].modes.includes(mode))??null
}
