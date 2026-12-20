import { InboxIcon } from './swimmer-header.jsx'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { ImportantMessages } from './message-confirmations.jsx'
import { coachInfoReadKey, swimmerInboxSummary } from './coach-info.js'
import { GroupDirectory, GroupThread, unreadGroupMessages, useGroupChats } from './group-chat.jsx'
import OpenChatPanel, { useInfoChannel } from './open-chat-panel.jsx'
import PrivateChatReply, { privateThreadKey } from './private-chat-reply.jsx'
import PeppChannelPanel from './pepp-channel.jsx'
import ChatEmojiPicker from './chat-emoji-picker.jsx'
import { formatFeedDate } from './community-date.js'
import { applyPepReaction, pepKey } from './pep-chat.js'
import { useCommunityChannel } from './use-community-channel.js'

const KUDOS_OPTIONS = [
  ['great_job', 'Grymt jobbat idag! 💪'], ['great_energy', 'Bra energi! ⚡'],
  ['nice_technique', 'Snygg teknik! 🌊'], ['thanks', 'Tack för peppen! 🙌'],
  ['fun_together', 'Kul att träna med dig! 😊'], ['strong_effort', 'Stark insats! 🔥'], ['custom', 'Skriv eget peppmeddelande…'],
]
const GROUP_PEP_OPTIONS = [
  ['group_start', 'Nu kör vi! 🔥'], ['group_energy', 'Bra energi i gruppen idag ⚡'],
  ['group_great_job', 'Det blir ett grymt pass idag 💪'], ['group_build', 'Idag bygger vi vidare 🌊'],
  ['group_focus', 'Håll ihop hela vägen 🎯'], ['group_next', 'Ser fram emot nästa pass 🙌'],
  ['group_fun', 'Kul att simma med er! 😊'], ['custom', 'Skriv eget gruppmeddelande…'],
]

const noItems = []
const post = (request, code, body) => request('/api/community', code, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
})
const notifyPoints = () => window.dispatchEvent(new Event('simkoll-points-changed'))

function ChannelPlaceholder({ label, channel }) {
  return <section className="swimmer-message-channel channel-placeholder" aria-busy={channel.loading}>
    <p role="status">{channel.error || label}</p>
    {channel.error && <button type="button" className="secondary-button" onClick={() => channel.refresh().catch(() => {})}>Försök igen</button>}
  </section>
}

export const isMessageScreen = screen => ['coach-info','trainer-inbox','community','private-messages','group-chat'].includes(screen)

export const SwimmerInbox = React.createContext(null)

export function ImportantShortcut({onOpen}) {
  const inbox = React.useContext(SwimmerInbox)
  if (!inbox?.important) return null
  return <button type="button" className="swim-important-alert" onClick={()=>onOpen(inbox.thread)}>
    <span aria-hidden="true">!</span><strong>{inbox.important}</strong><b>Öppna →</b>
  </button>
}

export function MessageShortcut({onOpen}) {
  const inbox = React.useContext(SwimmerInbox)
  if (!inbox) return null
  const {count, badge, hint, prepare} = inbox
  return <button type="button" className="swim-inbox-card" data-unread={count>0} onPointerEnter={prepare} onPointerDown={prepare} onFocus={prepare}
    onClick={() => onOpen()}>
    <span className="swim-inbox-icon"><InboxIcon/></span>
    <span className="swim-inbox-text"><strong>Meddelanden</strong>{hint && <small>{hint}</small>}</span>
    {count>0 && <b className="swim-inbox-new">{badge} {count===1?'nytt':'nya'}</b>}
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 7 7-7 7"/></svg>
  </button>
}

