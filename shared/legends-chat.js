// An exchange is one question and the answers shown for it, never API messages
// with arbitrary roles. Both the browser and the server apply these bounds.
export const legendsAiFeatures={legends_dialogue:'Swim Legends · repliker',legends_live_chat:'Swim Legends · fri chatt',
  legends_club_scene:'Swim Legends · Klubbrummet',legends_club_offline:'Swim Legends · Klubbrummet automatiskt'}
export const chatLimit=400
export const contextTurns=4
export const chatTargets={both:'Båda',coach:'Tränaren',avatar:'Avataren'}
export function chatSpeakers(target){
  if(target==='both')return ['coach','avatar']
  return target==='coach'||target==='avatar'?[target]:[]
}

export function chatTextError(line,max=chatLimit){
  if(typeof line!=='string'||!line.trim()||line.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(line))
    return 'Skriv ett meddelande på högst '+max+' tecken.'
  if(/@|https?:|www\.|\d(?:[ -]?\d){8}|(?:pin(?:-?kod)?|lösenord|api[- ]?nyckel)\s*[:= ]\s*\S+|\bsk-[a-z0-9_-]{10,}/iu.test(line))
    return 'Lämna kontaktuppgifter, länkar, personnummer och koder utanför chatten.'
  return ''
}
export const memoryFields={
  food:{label:'Favoritmat',example:'Tacos med extra majs'},
  hobby:{label:'På fritiden gillar jag att',example:'Bygga kojor'},
  skill:{label:'Mitt hemliga trick',example:'Göra bubbelringar'},
  color:{label:'Favoritfärg',example:'Turkos'},
  candy:{label:'Favoritgodis',example:'Sura nappar'},
  swimmer:{label:'Min simmare (privat smeknamn)',example:'Johan'},
  cheer:{label:'Mitt hejarop',example:'Full fart från start!'},
  dream:{label:'Min dröm i spelet är att',example:'Ta guld i medley'},
  firstStroke:{label:'Simmarens första favoritsimsätt (privat)',example:'Bröstsim'},
}
export const memoryLimit=48
export function memoryError(values){
  if(!values||Array.isArray(values)||typeof values!=='object'||
    Object.keys(values).some(key=>!Object.hasOwn(memoryFields,key)))return 'Välj vad avataren ska lära sig.'
  for(const [key,value] of Object.entries(values)){
    if(key==='firstStroke'&&value&&!/^(?:frisim|crawl|bröst(?:sim)?|rygg(?:sim)?|fjäril(?:s?sim)?|medley)$/iu.test(String(value).trim()))
      return 'Skriv bara simsättet, till exempel bröstsim.'
    if(key==='swimmer'&&(typeof value!=='string'||value.trim()&&!/^\p{L}[\p{L}\p{M}’'-]{0,19}$/u.test(value.trim())))
      return 'Ange bara ett förnamn eller smeknamn, högst 20 bokstäver.'
    if(typeof value!=='string'||value.length>memoryLimit||
      (value.trim()&&(chatTextError(value,memoryLimit)||!/^[\p{L}\p{M} ,!?'’–-]+$/u.test(value)||!/\p{L}/u.test(value)))){
      return 'Skriv en kort fras med bokstäver under ”'+memoryFields[key].label+'”.'
    }
  }
  return ''
}

export function memoryFacts(values){
  return Object.fromEntries(Object.keys(memoryFields).filter(key=>values[key]?.trim()).map(key=>[key,values[key].trim()]))
}
