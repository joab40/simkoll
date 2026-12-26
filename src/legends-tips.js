import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'

// Only suggest the paid option when the current wallet covers its price.
// Links open the normal setup screen. The swimmer still chooses how to play.
export function swimmerTips({model,energy,costs,firstStart,firstRelay,duelCount,remaining,dailyRate,showEnergy,advice}){
  const favorite=model.favoriteStroke||'freestyle'
  const tips=[]
  const add=(screen,text,label,options)=>tips.push({screen,text,label,options})
  if(duelCount>0)add('trial','Vi har nytt i kompisduellerna!','Visa dueller',{panel:'challenges'})
  if(energy===0){
    const rest={text:'Min energi är slut. Jag behöver vila lite.',refill:dailyRate}
    if(showEnergy)tips.unshift({...rest,screen:'energy',label:'Så får jag mer energi'})
    else tips.push({...rest,screen:'special',label:'Öva gratis utan Gainz'})
  }
  if(advice)tips.push(advice)
  if(energy===0)add('relay','Vi kan fortfarande tävla och simma lagkapp!','Kör lagkapp gratis')
  if(energy!=null&&energy>0&&costs){
    const {start,trial}=costs
    const beforeTraining=tips.length
    if(firstStart===false&&energy>=start)add('start','Ska vi tajma vår första start?','Träna start · '+start+' energi')
    if(firstRelay===false&&firstStart)add('relay','Redo för vår första lagkapp?','Kör lagkapp gratis')
    if(strokes.includes(favorite)&&energy>=trial)
      add('trial','Jag har '+energy+' energi kvar. Ska vi köra 50\u00a0m '+strokeName(favorite).toLowerCase()+'?','Testlopp · '+trial+' energi')
    if(firstStart!==false&&energy>=start)add('start','Kan vi få till en snabbare start?','Träna start · '+start+' energi')
    if(tips.length===beforeTraining)add('special','Jag har '+energy+' energi kvar. Vi kan öva gratis!','Till specialträningen')
    if(firstRelay!==false)add('relay','Vi kan simma lagkapp med kompisarna!','Kör lagkapp gratis')
  }
  if(remaining>0)add('progress',remaining+' XP kvar till nästa nivå! Ska vi kolla hur det går?','Min utveckling')
  add('records','Vilket personligt rekord ska vi sikta på?','Mina PB')
  return tips
}