// iOS can shrink the visible area without resizing the layout viewport.
function useInboxViewport(open) {
  const panel = useRef(null)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!open || !viewport) return
    const node = panel.current
    const resize = () => {
      if (viewport.scale !== 1) return
      const log = node.querySelector('.swim-channel:not([hidden]) > .swimmer-message-channel :is(.open-chat-messages,.pep-modern-messages), .group-chat-scroll')
      const atEnd = log && log.scrollHeight-log.scrollTop-log.clientHeight < 48
      node.style.height = viewport.height+'px'
      node.style.top = viewport.offsetTop+'px'
      if (atEnd) log.scrollTop = log.scrollHeight
    }
    resize()
    viewport.addEventListener('resize',resize)
    viewport.addEventListener('scroll',resize)
    return () => {
      viewport.removeEventListener('resize',resize)
      viewport.removeEventListener('scroll',resize)
    }
  },[open])
  return panel
}

// Keep requests and recent data local to the signed-in swimmer. A preview or
// pointer intent must never mark messages as read or mount an image gallery.
export function useSwimmerInbox({code,profile,screen,notices,request=apiRequest}) {
  const enabled = !!profile?.termsAccepted
  const home = enabled && screen==='home'
  const info = enabled && screen==='coach-info'
  const inbox = enabled && screen==='trainer-inbox'
  let since = '', lastRead = ''
  if (enabled) {
    try {
      lastRead = localStorage.getItem(coachInfoReadKey(profile.id))
      since = localStorage.getItem(coachInfoReadKey(profile.id)+'-at')
    } catch { /* The inbox still works without browser storage. */ }
  }
  const query = 'openChat=latest&summary=1' + (since ? '&since='+encodeURIComponent(since) : '')
  const preview = useCommunityChannel({code,request,channel:query,active:home,interval:60000})
  const directory = useGroupChats(code,request,home || (enabled && isMessageScreen(screen)))
  const groups = directory.data?.groups || noItems
  const unread = unreadGroupMessages(groups)
  const channel = useInfoChannel({code,active:info,request})
  const personal = useCommunityChannel({code,request,active:info || inbox,channel:'channel=trainer-private&includeConfirmations=true'})
  const prepare = () => {
    const previous = channel.data?.openChat?.messages
    const newer = preview.data?.latest?.id && previous && !previous.some(item=>item.id===preview.data.latest.id)
    void channel.refresh({maxAge:newer ? 0 : 10000}).catch(()=>{})
    void personal.refresh({maxAge:10000}).catch(()=>{})
  }
  if (!enabled) return null
  const summary = swimmerInboxSummary({preview:preview.data,lastRead,notices,groupCount:unread,confirmed:personal.data?.confirmed})
  return {...summary,prepare,directory,groups,unread,channel,personal,privateNotice:notices[0]}
}

