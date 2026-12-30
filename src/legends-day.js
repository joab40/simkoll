import { snacks } from '../shared/legends-snacks.js'
import { formatTrainingTime } from '../shared/swim-times.js'
import { roomTopics } from '../shared/legends-room.js'
import { likesText } from '../shared/legends-favorites.js'
import { strokeName } from '../shared/legends-player.js'
import { cue } from './legends-cues.js'

// Only game events assigned to this player by the server can become memories.
// Free practice uses a known route. No model output is ever an instruction.
export function dayStories(day){
  if(!day)return []
  const stories=[]
  const {cup}=day
  if(cup)stories.push({
    text:'Jag simmade sträcka '+cup.leg+' i Norrlandscupen idag! '+(cup.best?'Nytt lag-PB!':''),
    detail:'4 × 100 m '+strokeName(cup.stroke).toLowerCase()+' · '+formatTrainingTime(cup.total)+
      (cup.gain?' · '+(cup.mine?'Jag':'En lagkamrat')+' fick extra fart av lagkänslan och kapade '+formatTrainingTime(cup.gain)+' s.':''),
    label:'Till Norrlandscupen',drill:{screen:'club',options:{panel:'cup'}},
  })
  const seen=new Set()
  for(const {stroke,part,peer,earnedToday,remaining} of day.lessons||[]){
    if(!earnedToday)continue
    const name=cue(stroke,part)[0].toLowerCase()
    stories.push({text:'Tipset om '+name+(peer?' från '+peer:'')+' gav mig +'+earnedToday.toLocaleString('sv-SE')+' Gainz idag!',
      detail:strokeName(stroke)+' · '+(remaining?remaining+' bonuspass kvar':'Alla tre bonuspass är klara. Jag minns fortfarande knepet!')})
  }
  for(const {peer,heard,said,yesterday} of day.friends||[]){
    if(!heard&&!said)continue
    const when=yesterday?'Igår':'Idag'
    const favorite=heard&&likesText({[heard.key]:heard.value})
    stories.push({
      text:heard?heard.again?'Jag kom ihåg att '+peer+' '+favorite+'!':when+' fick jag veta att '+peer+' '+favorite+'!':
        said.again?peer+' kom ihåg vad jag gillar!':when+' berättade jag för '+peer+' att jag '+likesText({[said.key]:said.value})+'!',
      detail:heard&&said?(said.again?peer+' kom också ihåg att jag ':'Jag berättade också att jag ')+likesText({[said.key]:said.value})+'.':undefined,
    })
  }
  const {conversation}=day
  if(conversation){
    const {peer,yesterday,tip,shared,topic}=conversation
    const story={conversation,text:'Jag hängde med '+peer+(yesterday?' igår!':' i Klubbrummet!')}
    if(tip){
      const {stroke,part}=tip
      const [label,,steps]=cue(stroke,part)
      seen.add(stroke+part)
      story.detail='Jag fick ett tips om '+label.toLowerCase()+' i '+strokeName(stroke).toLowerCase()+'. '+steps.join(' → ')
      story.label='Prova '+label.toLowerCase()+' gratis'
      story.drill={screen:'special',options:{stroke,part,free:true}}
    }else if(shared){
      story.detail='Jag visade mitt knep för '+cue(shared.stroke,shared.part)[0].toLowerCase()+'.'
    }else{
      const {name,pose}=roomTopics[topic]
      story.detail='Vi övade på '+name+' tillsammans!'
      story.pose=pose
    }
    stories.push(story)
  }
  if(day.cupFriend)stories.push({text:'Jag har pratat med '+day.cupFriend+'. Ska vi försöka bilda ett lag ihop?',
    label:'Till Norrlandscupen',drill:{screen:'club',options:{panel:'cup'}}})
  for(const {stroke,part} of day.tips||[]){
    if(seen.has(stroke+part))continue
    seen.add(stroke+part)
    const [label,,steps]=cue(stroke,part)
    stories.push({text:'Jag fick ett tips om '+label.toLowerCase()+' idag!',
      detail:strokeName(stroke)+' · '+steps.join(' → '),label:'Prova '+label.toLowerCase()+' gratis',
      drill:{screen:'special',options:{stroke,part,free:true}}})
  }
  if(day.gesture)stories.push({text:'Nu kan jag min kompis segergest!',pose:day.gesture})
  for(const topic of new Set(day.topics)){
    const {name,pose}=roomTopics[topic]
    stories.push({text:'Jag har lärt mig '+name+' i Klubbrummet!',pose})
  }
  if(day.shared)stories.push({text:'Jag visade mitt knep för '+cue(day.shared.stroke,day.shared.part)[0].toLowerCase()+' i Klubbrummet.'})
  if(day.taught)stories.push({text:'Jag minns det nya du lärde mig idag!'})
  if(day.met)stories.push({text:'Jag spelade tre frågor med en kompis i Simhäng.'})
  if(day.rounds)stories.push({text:day.coach===day.rounds?'Jag tränade med coachen idag!':
    'Jag körde '+day.rounds+' tränings'+(day.rounds===1?'omgång':'omgångar')+' idag.',
    detail:[day.coach&&day.coach+' med coach',day.gainz&&'+'+day.gainz+' Gainz'].filter(Boolean).join(' · ')})
  if(day.races)stories.push({text:'Jag simmade '+day.races+' lopp på Sverigetouren idag!'})
  if(Object.hasOwn(snacks,day.purchase))stories.push({text:snacks[day.purchase].reaction})
  if(day.snack)stories.push({text:'Tack för äpplet! Det knastrade ända bort till startpallen.'})
  if(!stories.length&&day.lessons?.length){
    const {stroke,part,peer,remaining}=day.lessons.find(l=>l.remaining)||day.lessons[0]
    stories.push({text:'Jag minns tipset om '+cue(stroke,part)[0].toLowerCase()+(peer?' från '+peer:'')+'!',
      detail:remaining?'Vi har '+remaining+' bonuspass kvar i det momentet.':'Jag kan fortfarande knepet. Vill du öva igen?'})
  }
  if(!stories.length&&day.friends?.length)stories.push({text:'Jag minns vilka jag har pratat med i Klubbrummet!'})
  return stories
}
