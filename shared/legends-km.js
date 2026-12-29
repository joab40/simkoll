import { careerRules,careerStage } from './legends-levels.js'
import { playerCategory } from './legends-player.js'
import { lineupProblem } from './legends-club.js'
import { eventChoices,eventCode,eventLabel,seedProgramme,simulateNext } from './legends-km-engine.js'

export const statuses={draft:'Utkast',open:'Publicerad',seeded:'Startklar',racing:'Pågår',finished:'Avslutad'}
export const roundNames={qualify:'Försök',direct:'Direktfinal',final:'Final'}
export const participantIds=e=>e.relay?e.teams.flatMap(t=>t.ids):e.ids
export const participants=meet=>new Set(meet.events.flatMap(participantIds).filter(Boolean))
export const fieldSize=e=>e.relay?e.teams.length:e.ids.length

// Share only visible swimmers' poses. The first relay leg owns the
// start, each athlete owns the turns inside their own leg.
export function visibleHeat(heat,teams,visible,alias=id=>id){
  return {...heat,entries:heat.entries.map(entry=>{
    const starter=teams?teams[entry.id]?.ids[0]:entry.id
    const row={...entry,id:teams?entry.id:alias(entry.id)}
    if(!visible.has(starter)){
      delete row.startLevel
      delete row.turnLevel
      delete row.underLevels
    }
    if(row.turnLevels)row.turnLevels=row.turnLevels.map((level,i)=>visible.has(teams?.[entry.id]?.ids[i])?level:null)
    if(row.relayUnderLevels)row.relayUnderLevels=row.relayUnderLevels.map((level,i)=>visible.has(teams?.[entry.id]?.ids[i])?level:null)
    return row
  })}
}

export function checkKm(ok,message='Tävlingen har ändrats. Hämta den igen.',status=409){
  if(!ok)throw Object.assign(new Error(message),{status})
}
const valid=(ok,message)=>checkKm(ok,message,400)
const text=(value,n)=>typeof value==='string' && value.trim().length>0 && value.trim().length<=n && !/[\x00-\x1f]/.test(value)
const unique=list=>Array.isArray(list)&&new Set(list).size===list.length
export function kmSettings(input,groups,people,publish){
  const {title,venue,meet_date,pool,lanes,entry_mode,format,group_ids,events}=input||{}
  valid(text(title,64)&&text(venue,60),'Ange tävlingens namn och arena.')
  valid(typeof meet_date==='string'&&/^20\d\d-\d\d-\d\d$/.test(meet_date)&&Number.isFinite(Date.parse(meet_date))&&
    new Date(meet_date).toISOString().slice(0,10)===meet_date,'Välj ett giltigt tävlingsdatum.')
  valid([25,50].includes(pool)&&[4,6,8].includes(lanes),'Kontrollera bassäng och banor.')
  valid(['direct','qualify'].includes(format)&&['coach','self'].includes(entry_mode),'Välj tävlingsform och anmälningssätt.')
  valid(unique(group_ids)&&group_ids.length>0&&group_ids.length<=32&&group_ids.every(g=>groups.includes(g)),'Välj en eller flera aktiva grupper.')
  const available=people.filter(p=>group_ids.includes(p.group))
  const ids=new Set(available.map(p=>p.id))
  const choices=eventChoices(pool)
  valid(Array.isArray(events)&&events.length<=choices.length&&(!publish||events.length),'Välj minst en gren före publicering.')
  const selected=new Set()
  const programme=events.map(row=>{
    const event=choices.find(e=>e.stroke===row?.stroke&&e.distance===row.distance&&e.relay===row.relay)
    valid(event&&!selected.has(eventCode(event)),'Kontrollera grenprogrammet och ta bort eventuella dubbletter.')
    selected.add(eventCode(event))
    const label=eventLabel(event)
    if(event.relay){
      const error=lineupProblem(row.teams,available,publish)
      valid(!error,label+' · '+error)
      return {...event,teams:row.teams.map(({name,color,crest,ids})=>({name:name.trim(),color,crest,ids}))}
    }
    valid(unique(row.ids)&&row.ids.length<=128&&row.ids.every(id=>ids.has(id)),label+' · Kontrollera urvalet av simmare (max 128).')
    valid(!publish||entry_mode==='self'||row.ids.length,label+' · Välj minst en simmare.')
    return {...event,ids:row.ids}
  })
  return {title:title.trim(),venue:venue.trim(),meet_date,pool,lanes,format,entry_mode,group_ids,
    events:programme,heats:[],records:{},lineup:{},status:publish?'open':'draft'}
}

