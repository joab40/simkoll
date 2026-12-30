import { defaultDialogue,dialogueError } from '../shared/legends-dialogue.js'
import { defaultGym,gymError,gymConfig } from '../shared/legends-gym.js'
import { defaultLevels,levelsError } from '../shared/legends-levels.js'
import { defaultSpecial,specialError,specialRules } from '../shared/legends-special.js'
import { recordBookError } from '../shared/legends-record-book.js'
import { defaultEnergyRules,energyRulesError } from '../shared/legends-energy.js'
import { supabaseRequest } from './supabase.js'
import { defaultTechniques, techniqueDefaults, validTechniques } from '../shared/legends-technique.js'
import { defaultGoalRules, goalRulesError } from '../shared/legends-goal-rewards.js'
import { defaultTour, tourError } from '../shared/legends-tour-season.js'
import { trialRows } from '../shared/legends-trials.js'
import { defaultShop, shopConfig, shopError } from '../shared/legends-shop.js'

const table='swim_legends_studio'
const conflict='En annan tränare har sparat en ny version. Hämta den senaste versionen.'
function fail(message,status=400){throw Object.assign(new Error(message),{status})}
async function rows(query,options,kind){
  const res=await supabaseRequest(table+'?'+query,options)
  if(res.status===409)fail(conflict,409)
  if(!res.ok&&kind==='dialogue')fail('Kunde inte spara repliker. Kontrollera att SQL 214 är körd.',503)
  if(!res.ok)fail('Kunde inte nå versionshistoriken. Kontrollera att SQL 193–196, 199–200 och 204–205 är körda.',503)
  return res.json()
}

const studioDefaults={technique:defaultTechniques,shop:defaultShop,tour:defaultTour,goals:defaultGoalRules,
  energy:defaultEnergyRules,records:{},special:defaultSpecial,levels:defaultLevels,gym:defaultGym,dialogue:defaultDialogue}
const validate={shop:shopError,tour:tourError,goals:goalRulesError,energy:energyRulesError,records:recordBookError,
  special:specialError,levels:levelsError,gym:gymError,dialogue:dialogueError,
  technique:value=>!validTechniques(value)&&'Kontrollera värdena för varje simsätt.'}

export async function editStudio(actor,{kind,action,revision,value,reviewed}){
  if(typeof kind!=='string'||!Object.hasOwn(studioDefaults,kind)||!['studio-open','studio-save','studio-publish'].includes(action))fail('Okänt studioval.')
  const canPublish=['superadmin','head_coach'].includes(actor.role)
  const published=action==='studio-publish'
  if(published&&!canPublish)fail('Endast huvudtränare och administratörer kan publicera.',403)
  if(kind==='dialogue'&&published&&reviewed!==true)fail('Granska replikerna före publicering.')
  const original=studioDefaults[kind]
  const filter='kind=eq.'+kind+'&select=revision,author,created_at,payload,published&order=revision.desc'
  let [latest]=await rows(filter+'&limit=1')
  const history=latest?await rows(filter+'&revision=lte.'+latest.revision+'&published=eq.true&limit=12'):[]
  if(action!=='studio-open'){
    if(revision!==(latest?.revision||0))fail(conflict,409)
    const error=validate[kind](value)
    if(error)fail(error)
    // Project the known schema only. Concurrent writes contend for the
    // same (kind,revision) key, so a stale editor cannot replace a draft.
    const payload=kind==='shop'?{order:value.order,items:shopConfig(value).items,featured:value.featured,techPricing:defaultShop.techPricing,avatarLevels:defaultShop.avatarLevels}:value
    ;[latest]=await rows('select=revision,author,created_at,payload,published',{
      method:'POST',headers:{Prefer:'return=representation'},
      body:JSON.stringify({kind,revision:revision+1,coach_id:actor.sub,author:actor.name||'Tränare',published,payload}),
    },kind)
    if(published)history.unshift(latest)
  }
  const read=value=>kind==='shop'?shopConfig(value):kind==='gym'?gymConfig(value):kind==='special'?specialRules(value):kind==='technique'?techniqueDefaults(value):value||original
  return {canPublish,revision:latest?.revision||0,draft:read(latest?.payload),author:latest?.author,
    live:read(history[0]?.payload),liveRevision:history[0]?.revision||0,
    history:history.slice(0,12).map(row=>({...row,payload:read(row.payload)}))}
}

// Only the revision is stored in a result. Resolve older published profiles
// once per response, after all writes, never from client-provided IDs.
export async function replaySettings(data,studio){
  const trials=trialRows(data)
  const heats=data.meet?.heats||[]
  const revisions=[...heats,...trials].map(row=>row.techniqueRevision)
  revisions.push(data.round?.techniqueRevision,...Object.values(data.board?.techniqueRevisions||{}))
  const requested=new Set(revisions.filter(n=>Number.isSafeInteger(n)&&n>0))
  if(!requested.size)return data
  const live=studio?.technique
  const versions=new Map()
  if(live&&requested.delete(live.revision))versions.set(live.revision,live.value)
  const old=[...requested]
  for(let i=0;i<old.length;i+=100){
    const archived=await rows('kind=eq.technique&published=eq.true&revision=in.('+old.slice(i,i+100).join(',')+')&select=revision,payload')
    for(const row of archived)versions.set(row.revision,row.payload)
  }
  if(trials.length)data.techniqueVersions=Object.fromEntries(versions)
  if(data.board)data.board.techniqueVersions=Object.fromEntries(versions)
  if(data.round)data.round.techniques=versions.get(data.round.techniqueRevision)
  for(const row of heats){
    if(row?.techniqueRevision&&versions.has(row.techniqueRevision))row.techniques=versions.get(row.techniqueRevision)
  }
  return data
}
