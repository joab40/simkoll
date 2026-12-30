import { StudioContext } from './legends-studio-context.js'
import { ViewTiming } from './legends-view-timing.js'
import { gameReads, gameTimings } from './legends-session.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { LEGENDS_CHOICES, LEGENDS_SUGGESTION_LIMIT } from '../shared/swim-legends.js'
import { startVisiblePolling } from './visible-refresh.js'
import { cardReader } from './legends-card-reader.js'
import { showReplayShortcut } from './swim-replay-setting.js'
import { useEnergyDay } from './legends-energy-day.js'
import { readSeenNotifications } from './swimmer-notification-state.js'
import { apiRequest } from './api-request.js'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import BetaFeedback from './legends-feedback.jsx'
import './swim-legends.css'

export const legendsUrl = '/api/points?legends=true'
export const sendLegends = (code, body) => apiRequest(legendsUrl, code, {
  method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
})

export function useLegendsPreview(code, enabled, profileId, target, onRead) {
  const [preview, setPreview] = useState(null)
  const [revision, refresh] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [dismissed, setDismissed] = useState(null)
  const [thanked, setThanked] = useState(null)
  const handled = useRef(null)
  useEffect(() => {
    if (!enabled) { setPreview(null); return }
    const controller = new AbortController()
    const stop = startVisiblePolling(async () => {
      try {
        const data = await apiRequest(legendsUrl+'&duels=1', code, { signal:controller.signal })
        if (!controller.signal.aborted) setPreview({ profileId, data:data.preview, beta:data.beta === true, duelCount:data.duelCount||0, target })
      } catch (e) {
        if (!controller.signal.aborted && e.status === 403) setPreview(null)
      }
    }, 180000)
    return () => { controller.abort(); stop() }
  }, [code, enabled, revision, profileId, target])
  const current = enabled && preview?.profileId === profileId ? preview : null
  const poll = current?.data
  const id = poll ? 'legends-' + poll.revision + (poll.personalInvite ? '-personal' : '') : null
  const unread = Boolean(poll?.inviteAt) && dismissed !== id && !readSeenNotifications(profileId).has(id)
  const invited = Boolean(poll?.inviteAt && (!poll.choice || (poll.personalInvite && unread)))
  const notice = unread ? {
    id, type:'legends', icon:'🏊', title:poll.personalInvite ? 'Din tränare tipsar om Swim Legends' : 'Vad tycker du om Swim Legends?',
    text:poll.choice ? 'Se spelidén och ditt tidigare svar.' : 'Se hur spelet skulle fungera och rösta.', createdAt:poll.inviteAt,
  } : null
  function read(ids) {
    if (ids.includes(id)) setDismissed(id)
    onRead(ids)
  }
  function show() {
    if (unread) read([id])
    setDialog(id)
  }
  useEffect(() => {
    if (!target?.revision || current?.target !== target || handled.current === target) return
    handled.current = target
    if (poll?.revision === target.revision) show()
  }, [target, current])
  function voted(choice) {
    if (invited) setThanked(id)
    setDialog(null)
    setPreview(prev => prev?.data?.revision === poll.revision ? {
      ...prev, data:{...prev.data, inviteAt:null, choice, total:prev.data.total + (prev.data.choice ? 0 : 1)},
    } : prev)
    refresh(n => n+1)
  }
  return [poll, () => refresh(n => n + 1), current?.beta, {
    invited, thanked:Boolean(poll?.choice && thanked === id), notice, show, read,duelCount:current?.duelCount||0,
    open:Boolean(id && id===dialog), close:()=>setDialog(null), voted,
  }]
}

