import { randomUUID } from 'node:crypto'
import { favorites,favoriteFields,likesText } from '../shared/legends-favorites.js'

// Keep the directory with the room's existing compare-and-swap revision.
// The database rotates config on departure. Never inherit a stale directory.
const directory=state=>state?.social?.config===state?.config?state?.social:undefined
const pairKey=pair=>[...pair].sort().join('/')
const choice=(state,id)=>directory(state)?.choices[id]
const known=(state,a,b)=>directory(state)?.pairs[pairKey([a,b])]
const side=(a,b)=>a<b?0:1

export function ownFavorites(state,id){
  const {revision=null,...values}=choice(state,id)||{}
  return {config:state.config,revision,values}
}

export function validFavorites(values){
  return !!values&&typeof values==='object'&&!Array.isArray(values)&&
    Object.entries(values).every(([key,v])=>favoriteFields.includes(key)&&favorites[key].includes(v))
}

export function retainSocial(state,allowed,config){
  const social=directory(state)
  if(!social||!allowed?.length)return {}
  const keep=items=>Object.fromEntries(Object.entries(items).filter(([key])=>key.split('/').every(id=>allowed.includes(id))))
  return {social:{config,choices:keep(social.choices),pairs:keep(social.pairs)}}
}

// Changing or withdrawing a favorite invalidates both the learned reference
// and the extra dialogue on replays, including yesterday's scenes.
export function changeFavorites(state,id,values){
  const old=choice(state,id)
  const changed=favoriteFields.filter(key=>old?.[key]!==values[key])
  const social=structuredClone(directory(state)||{config:state.config,choices:{},pairs:{}})
  social.choices[id]={revision:randomUUID(),...values}
  for(const [key,pair] of Object.entries(social.pairs)){
    const i=key.split('/').indexOf(id)
    if(i>=0)pair.told[i]=pair.told[i].filter(k=>!changed.includes(k))
  }
  const clean=event=>{
    const i=event.pair.indexOf(id)
    if(!changed.includes(event.shares?.[i]?.key))return event
    return {...event,shares:event.shares.map((s,j)=>j===i?null:s)}
  }
  return {...state,social,events:state.events.map(clean),previous:state.previous?.map(clean)}
}

// Settle the encounter and the receipt in the same write as the four
// moderated lines. Only reveal one new interest per speaker per meeting.
export function shareFavorites(state,event,atStart=state){
  const {pair}=event
  const social=directory(state)||{config:state.config,choices:{},pairs:{}}
  const key=pairKey(pair)
  const old=social.pairs[key]||{count:0,told:[[],[]]}
  const next=structuredClone(old)
  const shares=pair.map((id,i)=>{
    if(choice(state,id)?.revision!==choice(atStart,id)?.revision)return null
    const options=favoriteFields.filter(k=>choice(state,id)?.[k])
    if(!options.length)return null
    const told=next.told[side(id,pair[1-i])]
    const field=options.find(k=>!told.includes(k))
    if(field)told.push(field)
    return {key:field||options[old.count%options.length],again:!field}
  })
  const shared=shares.some(Boolean)
  next.count++
  return {...state,social:{...social,pairs:{...social.pairs,[key]:next}},
    events:state.events.map(e=>shared&&e.id===event.id?{...e,shares}:e)}
}

function learnedLikes(state,from,to){
  const pair=known(state,from,to)
  const told=pair?.told[side(from,to)]
  if(!told?.length)return
  const values=choice(state,from)
  return Object.fromEntries(told.map(key=>[key,values[key]]))
}

export function friendship(state,me,peer){
  const likes=learnedLikes(state,peer,me),sharedLikes=learnedLikes(state,me,peer)
  if(!known(state,me,peer)?.count)return
  return {likes,sharedLikes,visits:known(state,me,peer).count}
}

export function disclosures(state,event){
  if(!event.shares)return []
  return event.shares.map((item,i)=>{
    const value=item&&learnedLikes(state,event.pair[i],event.pair[1-i])?.[item.key]
    return value?{...item,value}:null
  })
}

// Locally authored dialogue keeps private facts and even the shared labels
// out of the model request. Preserve alternating speakers in both directions.
export function sceneLines(state,event){
  const [a,b]=disclosures(state,event)
  if(!a&&!b)return event.lines
  const phrase=f=>likesText({[f.key]:f.value})
  const tell=f=>'Jag '+phrase(f)+'!'
  const ask=f=>({food:'Vad är din favoritmat?',hobby:'Vad gör du helst efter simningen?',color:'Vilken är din favoritfärg?',candy:'Vilket är ditt favoritgodis?'})[f.key]
  const remember=f=>'Jag minns att du '+phrase(f)+'!'
  const same=a&&b&&a.key===b.key&&a.value===b.value
  let extra
  if(a&&b&&a.again&&b.again)extra=same?['Minns du vad vi båda gillar?',remember(a)+' Jag också!']:[remember(b),remember(a)]
  else if(a?.again&&b)extra=[ask(b),tell(b)+' '+remember(a)]
  else if(b?.again&&a)extra=[remember(b)+' '+tell(a),'Nu vet jag vad vi båda gillar!']
  else if(a&&b)extra=[tell(a),same?'Jag också! Det har vi gemensamt.':tell(b)]
  else if(a)extra=a.again?['Minns du vad jag gillar?',remember(a)]:[tell(a),'Det ska jag komma ihåg till nästa gång!']
  else extra=b.again?[remember(b),'Du kom ihåg det!']:[ask(b),tell(b)]
  return [...event.lines,...extra]
}
