import { curious,describeFact,personalQuestion } from '../shared/legends-curiosity.js'
import { likesText } from '../shared/legends-favorites.js'
import { cue } from '../src/legends-cues.js'
import { strokeName } from '../shared/legends-player.js'
import { strokes,parts } from '../shared/legends-special.js'

const words=text=>' '+text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
const poses={wave:'vinka till publiken',flex:'flexa',cheer:'sträcka armarna i luften'}
const groupQuestion=/kompis|vänner|klubbkamrat|klubbrum|andra avatar|andra simmare|simhäng|vem (?:har du (?:träffat|pratat|hängt|snackat)|träffade)|vilka (?:har du (?:träffat|pratat|hängt|snackat)|känner|träffade)/iu
const otherPeople=/(?:träffat|hängt med|snackat med|pratat med|känner du|lärt dig av|vem är) (?!du\b|jag\b)|vem (?:lärde|visade|gav)|minns du vad .+ sa|vad (?:sa|visade|lärde) .+ (?:dig|om)|vad har (?!jag\b).+ lärt dig|vad (?:gillar|äter) (?!du\b|jag\b)\p{L}+(?:\s|[?.!]|$)/iu
const aboutSomeone=/(?:vad (?:vet|kan) du (?:mer )?om |berätta (?:lite |mer |något )?om |minns du (?:något om |om )?|vad (?:är|har) \p{L}+s (?:för )?)([\p{L}\d_-]+)[?!.]*$/iu
const swimTopic=/^(?:sim(?:ning|ma|koll|sätt|träning|skämt|hallen)|bröst|rygg|fjäril|frisim|crawl|pall|volt|start|vänd|delfin|täv|träning|kick|undervatten|uppgång|lagkapp|teknik|gainz|xp|energi|mynt|spelet|favoritmat|favoriträtt|hejarop|hobby|dig$|mig$|det$|mer$)/iu
const noStory='Jag har inget gemensamt minne att berätta om än. Jag minns tips från Klubbrummet och våra möten i Simhäng.'
const lessonLabel=lesson=>cue(lesson.stroke,lesson.part)[0]
const labels=[...new Set(strokes.flatMap(stroke=>parts.map(part=>cue(stroke,part)[0])))].sort((a,b)=>b.length-a.length)
function lessonStory(lesson){
  const [label,,steps]=cue(lesson.stroke,lesson.part)
  return (lesson.peer||'En klubbkompis')+' lärde mig '+label.toLowerCase()+' i '+strokeName(lesson.stroke).toLowerCase()+'! '+
    steps.join(' → ')+'. '+(lesson.remaining?'Jag har '+lesson.remaining+' bonuspass kvar med 10 % extra Gainz.':'Bonuspassen är slut, men jag kan knepet fortfarande!')
}
function storyAbout(peer,lessons){
  if(peer.ambiguous)return 'Det finns flera avatarer med samma namn. Jag vill inte blanda ihop dem.'
  const lesson=lessons.find(l=>l.peer===peer.name)
  const story=[]
  if(lesson)story.push(lessonStory(lesson))
  else if(peer.tip)story.push(peer.name+' visade mig '+peer.tip.toLowerCase()+' i Klubbrummet!')
  else if(peer.topic)story.push(peer.name+' och jag övade på '+peer.topic+' i Klubbrummet!')
  if(peer.shared&&peer.shared!==(lesson?lessonLabel(lesson):peer.tip))
    story.push('Jag visade '+(story.length?'mitt knep för ':peer.name+' hur jag gör ')+peer.shared.toLowerCase()+'.')
  if(peer.visits)story.push(peer.name+' och jag har haft '+peer.visits+' samtal i Klubbrummet.')
  if(peer.meetings)story.push((story.length?'Vi':peer.name+' och jag')+' har räknat '+peer.meetings+' möte'+(peer.meetings===1?'':'n')+' i Simhäng.')
  if(Object.hasOwn(poses,peer.gesture))story.push('Nu kan jag också '+poses[peer.gesture]+'!')
  if(peer.likes)story.push('I Klubbrummet fick jag veta att '+peer.name+' '+likesText(peer.likes)+'.')
  if(peer.sharedLikes)story.push('Jag har berättat att jag '+likesText(peer.sharedLikes)+'.')
  return story.join(' ')||noStory
}

// Keep named encounters on Simkoll. No free-text excerpts from other avatars
// or from a player's private chat are used as facts about a friend.
function mentionedFriends(question,friends){
  const text=words(question)
  return friends.filter(({name})=>{
    const needle=words(name)
    return needle!=='  '&&(text.includes(needle)||text.includes(needle.trimEnd()+'s '))
  })
}

