import { memoryFields,memoryError } from './legends-chat.js'

// These are questions about a fictional character. Only an explicit tap
// commits a proposed answer, never a guess made by the model.
export const curious={
  food:'Jag blev hungrig av alla längder! Vad ska vara min favoritmat?',
  hobby:'Nu hänger badmössan på tork. Vad gillar jag att göra på fritiden?',
  skill:'Om jag ska visa ett trick för laget, vad är mitt specialtrick?',
  color:'Vilken färg ska vara min favorit på badmössan?',
  candy:'Vilket är mitt favoritgodis?',
  swimmer:'Vad ska jag kalla dig? Välj gärna ett smeknamn bara för oss.',
  cheer:'Vi ligger jämsides på sista sträckan! Vad ska mitt hejarop vara?',
  dream:'Om jag fick önska mig en enda sak i bassängen, vad skulle min dröm vara?',
  firstStroke:'Jag är nyfiken på dig! Vilket simsätt gillade du mest när du började simma?',
}
export function nextCuriosity(facts,skip=[]){
  return Object.keys(curious).find(key=>!facts[key]&&!skip.includes(key))
}

const leads={
  dream:/^(?:din dröm(?: i spelet)?|du drömmer om)(?=\s|[:=])/iu,
  color:/^(?:(?:din )?favoritfärg|färgen du gillar bäst)(?=\s|[:=])/iu,
  candy:/^(?:(?:ditt )?(?:favoritgodis|bästa godis(?:et)?)|bästa godiset)(?=\s|[:=])/iu,
  food:/^(?:(?:din )?favorit(?:mat|rätt)|det du (?:helst|gärna) äter|du (?:älskar|gillar|tycker om) att äta|du äter helst)(?=\s|[:=])/iu,
  hobby:/^(?:(?:din )?(?:hobby|favoritsyssla|favorithobby)|(?:på fritiden )?(?:du (?:gillar|älskar|tycker om)|gillar du|tycker du om) att)(?=\s|[:=])/iu,
  skill:/^(?:(?:ditt )?(?:hemliga |bästa )?(?:specialtrick|trick|knep)|du är (?:bra|bäst) på)(?=\s|[:=])/iu,
  cheer:/^(?:(?:ditt )?(?:hejarop|stridsrop)|du (?:hejar med|ropar))(?=\s|[:=])/iu,
}

const conversation=/^(?:vem|vad|var|vilk[ae]n?|vilket|hur|varför|när|kan|ska|vill|jag|min|mitt|hej|tack|nej|ja|vet inte|hoppa över|berätta|säg|dra|visa|förklara|ge mig|gillar du|känner|kommer|har du|och|hjälp|träna|minns du)(?:\s|[.!]|$)/iu
const likesFood=/^du (?:älskar|gillar|tycker om) (?:pizza|tacos|pasta|banan|pannkakor|lasagne|äpple|glass|sushi|hamburgare|köttbullar)(?: |$|!)/iu
export function memoryProposal(text,answering,friends=[]){
  const phrase=text.trim().replace(/^(?:kom ihåg|glöm inte|lägg på minnet|lär dig)(?: att)?[,:]?\s+/iu,'').replace(/[.]+$/u,'').trim()
  const name=phrase.match(/^(?:jag heter|kalla mig|min simmare heter|din simmare heter|mitt namn är|du kan kalla mig)\s+(.+)$/iu)
  if(name&&!memoryError({swimmer:name[1]}))return {key:'swimmer',value:name[1]}
  const first=phrase.match(/^(?:mitt första favoritsimsätt (?:var|är)|jag gillade)\s+(\p{L}+)(?: mest)?(?: när jag började simma)?$/iu)
  if(first&&!memoryError({firstStroke:first[1]}))return {key:'firstStroke',value:first[1]}
  if(!phrase||phrase.includes('?')||conversation.test(phrase)||friends.some(f=>phrase.toLowerCase()===f.name.toLowerCase()))return
  let key=answering,value=phrase
  for(const [id,pattern] of Object.entries(leads)){
    const result=phrase.match(pattern)
    if(result){
      key=id
      value=phrase.slice(result[0].length).trim().replace(/^(?:(?:är|ska vara|ska bli|blir|heter)\s+|[:=]\s*)/iu,'')
      break
    }
  }
  if(likesFood.test(phrase)){key='food';value=phrase.replace(/^du (?:älskar|gillar|tycker om) /iu,'')}
  if(!Object.hasOwn(memoryFields,key))return
  value=value.replace(/^(?:["”]|(?:det är|du får|det blir) )/iu,'').replace(/["”]$/u,'').trim()
  if(!value||/^(?:du |ni |din |ditt |är$|ska |om |inte |förresten|och |jag )/iu.test(value))return
  if(key==='skill'||key==='hobby'||key==='dream')value=value.replace(/^att /iu,'')
  if(key!=='cheer')value=value.replace(/!+$/,'').trim()
  if(!value||memoryError({[key]:value}))return
  return {key,value}
}

export function personalQuestion(text){
  if(/mitt första favoritsimsätt|vilket simsätt (?:gillade jag|tyckte jag).*när jag började/iu.test(text))return 'firstStroke'
  if(/vad drömmer du om|vad är din dröm|minns du din dröm/iu.test(text))return 'dream'
  if(/vad (?:heter jag|jag heter|heter din simmare|är mitt namn|kallar du mig|din simmare heter)|(?:minns|kommer|vet) du (?:ihåg )?(?:mitt namn|vem jag är)/iu.test(text))return 'swimmer'
  if(!/(?:^|\s)(?:vad|vilken|vilket|minns|kommer|gillar|hur|berätta|har|tycker|kan|älskar)\s/iu.test(text))return
  if(/(?:^|\s)(?:min |mitt |jag )/iu.test(text))return
  if(/favoritfärg|vilken färg|färg gillar/iu.test(text))return 'color'
  if(/godis/iu.test(text))return 'candy'
  if(/favorit(?:mat|rätt)|(?:(?:gillar|tycker|älskar) du|du (?:gillar|tycker|älskar)) (?:mest |bäst )?(?:om )?att äta|äter du helst/iu.test(text))return 'food'
  if(/fritiden|hobby|gillar du att göra|tycker du om att göra/iu.test(text))return 'hobby'
  if(/(?:ditt|dina) (?:hemliga |bästa )?(?:trick|specialtrick|knep)/iu.test(text))return 'skill'
  if(/hejarop|stridsrop|hejar du/iu.test(text))return 'cheer'
}

export function describeFact(key,value){
  return ({
    color:'Min favoritfärg är '+value+'!',
    candy:'Mitt favoritgodis är '+value+'!',
    swimmer:'Min simmare heter '+value+'!',
    firstStroke:'När du började simma gillade du '+value+' mest!',
    dream:'Jag drömmer om att '+value+'.',
    food:'Min favoritmat är '+value+'!',
    hobby:'På fritiden gillar jag att '+value+'.',
    skill:'Mitt specialtrick är att '+value+'.',
    cheer:'Mitt hejarop är ”'+value+'”',
  })[key]
}