export function SwimmerMessages({code,profile,screen,navigate,thread,onThread,groupId,
  onPrivateMessagesViewed,customPepEnabled=true,request=apiRequest}) {
  const panel = useInboxViewport(true)
  const info = screen==='coach-info'
  const inbox = screen==='trainer-inbox'
  const pep = screen==='community'
  const privatePep = screen==='private-messages'
  const inGroups = screen==='group-chat'
  const {prepare,directory,groups,unread,channel,personal,privateNotice} = React.useContext(SwimmerInbox)
  const messages = personal.data?.messages || noItems
  const groupList = inGroups && groupId && groups.length>1
  const back = () => navigate(groupList ? 'group-chat' : inbox ? 'coach-info' : privatePep ? 'community' : 'home')
  const goGroup = () => navigate('group-chat',groups.length===1 ? groups[0].id : null)
  return <section ref={panel} className="swimmer-chat-page swim-inbox" aria-label="Meddelanden">
    <header className="swim-inbox-heading">
      <button type="button" className="swim-inbox-back" onClick={back} aria-label={groupList ? 'Tillbaka till grupper' : inbox || privatePep ? 'Tillbaka' : 'Tillbaka till startsidan'}>
        <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
      </button>
      <h1>{inbox ? 'Privata dialoger' : privatePep ? 'Privat pepp' : 'Meddelanden'}</h1>
      {info && (messages.length>0 || privateNotice || personal.error || personal.data?.privateError) &&
        <button type="button" className="swim-private" onClick={()=>navigate('trainer-inbox')}>Privat{privateNotice && <b aria-label="Nytt meddelande"> •</b>}</button>}
      {pep && <button type="button" className="swim-private" onClick={()=>navigate('private-messages')}>Privat pepp</button>}
    </header>
    <nav className="swim-channels" aria-label="Meddelandekanaler">
      <button type="button" aria-pressed={info || inbox} onClick={()=>navigate('coach-info')}>Tränarinfo</button>
      <button type="button" aria-pressed={pep || privatePep} onClick={()=>navigate('community')}>Peppflöde</button>
      {(groups.length>0 || inGroups || directory.error) && <button type="button" aria-pressed={inGroups} onClick={goGroup}>Grupper{unread>0 && <b>{unread>99 ? '99+' : unread}</b>}</button>}
    </nav>
    <div className="swim-channel" hidden={!info && !inbox}>
      {(info || inbox) && personal.error && <p role="status">Privata svar och bekräftelser kunde inte hämtas. <button className="text-button" type="button" onClick={prepare}>Försök igen</button></p>}
      <ImportantMessages code={code} request={request} channel={personal}>
        {inbox && <section className="trainer-thread-list swim-channel-scroll" aria-label="Privata dialoger">
          {messages.map(item => <TrainerPrivateCard key={item.id} item={item} onOpen={onThread}/>)}
          {personal.data?.privateError && <p role="status">Kunde inte uppdatera privata meddelanden. <button type="button" className="text-button" onClick={() => personal.refresh({force:true}).catch(()=>{})}>Försök igen</button></p>}
          {!messages.length && !personal.error && !personal.data?.privateError && <p role="status">{personal.loading?'Hämtar dialoger…':'Inga privata dialoger ännu.'}</p>}
        </section>}
        <div className="swim-channel" hidden={!info}>
          <OpenChatPanel code={code} profileId={profile.id} active={info && !thread} channel={channel} request={request} onOpenThread={onThread} />
        </div>
        {thread && <PrivateChatReply key={privateThreadKey(thread)} thread={thread} code={code} request={request} onViewed={onPrivateMessagesViewed} onClose={() => onThread(null)} />}
      </ImportantMessages>
    </div>
    <div className="swim-channel" hidden={!pep}>
      <SwimmerClubFeed active={pep} code={code} profileId={profile.id} request={request} customPepEnabled={customPepEnabled} />
    </div>
    <div className="swim-channel-scroll" hidden={!privatePep}>
      <SwimmerPrivatePep active={privatePep} code={code} profileId={profile.id} request={request} customPepEnabled={customPepEnabled} />
    </div>
    {inGroups && <div className="swimmer-group-chat">
      {groupId ? <GroupThread key={groupId} code={code} request={request} groupId={groupId}
        onRead={directory.onRead} onUnavailable={()=>{navigate('group-chat');void directory.refresh({force:true}).catch(()=>{})}}/>
        : <div className="swim-channel-scroll">
          {directory.error && <p role="status">Kunde inte uppdatera grupper. <button type="button" className="text-button" onClick={()=>directory.refresh().catch(()=>{})}>Försök igen</button></p>}
          {groups.length ? <GroupDirectory groups={groups} onSelect={id=>navigate('group-chat',id)}/>
            : !directory.error && <p role="status">{directory.loading?'Hämtar grupper…':'Du har inga aktiva gruppchattar.'}</p>}
        </div>}
    </div>}
  </section>
}

function TrainerPrivateCard({ item, onOpen }) {
  return <button type="button" className="trainer-thread-open" aria-haspopup="dialog" onClick={() => onOpen(item.thread)}>
    <span>{item.important && <b className="important-badge">Viktigt</b>}{item.content}</span><small>{formatFeedDate(item.createdAt)} · Öppna dialog →</small>
  </button>
}