export function LegendsInviteCard({ onOpen, answered }) {
  const Card = onOpen ? 'button' : 'div'
  return <Card className="legends-spotlight" {...(onOpen ? {type:'button', onClick:onOpen, 'aria-haspopup':'dialog'} : {})}>
    <img alt="" src="/swim-legends-studio.jpg" />
    <span><small>Spelidé från tränarna</small>
      <strong>Swim Legends</strong>
      <span>Tänk om din träning i Simkoll kunde hjälpa din egen spelfigur att tävla i klubbens KM?</span>
      <b>{answered ? 'Se spelidén och ditt svar' : 'Se spelidén och rösta'} <span aria-hidden="true">→</span></b>
    </span>
  </Card>
}

// Vite remembers preload attempts, including failed stylesheets. Keep that
// failure until a reload so reopening the card cannot launch an unstyled game.
let careerModule
function loadCareer() {
  return careerModule ??= import('./legends-career.jsx').catch(() => null)
}

function prepareHall() {
  const network=navigator.connection
  if(!network?.saveData&&!['2g','slow-2g'].includes(network?.effectiveType))void loadCareer()
}

export function LegendsBeta({ code, profileId, refresh, active, duelCount,duelOpen,avatarReader,workout }) {
  const feedbackScreen = useRef('entry')
  const [preview,setPreview]=useState(null)
  const [activity,setActivity]=useState(null)
  const saving=useRef(false)
  const trainedAt=useRef(-Infinity)
  const [replayShortcut]=useState(()=>showReplayShortcut(profileId))
  const [attempt,retry]=useState(0)
  const [game, setGame] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const closeGuard = useRef(null)
  const playerUrl = legendsUrl + '&player=' + encodeURIComponent(profileId)
  const day=useEnergyDay(!active||!!game)
  const timing=useMemo(()=>gameTimings(batch=>apiRequest(playerUrl,code,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(batch),keepalive:true,
  }),window.matchMedia('(pointer: coarse)').matches?'mobile':'desktop'),[playerUrl,code])
  useEffect(()=>{
    const visibility=()=>timing.visible(!document.hidden)
    visibility()
    document.addEventListener('visibilitychange',visibility)
    return ()=>{document.removeEventListener('visibilitychange',visibility);timing.visible(false)}
  },[timing])
  useEffect(()=>{
    if(!game)return
    const reset=()=>{if(document.hidden)game.reads.clear()}
    document.addEventListener('visibilitychange',reset)
    return ()=>{document.removeEventListener('visibilitychange',reset);game.reads.clear()}
  },[game])
  // Share the first read with a fast swipe. A new profile, game session or
  // energy day gets its own request and never reuses a previous snapshot.
  const reader=useRef(null)
  const revoke=useRef(refresh)
  useEffect(()=>{revoke.current=refresh},[refresh])
  useEffect(()=>{
    if(game||workout)return
    const request=cardReader(async(signal,change)=>{
      try{
        const query=change?.addedSessionId?'&addedSessionId='+encodeURIComponent(change.addedSessionId):''
        const painted=change?undefined:timing.start('avatar')
        const [{card,receipt},module]=await Promise.all([
          change?.card?change:timing.read('card',onServerTiming=>apiRequest(playerUrl+'&card=1'+query,code,{signal,onServerTiming})),
          import('./legends-avatar-card.jsx').catch(()=>null),
        ])
        if(card===undefined)throw new Error()
        if(card&&!module)throw new Error()
        if(!signal.aborted)setPreview(prev=>{
          // A balance refresh should never tear down the prepared avatar.
          if(card&&prev?.card&&JSON.stringify(prev.card.model)===JSON.stringify(card.model)){
            return {card:{...card,model:prev.card.model},Component:module.default}
          }
          return {card,Component:module?.default,painted}
        })
        if(!signal.aborted&&change)return card?{receipt,balance:card.energy}:null
      }catch(e){
        if(signal.aborted)return
        setPreview({failed:true})
        if(e.status===403)revoke.current()
        throw e
      }
    })
    reader.current=request
    if(avatarReader)avatarReader.current=request
    return ()=>{
      if(avatarReader?.current===request)avatarReader.current=null
      if(reader.current===request)reader.current=null
      request.dispose()
    }
  },[game,attempt,playerUrl,code,day,avatarReader,workout,timing])
  useEffect(()=>{
    if(active&&!game)return startVisiblePolling(()=>reader.current.refresh(),180000)
  },[active,game,attempt,playerUrl,code,day])
  function close() {
    if (!closeGuard.current || closeGuard.current()) { setGame(null);refresh() }
  }
  const chatFor=player=>async(body,signal)=>{
    const data=await apiRequest(playerUrl,code,{
      method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...body,action:['avatar-memory','room-favorites'].includes(body.action)?body.action:'live-chat',gameId:player.gameId}),
    })
    if(body.action==='room-favorites')reader.current?.afterSession().catch(()=>{})
    if(!signal?.aborted&&body.action==='avatar-memory'&&body.mode==='save'&&data?.facts)
      setPreview(prev=>prev?.card?.liveChat&&prev.card.gameId===player.gameId?
        {...prev,card:{...prev.card,myDay:{...prev.card.myDay,taught:data.taught}}}:prev)
    return data
  }
  async function save(body) {
    return timing.read(body.action,onServerTiming=>apiRequest(playerUrl, code, {
      method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),onServerTiming,
    }))
  }
  const [opening, setPending] = useState(false)
  const pending=opening||!!activity?.pending
  const [error, setError] = useState('')
  async function act(size) {
    const request=reader.current
    if(!active||!request||pending||saving.current||game)return
    const {quick,gameId}=preview.card
    const price=size==='feed'?{energy:quick.feed}:quick.coach?.[size]
    if(!price?.energy||size!=='feed'&&performance.now()-trainedAt.current<600)return
    saving.current=true
    setError('')
    setActivity({pending:size})
    try {
      const {card,result}=await save({action:size==='feed'?'card-feed':'card-train',size,gameId,
        revision:quick.revision,day:quick.day,...price})
      if(!card||!result)throw new Error()
      if(size!=='feed')trainedAt.current=performance.now()
      await request.afterAction(card)
      setActivity(request===reader.current?{result}:null)
    }catch(e){
      if(request===reader.current){
        if(e.status===403)refresh()
        else await request.afterSession().catch(()=>{})
      }
      setActivity({error:e.status?e.message:'Svaret saknas. Kontrollera saldot innan du försöker igen.'})
    }finally{saving.current=false}
  }
  useEffect(()=>{
    if(!activity||activity.pending)return
    if(!active||game){setActivity(null);return}
    const timer=setTimeout(()=>setActivity(null),8000)
    return ()=>clearTimeout(timer)
  },[activity,active,game])
  async function open(initialDuel,initialTip) {
    if(saving.current)return
    setPending(true); setError('')
    try {
      const opened=timing.start('play')
      const [data, module] = await Promise.all([
        timing.read('player',onServerTiming=>apiRequest(playerUrl,code,{onServerTiming})),loadCareer(),
      ])
      if (!Object.hasOwn(data, 'player')) throw new Error('Ditt spelkonto kunde inte läsas. Försök igen.')
      if (workout&&!data.player) throw new Error('Skapa först en simmare i Swim Legends.')
      if (!module) { setLoadFailed(true); return }
      // Keep only an identical appearance from the card. Balances, skills,
      // permissions and all other player data come from the new response.
      const card=preview?.card
      const player=card?.model && card.gameId===data.player?.gameId &&
        JSON.stringify(card.model)===JSON.stringify(data.player?.model)
        ? {...data.player,model:card.model} : data.player
      setGame({ opened,reads:gameReads(save,player?.gameId,timing.hit),Career:module.default, player,studio:data.studio,liveChat:data.liveChat===true,initialDuel,initialTip })
    } catch (e) {
      setError(e.message)
      if (e.status === 403) refresh()
    } finally { setPending(false) }
  }
  const handledDuel=useRef(null)
  useEffect(()=>{
    if(!duelOpen||handledDuel.current===duelOpen||pending)return
    handledDuel.current=duelOpen
    if(!game)open(duelOpen.duel)
    else setGame(current=>({...current,duelLink:duelOpen}))
  },[duelOpen,pending,game])
  const dialog=game && createPortal(<ChatReadDialog title="Swim Legends" eyebrow={<BetaFeedback save={save} screen={feedbackScreen}/>} className="legends-dialog"
    closeLabel="Stäng Swim Legends" onClose={close}>
    <ViewTiming.Provider value={timing}>
    <StudioContext.Provider value={{studio:game.studio,ask:game.liveChat&&game.player?chatFor(game.player):null}}>
      <game.Career accountId={'swimmer-' + profileId} initialPlayer={game.player} initialTip={game.initialTip} initialDuel={game.initialDuel} duelLink={game.duelLink} save={game.reads.save} opened={game.opened}
        feedbackScreen={feedbackScreen} closeGuard={closeGuard} onRevoked={refresh} />
    </StudioContext.Provider>
    </ViewTiming.Provider>
  </ChatReadDialog>, document.body)
  if(workout)return <>
    <button className="secondary-button" type="button" disabled={pending||loadFailed}
      onClick={()=>open(undefined,{screen:'replay',options:{workout}})}>{pending?'Öppnar…':'Visa i Passreplay 3D →'}</button>
    {(error||loadFailed)&&<p role="alert">{error||'Ladda om Simkoll och försök igen.'}</p>}
    {dialog}
  </>
  const action=<div className="legends-launch">
      {replayShortcut&&preview?.card&&!loadFailed&&<button type="button" className="legends-duel-count"
        disabled={pending} onClick={()=>open(undefined,{screen:'replay'})}>Passreplay 3D · Garmin →</button>}
      {!!duelCount&&<button type="button" className="legends-duel-count" disabled={pending} onClick={()=>open(true)}>
        Utmaningar <b>{duelCount}</b></button>}
      {loadFailed ? <>
        <p role="alert">Spelet kunde inte laddas. Ladda om Simkoll och öppna spelet igen.</p>
        <div className="legends-ballot-actions">
          <button type="button" onClick={() => window.location.reload()}>Ladda om Simkoll</button>
        </div>
      </> : <button className="legends-play" type="button" onPointerEnter={prepareHall} onFocus={prepareHall} onClick={()=>open()} disabled={pending}>
        {opening ? 'Öppnar…' : preview?.card===null ? 'Skapa min simmare' : 'Till simhallen'} <span aria-hidden="true">→</span>
      </button>}
      {error && <p role="alert">{error}</p>}
    </div>
  return <>
    <header className="sl-beta-header">
      <strong>Swim Legends</strong>
      <BetaFeedback save={save}/>
    </header>
    <div className="legends-account">
    {preview?.card?<preview.Component card={preview.card} painted={preview.painted} ask={preview.card.liveChat?chatFor(preview.card):null} duelCount={duelCount} active={active&&!game} profileId={profileId} act={act} activity={activity}
      disabled={pending||loadFailed} choose={tip=>open(undefined,tip)}>{action}</preview.Component>:
      <div className="legends-entry" aria-busy={active&&!preview}>
        {preview?.card===null&&<img src="/swim-legends-studio.jpg" alt="" loading="lazy" />}
        <div>
          {preview?.failed?<p role="alert">Kunde inte visa din simmare. <button type="button" onClick={()=>retry(n=>n+1)}>Försök igen</button></p>:
            preview?<><h3>Vem vill du vara i bassängen?</h3><p>Välj din grundfigur och ditt favoritsimsätt. Du kan ändra utseendet senare.</p></>:
            <p role="status" className="sl-preparing">Hämtar din simmare…</p>}
          {action}
        </div>
      </div>}
    </div>
    {dialog}
  </>
}