export function socialQuestion(question,friends){
  const mentioned=mentionedFriends(question,friends)
  const topic=question.match(aboutSomeone)?.[1]
  const group=groupQuestion.test(question)
  const peerFavorite=/vad (?:älskar|tycker) (?!du\b|jag\b)\p{L}+|vad har (?!du\b|jag\b).+ för (?:favoritmat|favoriträtt|favoritfärg|godis|hobby)|vad är (?!din\b|min\b).+s (?:favoritmat|favoriträtt|favoritfärg|godis|hobby)/iu.test(question)
  if(mentioned.length||group||peerFavorite||otherPeople.test(question)||(topic&&!swimTopic.test(topic)))return {mentioned,group}
}

export function recall(question,speakers,facts,{friends,lessons}){
  const reply=(text,ask)=>({local:true,reply:{avatar:text},...(ask&&{curious:ask})})
  if(personalQuestion(question)==='swimmer'){
    if(!speakers.includes('avatar'))return {local:true,reply:{coach:'Fråga din avatar om smeknamnet.'}}
    return facts.swimmer?reply(describeFact('swimmer',facts.swimmer)):reply(curious.swimmer,'swimmer')
  }
  const social=socialQuestion(question,friends)
  if(!speakers.includes('avatar'))return social?
    {local:true,reply:{coach:'Välj Avataren och fråga om era gemensamma minnen i spelet.'}}:null
  const {mentioned=[],group}=social||{}
  const eligible=mentioned.length?lessons.filter(l=>mentioned.some(p=>l.peer===p.name)):lessons
  const text=words(question)
  const label=labels.find(label=>text.includes(words(label).trimEnd()))
  const exact=eligible.find(l=>lessonLabel(l)===label)
  if(social&&/privat|bor |hejarop|telefon|ålder|gammal|chatt/iu.test(question))
    return reply('Jag känner bara till det vi gjort tillsammans i spelet. Fråga mig gärna om våra möten och tekniktips!')
  if(social&&/favoritmat|favoriträtt|favoritfärg|godis|hobby|fritid|gillar|älskar|äter|tycker om/iu.test(question)){
    const peer=mentioned.length===1&&mentioned[0]
    if(peer?.ambiguous)return reply(storyAbout(peer,[]))
    const likes=peer?.likes
    const food=/favoritmat|favoriträtt|äter|att äta/iu.test(question)
    const hobby=/hobby|fritid|att göra/iu.test(question)
    const key=/godis/iu.test(question)?'candy':/färg/iu.test(question)?'color':food?'food':hobby?'hobby':null
    if(!likes||key&&!likes[key])
      return reply('Det har jag inget delat minne om än. Jag minns bara favoriter som en kompis berättat om i spelet.')
    return reply(peer.name+'s avatar '+likesText(key?{[key]:likes[key]}:likes)+'! Det fick jag veta i Klubbrummet.')
  }
  if(label&&!exact&&/vem lärde|vem visade|lärt dig|vem gav/iu.test(question))
    return reply('Jag har inget sparat tips om '+label.toLowerCase()+' från det mötet.')
  if(mentioned.length===1)return reply(storyAbout(mentioned[0],exact?[exact]:eligible))
  if(exact&&(!social||group||/vem (?:lärde|visade|gav)/iu.test(question))&&/(?:lär|minn|vem|tips|bonuspass|knep|steg|visade|vet du om)/iu.test(question))return reply(lessonStory(exact))
  if(/vem (?:lärde|visade|gav)|vad har du lärt dig(?:\s*[?!.]*$| (?:i klubbrummet|av (?:en |dina )?(?:klubb)?kompis))/iu.test(question)&&lessons.length)
    return reply(lessonStory(lessons[0]))
  if(social){
    if(!mentioned.length&&!group)return reply(noStory)
    const list=mentioned.length?mentioned:friends
    if(!list.length)return reply(noStory)
    if(list.length===1)return reply(storyAbout(list[0],lessons))
    return reply('Jag har spelminnen med '+list.map(p=>p.name).join(', ')+'. Vem vill du höra mer om?')
  }
  const key=personalQuestion(question)
  if(key)return facts[key]?reply(describeFact(key,facts[key])):reply('Det har vi inte bestämt än. '+curious[key],key)
  if(/(?:vad (?:minns du|vet du) om dig själv|vad har jag lärt dig)/iu.test(question)){
    const lines=Object.entries(facts).map(([field,value])=>describeFact(field,value))
    return lines.length?reply(lines.join(' ')):reply(curious.food,'food')
  }
  return null
}