function SwimmerClubFeed({ active, code, profileId, request, customPepEnabled }) {
  const channel = useCommunityChannel({ code, request, active, channel: 'channel=club' })
  const { setData } = channel
  const items = channel.data?.items || noItems
  const [reactionBusy, setReactionBusy] = useState(false)
  const [error, setError] = useState('')
  const reacting = useRef(false)
  const pendingPoints = useRef(new Set())
  const pendingId = items.find(item => item.sender?.id === profileId && item.moderationStatus === 'pending')?.id

  useEffect(() => {
    if (!active || !pendingId) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const state = await request(`/api/community?pepStatus=${encodeURIComponent(pendingId)}`, code, { retry: false, signal: controller.signal })
        if (controller.signal.aborted || state.status === 'pending') return
        setData(current => ({ ...current, items: current.items.map(item =>
          item.type === 'group' && item.id === pendingId && item.moderationStatus === 'pending' ? {
            ...item, moderationStatus: state.status, pointEligible: state.pointEligible,
            content: state.status === 'rejected' ? '' : item.content,
            moderationMessage: state.status === 'rejected' ? state.message : null,
          } : item,
        ) }))
      } catch { /* The next visible poll retrieves the final status. */ }
    }, 2200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [active, code, pendingId, request, setData])

  useEffect(() => {
    let pointsChanged = false
    for (const item of items) {
      if (item.type !== 'group' || !pendingPoints.current.has(item.id)) continue
      const approved = item.moderationStatus === 'approved' && item.pointEligible === false
      if (approved || item.moderationStatus === 'rejected') pendingPoints.current.delete(item.id)
      if (approved) pointsChanged = true
    }
    if (pointsChanged) notifyPoints()
  }, [items])

  const send = async body => {
    const result = await post(request, code, body)
    if (result.message) {
      const saved = { ...result.message, pointEligible: result.pointEligible === true }
      if (result.moderationPending && result.pointEligible) pendingPoints.current.add(saved.id)
      setData(current => {
        const quoted = saved.reply && current.items.find(item => pepKey(item) === pepKey(saved.reply))
        const message = quoted ? {
          ...saved, reply: { ...saved.reply, senderName: quoted.sender?.displayName || 'Tränarna', content: quoted.content?.slice(0, 160) },
        } : saved
        return { ...current, items: [...current.items.filter(item => pepKey(item) !== pepKey(message)), message] }
      })
    }
    if (result.awardedPoints) notifyPoints()
    return result
  }

  const react = async body => {
    if (reacting.current) return
    reacting.current = true
    setReactionBusy(true)
    setError('')
    try {
      const result = await post(request, code, { action: 'toggle-reaction', ...body })
      setData(current => ({ ...current, items: applyPepReaction(current.items, body, result.reacted) }))
    } catch (failure) { setError(failure.message) }
    finally { reacting.current = false; setReactionBusy(false) }
  }

  if (!channel.data) return <ChannelPlaceholder label="Hämtar peppflödet…" channel={channel} />
  return <>
    {(error || channel.error) && <p className="form-error" role="status">{error || 'Kunde inte uppdatera peppflödet. Senast hämtade inlägg visas.'}</p>}
    <PeppChannelPanel items={items} profileId={profileId} active={active}
      customPepEnabled={customPepEnabled} templates={GROUP_PEP_OPTIONS} EmojiPicker={ChatEmojiPicker}
      onSend={send} onReact={react} reactionBusy={reactionBusy} />
  </>
}