export function personalEntry(meet,me,choices){
  checkKm(meet.status==='open'&&meet.entry_mode==='self','Anmälan är stängd.')
  valid(unique(choices)&&choices.every(i=>Number.isInteger(i)&&meet.events[i]&&!meet.events[i].relay),'Kontrollera dina grenval.')
  const events=meet.events.map((e,i)=>{
    if(e.relay)return e
    const ids=e.ids.filter(id=>id!==me)
    if(choices.includes(i))ids.push(me)
    valid(ids.length<=128,'En av grenarna är redan full.')
    return {...e,ids}
  })
  return {...meet,events}
}

// The roster has already applied the competition outfit. Keep only the look,
// never a nickname, profile ID, inventory or diary in the race snapshot.
function raceLook({model,build,growth}){
  const {outfits,...kit}=model
  return {model:kit,...(build&&growth?{build,growth}:{})}
}

// Only apply a snapshot to a member who is still visible. Older KMs use
// today's outfit, and opting out of sharing growth also affects replays.
export function dressedForMeet(people,meet){
  return people.map(person=>{
    const look=meet.lineup?.[person.id]?.look
    if(!look)return person
    return {...person,model:look.model,build:person.build&&look.build,growth:person.growth&&look.growth}
  })
}

export function seedMeet(meet,people,history={},levels){
  checkKm(meet.status==='open')
  const ids=participants(meet)
  const lineup={}
  for(const p of people){
    if(!ids.has(p.id))continue
    const experience={}
    for(const [code,records] of Object.entries(history)){
      const stroke=code.split('-').at(-1)
      experience[stroke]=(experience[stroke]||0)+(records[p.id]?.starts||0)
    }
    const {favoriteStroke,raceSuit}=p.model
    lineup[p.id]={id:p.id,model:{favoriteStroke,raceSuit,raceClass:playerCategory(p.model)},look:raceLook(p),level:p.level,stage:careerStage(p.level,levels),skills:{...p.skills,gap:careerRules(levels).gap},experience}
  }
  checkKm(Object.keys(lineup).length===ids.size,'En simmare har lämnat Klubbrummet. Öppna utkastet igen och justera startlistan.')
  const heats=seedProgramme(meet,Object.values(lineup),history)
  valid(heats.length,'Det finns inga anmälda simmare ännu.')
  return {...meet,lineup,heats,status:'seeded'}
}

export function runMeet(meet,people,index,all=false,random=Math.random){
  checkKm(['seeded','racing'].includes(meet.status)&&index===meet.heats.findIndex(h=>!h.done))
  // Keep the original clock throughout a meet seeded before career stages.
  const eligible=people.map(p=>meet.lineup[p.id]).filter(Boolean)
    .map(p=>p.stage?p:{...p,legacyClock:true})
  let result=meet
  do{result=simulateNext(result,eligible,random)}while(all&&result.status!=='finished')
  return result
}

export function mergeRecords(rows){
  const history={}
  for(const {records} of rows){
    for(const [key,swims] of Object.entries(records)){
      const event=history[key]??={}
      for(const [id,score] of Object.entries(swims)){
        const old=event[id]
        event[id]={best:Math.min(old?.best??Infinity,score.best),starts:(old?.starts||0)+score.starts}
      }
    }
  }
  return history
}
