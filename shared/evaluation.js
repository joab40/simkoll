// Version 1 is also the codebook for the archived reports. Do not reorder
// answers within a version. Options are zero based, questions start at 1.
export const evaluationVersion = 1
export const evaluationRoles = { swimmer: 'Simmare', coach: 'Tränare' }
export const minimumAnswers = {swimmer:5,coach:3}
export const ticketAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const cleanTicket = ticket => typeof ticket==='string' ? ticket.toUpperCase().replace(/[-\s]/g,'') : ''
export const validTicket = ticket => ticket.length===12 && [...ticket].every(c=>ticketAlphabet.includes(c))
export const evaluationNotes = [
  ['benefit', 'Det här fungerade bra'],
  ['barrier', 'Hinder och förslag på ändringar'],
  ['resources', 'Kostnad, arbetstid och alternativ'],
  ['followup', 'Beslut att ta, ansvarig och uppföljning'],
]
export const scale = ['Stämmer inte alls','Stämmer ganska dåligt','Stämmer delvis','Stämmer ganska bra','Stämmer helt','Vet inte / inte provat']
const features = ['Incheckning före pass','Återkoppling efter pass','Träningsdagbok','Veckoplanering','Tävlingsinformation','Formkollen','Mål och utvecklingssamtal','Sömnkoll','Quiz','Spel och belöningar','Ingen av dessa']
const tools = ['Incheckningar','Återkoppling efter pass','Kontrollpanelen','Veckoplanering','Tävlingsinformation','Träningsprogram','Mål och utvecklingssamtal','Närvaro','Meddelanden','Rapporter','Ingen av dessa']
const obstacles = ['Jag glömmer','Jag har inte tid','Jag ser ingen nytta','Det är svårt att hitta','Tekniska problem','Det känns som ett extra krav','Jag kommer inte in','Jag saknar återkoppling','Dubbelarbete','Annat','Inget särskilt']

const swimmer = [
  'Simkoll är enkelt att använda.',
  'Simkoll har de funktioner jag behöver.',
  'Jag hittar det jag söker i Simkoll.',
  'Det går tillräckligt snabbt att rapportera efter ett pass.',
  'Simkoll hjälper mig att förstå min träning bättre.',
  'Simkoll får mig att tänka igenom hur ett pass gick.',
  'Simkoll hjälper mig att förstå hur min kropp reagerar på träning.',
  'Med Simkoll kan jag följa min utveckling över tid.',
  'Simkoll gör det lättare att berätta för tränaren hur träningen känns.',
  'Jag märker att tränaren tar hänsyn till det jag berättar i Simkoll.',
  'Simkoll gör mig mer motiverad att simma.',
  'Simkoll hjälper mig att själv välja vad jag ska jobba vidare med.',
  'Med Simkoll kan jag vara med och påverka min träning.',
  'Jag vågar svara ärligt i Simkoll även när ett pass gått dåligt.',
  'Jag känner press att rapportera i Simkoll.',
]
const coach = [
  'Simkoll är enkelt att använda.',
  'Simkoll har de funktioner jag behöver som tränare.',
  'Jag hittar det jag söker i Simkoll.',
  'Det går tillräckligt snabbt att följa upp ett pass.',
  'Simkoll hjälper mig att planera gruppens träning.',
  'Simkoll hjälper mig att se vilka simmare som behöver uppföljning.',
  'Simkoll hjälper mig att anpassa träningen till enskilda simmare.',
  'Med Simkoll kan jag följa simmarnas utveckling över tid.',
  'Simkoll gör det lättare att prata med simmarna om hur träningen känns.',
  'Jag återkopplar till simmarna om hur jag använder deras svar.',
  'Simkoll ger simmarna mer inflytande över sin träning.',
  'Simkoll hjälper mig att följa upp simmarnas egna mål.',
  'Simkoll minskar tiden jag lägger på administration.',
  'Jag kan ta upp svårigheter med Simkoll utan att känna mig ifrågasatt.',
  'Jag känner press att hinna följa upp svaren i Simkoll.',
]
export const areas = role => [
  ['Användarvänlighet',[4,6,7]], ['Funktionerna räcker',[5]],
  [role==='coach'?'Tränarstöd':'Träningsförståelse',[8,9,10,11]],
  ['Kommunikation',[12,13]],
  ...(role==='coach'?[['Delaktighet och mål',[14,15]],['Minskad administration',[16]]]:[['Motivation och eget ansvar',[14,15,16]]]),
  [role==='coach'?'Trygghet att lyfta problem':'Trygghet att svara ärligt',[17]],
]
// Local pilot criteria. Stress never contributes to a positive score.
export const criteria = {response:80,continuation:80,ease:4,benefit:4,safety:4}