export function LegendsPreview({ description, images, choice, onVote, busy, error, onRetry, total }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(false)
  const gallery = images?.length ? images : ['/swim-legends-studio.jpg']
  const active = index < gallery.length ? index : 0
  const alt = images?.length ? 'Swim Legends, bild ' + (active + 1) : 'Swim Legends med fyra juniorer från Sverige, Japan, Brasilien och Finland vid bassängen'
  const controls = gallery.length > 1 && <div className="legends-gallery">
    {gallery.map((_, i) => <button key={i} type="button" aria-pressed={i === active} onClick={() => setIndex(i)}>Bild {i + 1}</button>)}
  </div>
  return <section className="legends-preview" aria-label="Swim Legends">
    {images ? <button className="legends-cover" type="button" aria-label="Förstora bild" onClick={() => setZoom(true)}>
      <img loading="lazy" decoding="async" src={gallery[active]} alt={alt} /><span aria-hidden="true">⤢</span>
    </button> : <div className="legends-placeholder">Hämtar bilder…</div>}
    {controls}
    <div className="legends-copy">
      <small>Spelidé · Swim Legends{total > 0 && (' · ' + total + (total === 1 ? ' röst' : ' röster'))}</small>
      <p>{description}</p>
      <ol className="legends-steps">
        <li><b>Skapa din simmare</b>Välj stil och favoritsimsätt.</li>
        <li><b>Träna i spelet</b>Dina pass i Simkoll hjälper din figur att utvecklas. Öva starter i minispel.</li>
        <li><b>Tävla med klubben</b>Simma KM eller kör lagkapp med tre kompisar.</li>
      </ol>
      <h3>Vill du spela Swim Legends?</h3>
      <p className="legends-vote-hint">Din röst är ingen anmälan.</p>
      <div className="legends-answers" role="group" aria-label="Rösta om Swim Legends">
        {Object.entries(LEGENDS_CHOICES).map(([id, label]) => <button key={id} type="button"
          disabled={!onVote || busy} aria-pressed={choice === id} onClick={() => onVote(id)}>
          {choice === id && '✓ '}{label}
        </button>)}
      </div>
      {error ? <p role="alert">{error} {onRetry && <button type="button" onClick={onRetry}>Hämta igen</button>}</p> :
        <p role="status">{!onVote ? 'Exempel · Inga röster sparas här.' : !images ? 'Hämtar bilder…' : busy ? 'Sparar din röst…' : choice ?
          'Du kan ändra ditt svar.' : 'Tränarna ser bara antalet röster per svar.'}</p>}
    </div>
    {zoom && <ChatReadDialog title="Swim Legends" className="legends-zoom" closeLabel="Stäng bilden" onClose={() => setZoom(false)}>
      <img src={gallery[active]} alt={alt} />{controls}
    </ChatReadDialog>}
  </section>
}

