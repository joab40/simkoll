// A scene is selected by the game. Lines contain no instructions, attributes,
// interpolated facts, destinations or prices. Only published overrides travel.
export const defaultDialogue={enabled:true,lines:{}}
export const speechLimits={coach:90,avatar:54}

function scene(label,coach,avatar,otherCoach,otherAvatar){
  return {label,pairs:[{coach,avatar},{coach:otherCoach,avatar:otherAvatar}]}
}
export const scenes={
  plan:scene('Inför passet',
    'Ska vi ta en övning i taget eller titta på hela passet?', 'Jag har redan hittat mina glasögon!',
    'Vi kan börja med att välja vad vi vill bli bättre på.', 'Jag röstar på mer plask!'),
  goal:scene('Spelmål saknas',
    'Vad skulle du vilja klara i spelet? Välj gärna ett mål så kan jag anpassa passet.', 'Ska vi slå en tid eller samla laget?',
    'Välj ett mål när du vill. Vi kan också bara prova en övning.', 'Jag är nyfiken på vad vi kan klara!'),
  start:scene('Öva på starten',
    'Vänta på signalen. Testa om du kan pricka den lite bättre den här gången.', 'Jag och startpipet ska bli bästa kompisar.',
    'Lyssna efter signalen och sikta på en jämn reaktionstid.', 'Tyst nu. Till och med bubblorna lyssnar.'),
  turn:scene('Öva på vändningen',
    'Prova att tajma frånskjutet i det gröna fältet.', 'Jag tar väggen. Du sköter tajmingen!',
    'Ta en vändning i taget och se hur mycket fart du får med dig ut.', 'Vi måste sluta träffas så här, väggen.'),
  pep:scene('Peppa mig',
    'Välj en liten sak du vill lyckas med i nästa försök.', 'Jag har putsat glasögonen. Nu ser jag målet!',
    'Du får prova så många gånger du vill. Vi lär oss av varje försök.', 'Jag är på din sida. Och i din bana!'),
  rest:scene('Slut på spelenergi',
    'Du kan öva fritt utan att använda energi eller ta en paus.', 'Jag kan öva på att flyta så länge.',
    'Vi kan kika på tekniken i lugn och ro. Det går bra att vila också.', 'Jag parkerar vid linan en stund.'),
  trained:scene('Coachpass klart',
    'Klart! I Min utveckling kan du se vad du har tränat på.', 'Kolla! Badmössan sitter kvar!',
    'Snyggt jobbat. Nu kan vi titta på hur din simmare utvecklas.', 'Mina bubblor är i toppform!'),
  level:scene('Ny nivå',
    'Du har gått upp en nivå i spelet. Vilken teknik vill du testa nu?', 'Ny nivå! Var är min segerpall?',
    'Där satt den! Ska vi titta på din utveckling?', 'Jag tar en liten segerdans under vattnet!'),
  pb:scene('Nytt personbästa i spelet',
    'Personbästa! Titta på reprisen och välj en sak du vill göra likadant nästa gång.', 'Mitt spöke vill redan ha revansch!',
    'Vilket lopp! Vad tycker du att du lyckades bäst med?', 'Kan någon rama in den där tiden?'),
  finish:scene('I mål utan nytt personbästa',
    'Titta på reprisen. Vad vill du prova annorlunda nästa gång?', 'Om jag kisar ser jag en revansch.',
    'Loppet är klart. Välj gärna en del av loppet att öva på.', 'Tur att bassängen har en retursträcka!'),
  snack:scene('Feed · mellanmål',
    'Mellanmålet är klart. Vad vill du göra nu?', 'Mums! Nu fick jag ny energi!',
    'Nu har din avatar fått sitt mellanmål.', 'Mums! Jag tror jag åt etiketten också.'),
  flex:scene('Flexa med armarna',
    'Vilken pose! Nu är det din tur att välja nästa övning.', 'Kolla musklerna!',
    'Vi verkar ha en riktig show i simhallen i dag.', 'Vem beställde en dubbel biceps?'),
  tickle:scene('Kittla på magen',
    'Oj, nu blev det skrattpaus vid bassängen!', 'Hahaha! Det kittlas!',
    'Vi får nog vänta tills fnisset har lagt sig.', 'Sluta, jag får ju skrattbubblor!'),
  grumpy:scene('Tillbaka efter en paus',
    'Välkommen tillbaka! Vi tar det i din takt.', 'Hmpf… badbollen vann vår stirrtävling.',
    'Kul att ses igen. Vad känner du för i dag?', 'Hmpf! Jag har fått en bubbla i örat.'),
}

const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const exact=(value,keys)=>object(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))

export function pairError(pair){
  if(!exact(pair,['coach','avatar']))return 'Både tränaren och avataren behöver en replik.'
  for(const [who,max] of Object.entries(speechLimits)){
    const line=pair[who]
    const speaker=who==='coach'?'Tränarens':'Avatarens'
    if(typeof line!=='string'||!line.trim()||line.length>max)
      return speaker+' replik ska vara mellan 1 och '+max+' tecken.'
    if(!/^[\p{L}\p{M} .,!?’'…–—-]+$/u.test(line)||/\p{L}\.\p{L}|\b(?:www|https?|xp|gainz|mynt)\b/iu.test(line))
      return 'Skriv vanlig text. Spelet visar själv siffror och belöningar. Länkar är inte tillåtna.'
  }
  return ''
}

export function dialogueError(value){
  if(!exact(value,['enabled','lines'])||typeof value.enabled!=='boolean'||!object(value.lines))return 'Kontrollera inställningarna för repliker.'
  for(const [key,pairs] of Object.entries(value.lines)){
    if(!Object.hasOwn(scenes,key)||!Array.isArray(pairs)||pairs.length!==2)return 'Kontrollera händelser och varianter.'
    for(const pair of pairs){
      const error=pairError(pair)
      if(error)return scenes[key].label+' · '+error
    }
  }
  return ''
}

export const linesFor=(config,key)=>config?.lines?.[key]||scenes[key].pairs
export function dialoguePair(config,key,index=0){
  if(config?.enabled===false)return null
  return linesFor(config,key)[index%2]
}
export const drillScene=part=>part==='start'||part==='turn'?part:'plan'