export function evaluationQuestions(role,wording) {
  const isCoach=role==='coach'
  const functions=isCoach?tools:features
  return [
    {text:'Hur ofta har du använt Simkoll under de senaste två veckorna?',
      options:['Jag har aldrig provat Simkoll','Inte de senaste två veckorna, men tidigare','En gång','Två eller tre gånger','Flera gånger i veckan','Varje dag eller nästan varje dag','Jag har provat men minns inte hur ofta']},
    {text:'Vilka delar av Simkoll har du använt under testperioden?',options:functions,multiple:true},
    {text:'Vad gör att du ibland inte använder Simkoll?',options:obstacles,multiple:true},
    ...(isCoach?coach:swimmer).map(text=>({text,options:scale,scale:true})),
    {text:'Vill du använda Simkoll nästa termin?',options:['Absolut inte','Förmodligen inte','Osäker','Förmodligen','Absolut']},
    {text:'Vilka delar är viktigast för dig?',options:functions,multiple:true,limit:3},
    {text:'Vad fungerade särskilt bra för dig, om något?'},
    {text:'Vad skulle du vilja ändra eller förbättra?'},
    {text:'Är det något du saknar i Simkoll?'},
  ].map((q,i)=>({...q,text:wording?.[i]??q.text,role,id:i+1,required:i===0 || i===18}))
}

const shortPath = [1,3,19,22,23]
export const applies = (id,answers) => answers[1]!==0 || shortPath.includes(id)
export function evaluationForms() {
  return Object.fromEntries(Object.keys(evaluationRoles).map(role=>[role,evaluationQuestions(role).map(q=>q.text)]))
}

// Only wording can change. IDs, branching, scales and denominators stay with v1.
export function evaluationTemplate({title,forms}) {
  const valid=(text,max)=>typeof text==='string' && text.trim().length>0 && text.length<=max && !text.includes('\0')
  if (!valid(title,80)) return null
  const snapshot={}
  for (const role of Object.keys(evaluationRoles)) {
    const texts=forms?.[role]
    if (!Array.isArray(texts) || texts.length!==23 || !texts.every(text=>valid(text,240))) return null
    snapshot[role]=texts.map(text=>text.trim())
  }
  return {title:title.trim(),forms:snapshot}
}

export function evaluationPages(role,answers,wording) {
  const groups = answers[1]===0 ? [[1],[3],[19],[22,23]] : [[1],[2,3],[4,5,6,7],[8,9,10,11],[12,13],[14,15,16],[17,18],[19,20],[21,22,23]]
  const questions=evaluationQuestions(role,wording)
  return groups.map(ids=>ids.map(id=>questions[id-1]))
}
export function evaluationAnswers(role,input) {
  if (!Object.hasOwn(evaluationRoles,role) || !input || typeof input!=='object' || Array.isArray(input)) return null
  const questions=evaluationQuestions(role)
  const clean={}
  for (const q of questions) {
    const value=input[q.id]
    if (value===undefined && !q.required) continue
    if (!applies(q.id,input)) return null
    if (q.options) {
      const choices=q.multiple?value:[value]
      if (!Array.isArray(choices) || !choices.length || choices.length>(q.limit||q.options.length)
        || new Set(choices).size!==choices.length || choices.some(v=>!Number.isInteger(v)||v<0||v>=q.options.length)
        || (q.multiple && choices.includes(q.options.length-1) && choices.length>1)) return null
      clean[q.id]=value
    } else {
      if (typeof value!=='string' || value.length>400 || value.includes('\0')) return null
      if (value.trim()) clean[q.id]=value.trim()
    }
  }
  if (Object.keys(input).some(k=>!questions.some(q=>String(q.id)===k))) return null
  return clean
}

export function evaluationMetric(question,counts) {
  if (!counts || !question.options) return null
  const values=question.options.map((_,i)=>counts[i]??0)
  const answered=question.multiple?counts.base:values.reduce((n,v)=>n+v,0)
  const valid=answered-(question.scale?values[5]:0)
  if (!Number.isInteger(valid)||valid<minimumAnswers[question.role]) return null
  const mean=question.scale ? values.slice(0,5).reduce((sum,n,i)=>sum+n*(i+1),0)/valid : null
  return {values,answered,valid,mean}
}

export function areaMean(role,counts,ids) {
  const items=evaluationQuestions(role)
  const results=ids.map(id=>evaluationMetric(items[id-1],counts?.[id]))
  if (results.some(m=>!m)) return null
  return results.reduce((sum,m)=>sum+m.mean,0)/results.length
}
export const percent=(part,total)=>total ? Math.round(part*100/total)+' %' : '–'
