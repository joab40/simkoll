import { tapEffect } from './legends-trials.js'

export const hundredths=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')
export const gapText=n=>(n<0?'−':n>0?'+':'±')+hundredths(n)+' s'
export function tapText(move,index){
  if(move==null)return move===null?'Missat tryck':''
  if(!index)return move+' ms efter signalen'
  if(move===0)return 'Precis vid väggen'
  return Math.abs(move)+' ms '+(move<0?'före':'efter')+' väggen'
}

function marks(times){
  let sum=0
  return times.map(t=>sum+=t)
}

// A wall records arrival. The effect of tapping at that wall belongs to
// the following length. The start reaction is already in length one.
export function analyseTrial(row,pb,pool){
  const times=marks(row.times)
  const other=pb&&marks(pb.times)
  const detailed=!!row.moves&&(!pb||!!pb.moves)
  const walls=times.map((time,i)=>({
    index:i+1,kind:i===times.length-1?'finish':'turn',label:(i+1)*pool+' m',
    time,reference:other?.[i],delta:pb?time-other[i]:null,
  }))
  const reaction=row.reactions[0]
  const start={index:0,kind:'start',label:'Startreaktion',time:reaction,
    reference:pb?.reactions[0],delta:pb?reaction-pb.reactions[0]:null}
  const moments=[start]
  for(let i=1;i<times.length;i++){
    if(!detailed)break
    moments.push({index:i,kind:'turn',label:'Vändning '+i*pool+' m',
      delta:pb?tapEffect(row.moves[i],i)-tapEffect(pb.moves[i],i):null})
  }
  if(pb){
    if(detailed||times.length===1){
      // Everything besides the measured reaction and the turn inputs,
      // including game attributes, race pace and equipment.
      const residual=row.total-pb.total-moments.reduce((sum,m)=>sum+m.delta,0)
      moments.push({kind:'rest',label:'Övrig simtid',delta:residual})
    }else{
      // No tap timestamps on KM and earlier races. Do not assign a slower
      // split to a specific turn. The first segment excludes the reaction.
      row.times.forEach((time,i)=>moments.push({index:i,kind:'length',label:i*pool+'–'+(i+1)*pool+' m',
        delta:time-pb.times[i]-(i?0:start.delta)}))
    }
  }
  const taps=(row.moves||[]).map((move,index)=>{
    const reference=pb?.moves?.[index]
    const score=tapEffect(move,index)
    const potential=score-tapEffect(index?0:120,index)
    const difference=reference===undefined?null:score-tapEffect(reference,index)
    return {index,move,reference,potential,difference}
  })
  // Focus on one controllable action. If the PB was faster elsewhere,
  // use the best available improvement from this swimmer's actual inputs.
  const lost=taps.filter(t=>t.difference>0).sort((a,b)=>b.difference-a.difference)[0]
  const opportunity=lost||taps.slice().sort((a,b)=>b.potential-a.potential)[0]
  const focus=opportunity?.potential>0?opportunity:null
  const drill=focus?(focus.index?'turn':'launch'):!row.moves&&start.delta>0?'launch':times.length===1?'fifteen':'glide'
  return {moments,walls,detailed,focus,drill}
}

// One input only. No mutation, rewards, PB submission or new race draw.
export function simulateTap(row,focus){
  const {index,difference,reference}=focus
  const move=difference>0?reference:index?0:120
  const gain=tapEffect(row.moves[index],index)-tapEffect(move,index)
  const moves=[...row.moves],times=[...row.times]
  moves[index]=move
  times[index]-=gain
  return {...row,moves,times,reactions:[row.reactions[0]-(index?0:gain)],total:row.total-gain}
}
