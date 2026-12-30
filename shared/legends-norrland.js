// Short-course relay references supplied for the beta, mostly 2025–26,
// with some 2024 results. Each cell is mss + provenance. Missing ≠ zero.
export const sources={S:'Simmad lagkapptid',B:'Beräknad från individuella resultat',E:'Grovt estimerad tid'}
export const cupClasses={Dam:'Tjejer',Herr:'Killar',Mixed:'Mixed'}
export const cupEvents={freestyle:'Frisim',medley:'Medley'}
export const medals=['Brons','Silver','Guld','Elit','Legends']
const clubs=[
  ['sss','Sundsvalls SS','413S','450S','339S','359S','356E','436S'],
  ['njurunda','Njurunda SS','400S','428S','406S','429S','403E','427S'],
  ['umea','Umeå SS','404S','430S','342S','402S','353E','416E'],
  ['lulea','Luleå SS','412S','451S','344S','402S','358E','447S'],
  ['agir','SK Ägir','420E','441S','345S','419S','402E','438S'],
  ['skelleftea','Skellefteå SK','424B','455B','410E','453E','417E','454E'],
  ['ornskoldsvik','Örnsköldsviks ASS','425B','450E','409S','440E','412S','445E'],
  ['burea','Bureå SS','425B','505B'],
  ['harnosand','Härnösands SS','437S','531S','509S',null,'411S','457S'],
  ['dorotea','Dorotea IF','438E','510E'],
  ['iksu','IKSU','503B','515B'],
  ['pitea','Piteå Sim','509E','545E','440E','510E','455E','530E'],
  ['solleftea','Sollefteå ASS','510E','550E',null,null,'425B','451B'],
  ['matfors','Matfors SS','515E','555E'],
  ['timra','Timrå SK','525E','540E'],
  ['boden','Bodens SF','555E','640E','453B','520B','524E','600E'],
  ['hoga','Höga Kustens SS','600E','640E'],
]
export function ghosts(category,stroke){
  if(!Object.hasOwn(cupClasses,category)||!Object.hasOwn(cupEvents,stroke))return []
  const column=Object.keys(cupClasses).indexOf(category)*2+Object.keys(cupEvents).indexOf(stroke)
  return clubs.flatMap(([id,name,...cells],index)=>{
    const cell=cells[column]
    return cell?[{id,name,index,total:Number(cell[0])*6000+Number(cell.slice(1,3))*100,source:cell[3]}]:[]
  }).sort((a,b)=>a.total-b.total)
}

// Spread five rounds across the field. Equal times share a rank.
export function cupPath(field){
  const targets=field.filter((g,i)=>!i||g.total!==field[i-1].total).reverse()
  return medals.map((medal,i)=>({...targets[Math.round(i*(targets.length-1)/(medals.length-1))],medal}))
}