function SwimmerPrivatePep({ active, code, profileId, request, customPepEnabled }) {
  const channel = useCommunityChannel({ code, request, active, channel: 'channel=swimmer-private' })
  const [recipientId, setRecipientId] = useState('')
  const [content, setContent] = useState('')
  const [templateKey, setTemplateKey] = useState('great_job')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const selectedTemplate = !customPepEnabled && templateKey === 'custom' ? 'great_job' : templateKey

  const send = async event => {
    event.preventDefault()
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setStatus('')
    try {
      await post(request, code, { mode: 'private', recipientId, templateKey: selectedTemplate, content: selectedTemplate === 'custom' ? content : undefined })
      setStatus('Peppen är skickad! +1 poäng')
      setRecipientId('')
      setContent('')
      notifyPoints()
      void channel.refresh({ force: true }).catch(() => {})
    } catch (failure) { setStatus(failure.message) }
    finally { sending.current = false; setBusy(false) }
  }

  const remove = async id => {
    if (!window.confirm('Ta bort ditt privata meddelande?')) return
    try {
      await post(request, code, { action: 'delete-private-message', id })
      channel.setData(current => ({ ...current, messages: current.messages.filter(item => item.id !== id) }))
    } catch (failure) { setStatus(failure.message) }
  }

  if (!channel.data) return active ? <ChannelPlaceholder label="Hämtar din privata pepp…" channel={channel} /> : null
  const { privateKudos, messages, recipients } = channel.data
  return <div className="community-layout">
    <section className="feed-column" aria-label="Din privata historik">
      {channel.error && <p role="status">Kunde inte uppdatera. Senast hämtade meddelanden visas.</p>}
      {privateKudos.length ? <div className="feed-list">
        {privateKudos.map(item => <article className="feed-item private-post" key={item.id}>
          <span aria-hidden="true">{item.sender.emoji}</span>
          <div>
            <strong>{item.sender.id === profileId ? `Du → ${item.recipient.emoji} ${item.recipient.displayName}` : `${item.sender.displayName} → dig`}</strong>
            <p>{item.content}</p>
            <small>🔒 Privat · {formatFeedDate(item.createdAt)}</small>
          </div>
        </article>)}
      </div> : <p className="empty">Du har ingen privat pepp ännu.</p>}
      {messages.length > 0 && <section className="private-messages">
        <h2>Privata meddelanden</h2>
        {messages.map(item => <article key={item.id}>
          <span aria-hidden="true">✉️</span>
          <div><strong>{item.fromCoach ? 'Tränarna → dig' : 'Du → tränarna'}</strong>
            <p>{item.content}</p><small>{formatFeedDate(item.createdAt)}</small>
          </div>
          {item.toCoach && !item.fromCoach && <button type="button" className="text-button danger-text" onClick={() => remove(item.id)}>Ta bort</button>}
        </article>)}
      </section>}
    </section>
    <aside className="kudos-panel">
      <h2>Skicka privat pepp</h2>
      <p>Skicka en hälsning till en simmarkompis. De första fyra peppen per dag ger poäng, inklusive den öppna kanalen.</p>
      <form onSubmit={send}>
        <label>Till
          <select required value={recipientId} onChange={event => setRecipientId(event.target.value)}>
            <option value="">Välj simmare…</option>
            {recipients.map(item => <option key={item.id} value={item.id}>{item.emoji} {item.displayName}</option>)}
          </select>
        </label>
        <label>Hälsning
          <select value={selectedTemplate} onChange={event => setTemplateKey(event.target.value)}>
            {KUDOS_OPTIONS.filter(([key]) => customPepEnabled || key !== 'custom').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {selectedTemplate === 'custom' && <label>Eget peppmeddelande
          <textarea required maxLength={300} placeholder="Skriv något schysst till din kompis…" value={content} onChange={event => setContent(event.target.value)} />
          <small>Texten kontrolleras innan den skickas.</small>
        </label>}
        <button type="submit" className="primary-button" disabled={busy || !recipientId}>{busy ? 'Skickar…' : 'Skicka pepp →'}</button>
        {status && <small className="kudos-status" role="status">{status}</small>}
      </form>
    </aside>
  </div>
}