// Keep the draft and pending save alive when the voter closes the dialog.
function Suggestion({ code, preview, refresh }) {
  const [saved, setSaved] = useState(preview.suggestion ?? '')
  const [draft, setDraft] = useState(saved)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(text) {
    if (pending) return
    setPending(true); setError(null); setMessage('')
    try {
      const result = await sendLegends(code, {action:'suggest', revision:preview.revision, suggestion:text})
      setSaved(result.suggestion)
      setDraft(result.suggestion)
      setOpen(false)
      setMessage(result.suggestion ? 'Tack för din idé!' : 'Förslaget är borttaget. Din röst är kvar.')
    } catch (e) { setError(e) }
    finally { setPending(false) }
  }
  return <>
    <button className="legends-feedback-button" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {saved ? 'Mitt förslag' : 'Lämna förslag'}
    </button>
    <span className="sr-only" role="status">{message}</span>
    {open && createPortal(<ChatReadDialog title="Din idé" className="legends-poll-dialog"
      closeLabel="Stäng förslaget" onClose={() => setOpen(false)}>
      <div className="legends-suggestion">
        <label>Vad vill du ha med i spelet? <span>Frivilligt</span>
          <textarea maxLength={LEGENDS_SUGGESTION_LIMIT} rows={3} disabled={pending} value={draft}
            placeholder="Jag skulle vilja tävla i lagkapp med mina kompisar…"
            onChange={event => { setDraft(event.target.value); setMessage(''); setError(null) }} />
        </label>
        <div><small>Tränarna ser texten utan namn. Undvik personuppgifter.</small>
          <span>{draft.length}/{LEGENDS_SUGGESTION_LIMIT}</span></div>
        <div>
          {saved && <button type="button" disabled={pending} onClick={() => submit('')}>Ta bort förslag</button>}
          <button type="button" disabled={pending || !draft.trim() || draft.trim() === saved} onClick={() => submit(draft.trim())}>
            {pending ? 'Sparar…' : !saved ? 'Skicka förslag' : saved === draft.trim() ? '✓ Sparat' : 'Spara ändringar'}
          </button>
        </div>
        {error && <p role="alert">{error.message} {error.status === 409 && <button type="button" onClick={refresh}>Hämta igen</button>}</p>}
      </div>
    </ChatReadDialog>, document.body)}
  </>
}

export function LegendsVote({ code, preview, refresh, active, invite, compact=false }) {
  const { open, show, close, voted } = invite
  const [images, setImages] = useState(preview.imageCount ? null : [])
  const choice = preview.choice
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (((!active || compact) && !open) || images) return
    const controller = new AbortController()
    apiRequest(legendsUrl + '&images=' + preview.revision, code, {signal:controller.signal}).then(data => {
      if (controller.signal.aborted) return
      if (data.images) setImages(data.images)
      else refresh()
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [active, compact, open, images, code, preview.revision, retry])
  async function vote(answer) {
    if (busy || choice === answer) return
    setBusy(true); setError('')
    try {
      const result = await sendLegends(code, {action:'vote', revision:preview.revision, choice:answer})
      voted(result.choice)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const total = preview.total
  return <div className={compact?'legends-poll-strip':'legends-ballot'}>
    {compact?<div className="legends-ballot-actions">
      <button type="button" onClick={show} aria-haspopup="dialog">{choice?'Spelidé och svar':'Se spelidén och rösta'}</button>
      {choice && typeof preview.suggestion === 'string' && <Suggestion code={code} preview={preview} refresh={refresh} />}
    </div>:<>
    <button type="button" className="legends-ballot-art" onClick={show} aria-label="Visa spelidén" aria-haspopup="dialog">
      {images ? <img src={images[0] || '/swim-legends-studio.jpg'} draggable="false" alt="" loading="lazy" decoding="async" /> : 'Swim Legends'}
    </button>
    <div className="legends-ballot-summary">
      <small>Spelidé · {total} {total === 1 ? 'röst' : 'röster'}</small>
      <h3 role="status">{choice ? '✓ Ditt svar: ' + LEGENDS_CHOICES[choice] : 'Vill du spela Swim Legends?'}</h3>
      <div className="legends-ballot-actions">
        <button type="button" onClick={show} aria-haspopup="dialog">
          {choice ? 'Ändra svar' : 'Läs mer och rösta →'}
        </button>
        {choice && typeof preview.suggestion === 'string' && <Suggestion code={code} preview={preview} refresh={refresh} />}
      </div>
    </div></>}
    {open && createPortal(<ChatReadDialog title="Swim Legends" className="legends-poll-dialog"
      closeLabel="Stäng omröstningen" onClose={close}>
      <LegendsPreview description={preview.description} images={images} choice={choice} onVote={vote} total={total}
        busy={busy || !images} error={error} onRetry={() => { setError(''); setRetry(n => n+1); refresh() }} />
    </ChatReadDialog>, document.body)}
  </div>
}
