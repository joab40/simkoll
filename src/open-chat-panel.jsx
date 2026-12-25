import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { chatBackgroundUrl } from './chat-background.js'
import { coachInfoReadKey, markCoachMessageRead } from './coach-info.js'
import PrivateChatReply, { privateThreadKey } from './private-chat-reply.jsx'
import { MessageConfirmation } from './message-confirmations.jsx'
import OpenChatReadDetails from './open-chat-read-details.jsx'
import ChatReadDialog from './chat-read-dialog.jsx'
import ChatEmojiPicker from './chat-emoji-picker.jsx'
import { DraftImages, ImportantButton, ImportantNote, useImportantNotice, ImagePicker, InfoImages, useInfoImages, uploadInfoImages } from './coach-info-images.jsx'
import { infoImageLabel } from '../shared/coach-info-images.js'
import { formatFeedDate } from './community-date.js'
import { useCommunityChannel } from './use-community-channel.js'
import { useOpenChatEngagement } from './use-open-chat-engagement.js'
import './open-chat-engagement.css'

const emptyChat = { enabled: false, messages: [] }

function PrivateThreadPreview({ name, latest, unread, onOpen, standalone = false }) {
  return <button type="button" className="private-thread-reply coach-thread-preview" aria-haspopup="dialog" onClick={onOpen}>
    <strong>{latest.important && <b className="important-badge">Viktigt</b>}🔒 Privat {standalone ? 'med' : 'dialog med'} {name}</strong>
    {unread && <small className="coach-private-unread">Oläst</small>}
    <span className="private-question-content">{latest.content}</span>
    <span className="coach-thread-meta">
      <small>{latest.senderRole === 'swimmer' ? name : 'Tränarna'} · {formatFeedDate(latest.createdAt)}</small>
      <small>Öppna dialog →</small>
    </span>
  </button>
}

function MessageEngagement({ item, coach, engagement, onShowReaders }) {
  const { seenCount, recipientCount, likeCount, liked } = item.engagement
  return <span className="info-message-engagement">
    {coach && Number.isInteger(recipientCount)
      ? <button type="button" className="info-seen-button" aria-haspopup="dialog" onClick={onShowReaders}
          aria-label={`Sett av ${seenCount} av ${recipientCount} simmare. Visa vilka som saknar en visning.`}>Sett av {seenCount} / {recipientCount} <span aria-hidden="true">›</span></button>
      : <small className="info-seen" aria-label={`Sett av ${seenCount} simmare`}>Sett av {seenCount}</small>}
    {coach
      ? <span className="info-like-count" aria-label={`${likeCount} tummar upp`}>👍 {likeCount}</span>
      : <button type="button" className="info-like-button" aria-pressed={liked} disabled={engagement.likingId !== null}
          aria-label={`${liked ? 'Ta bort gilla' : 'Gilla meddelandet'}. ${likeCount} tummar upp`}
          onClick={() => engagement.toggleLike(item)}><span aria-hidden="true">👍</span>{likeCount > 0 && likeCount}</button>}
  </span>
}

const mergeChat = (current, data) => {
  const next = data.openChat || emptyChat
  const visible = next.messages || []
  const pending = (current?.openChat?.messages || []).filter(item => item.pending && !visible.some(loaded => loaded.id === item.id))
  const privateThreads = next.privateThreadsWarning ? current?.openChat?.privateThreads : next.privateThreads
  return { ...data, openChat: { ...next, privateThreads, messages: [...visible, ...pending].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) } }
}

export function useInfoChannel({ code, active, request, coach = false }) {
  return useCommunityChannel({ code, channel: 'openChat=true', active, request, merge: mergeChat, refreshOnPrivateChange: coach })
}

function ManagedInfoPanel(props) {
  const channel = useInfoChannel({ ...props, active: props.active ?? true })
  return <InfoChannelPanel {...props} channel={channel} />
}

export default function OpenChatPanel(props) {
  const Panel = props.channel ? InfoChannelPanel : ManagedInfoPanel
  return <Panel key={`${props.code}:${props.coach ? 'coach' : props.profileId || 'no-profile'}`} {...props} />
}

function audienceLabel(groups, targets) {
  if (targets === null) return 'Alla simmare'
  if (!targets.length) return 'Välj mottagare'
  const names = new Map(groups)
  return targets.map(id => names.get(id) || id).join(' · ')
}

function InfoRecipients({ groups, targets, onSelect, onClose }) {
  const [draft, setDraft] = useState(targets)
  return <ChatReadDialog title="Välj mottagare" eyebrow="Tränarinfo" onClose={onClose} closeLabel="Avbryt mottagarval">
    <div className="info-recipients">
      <button type="button" aria-pressed={draft === null} onClick={() => setDraft(null)}>
        Alla simmare <small>Även simmare utan grupp</small>
      </button>
      <strong>Välj en eller flera träningsgrupper</strong>
      {groups.map(([id, name]) => <label key={id}>
        <input type="checkbox" checked={draft?.includes(id) ?? false} onChange={event => {
          setDraft(event.target.checked ? [...(draft || []), id] : draft.filter(value => value !== id))
        }} />
        {name}
      </label>)}
      <p>Mottagarna får en notis om de har aktiverat notiser för Tränarinfo. Alla tränare kan läsa meddelandet.</p>
      <button type="button" className="primary-button" disabled={draft?.length === 0} onClick={() => onSelect(draft)}>Klar</button>
    </div>
  </ChatReadDialog>
}

function InfoComposer({ code, coach, profileId, request, setChat, load, onSend, trainingGroups, defaultTargets, active }) {
  const [content, setContent] = useState(''), [status, setStatus] = useState('')
  const [choosing, setChoosing] = useState(false)
  const {important, setImportant, notice, requiresConfirmation, setRequiresConfirmation} = useImportantNotice()
  const [override, setOverride] = useState()
  const [sending, setSending] = useState(false)
  const targetGroups = override === undefined ? defaultTargets : override
  const missingTarget = coach && targetGroups?.length === 0
  const attachments = useInfoImages({ sending, setStatus, onStart: () => {
    if (override === undefined) setOverride(defaultTargets)
  } })
  const hasImages = coach && attachments.images.length > 0
  const canSend = !sending && !attachments.preparing && !missingTarget && (hasImages || Boolean(content.trim()))
  const editDraft = value => {
    if (sending) return
    // Keep an in-progress announcement scoped even if the global view changes.
    if (coach && override === undefined && value.trim()) setOverride(defaultTargets)
    setContent(value)
  }
  const send = async (event) => {
    event.preventDefault()
    const messageContent = content.trim()
    if (!canSend) return
    setSending(true)
    onSend()
    const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const pendingMessage = { id: pendingId, targetGroups, content: messageContent, createdAt: new Date().toISOString(), senderRole: coach ? 'coach' : 'swimmer', senderProfileId: profileId || null, sender: coach ? { displayName: 'Tränare', emoji: '🧑‍🏫' } : { displayName: 'Du', emoji: '🏊' }, pending: true }
    if (hasImages) pendingMessage.pendingImages = attachments.images.slice(0,3).map(image=>image.preview)
    setChat((current) => ({ ...current, messages: [...(current.messages || []), pendingMessage] }))
    setContent('')
    setStatus('Skickar…')
    try {
      const post = body => request('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const media = hasImages ? await uploadInfoImages(attachments.images, post, setStatus) : {}
      const result = await post({ action: 'open-chat-message', content: messageContent, ...(coach ? { targetGroups } : {}), ...(coach ? notice : {}), ...media })
      const savedMessage = result.message || { ...pendingMessage, pending: false }
      setChat((current) => ({ ...current, messages: [...(current.messages || []).filter((item) => item.id !== pendingId && item.id !== savedMessage.id), savedMessage].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) }))
      if (coach) { attachments.clear(); setOverride(undefined); setImportant(false); void load() }
      setStatus('')
    } catch (error) {
      setChat((current) => ({ ...current, messages: (current.messages || []).filter((item) => item.id !== pendingId) }))
      setContent((current) => current || messageContent)
      setStatus(error.message)
    } finally { setSending(false) }
  }
  return <form className="open-chat-compose" onSubmit={send} onPaste={coach ? attachments.paste : undefined}>
    {coach && <div className="info-audience">
      <button type="button" aria-haspopup="dialog" disabled={sending} onClick={() => setChoosing(true)}>
        Till <strong title={audienceLabel(trainingGroups, targetGroups)}>
          {targetGroups?.length > 2 ? `${targetGroups.length} grupper` : audienceLabel(trainingGroups, targetGroups)}
        </strong><span>Ändra</span>
      </button>
      <ImagePicker attachments={attachments} sending={sending}/>
      <ImportantButton {...{important, setImportant, sending}} />
      {active && choosing && <InfoRecipients groups={trainingGroups} targets={targetGroups}
        onClose={() => setChoosing(false)} onSelect={value => { setOverride(value); setChoosing(false) }} />}
    </div>}
    {coach && important && <ImportantNote {...{requiresConfirmation, setRequiresConfirmation}} sending={sending}/>}
    {coach && <DraftImages attachments={attachments} sending={sending}/>}
    <div className="chat-compose-input">
      <textarea required={!hasImages} rows={2} aria-label={coach ? 'Tränarinfo till gruppen' : 'Fråga till tränarna'} maxLength={1000} value={content} readOnly={sending}
        placeholder={coach ? hasImages ? 'Lägg till text (valfritt)…' : 'Skriv eller klistra in en bild…' : 'Ställ en fråga…'} onChange={event => editDraft(event.target.value)} />
      <ChatEmojiPicker onPick={emoji => editDraft(`${content}${emoji}`.slice(0, 1000))} />
    </div>
    <button className="primary-button" aria-busy={sending} disabled={!canSend}>{sending ? 'Skickar…' : 'Skicka ↑'}</button>
    {status && <small role="status">{status}</small>}
  </form>
}

const pageSize = 40

function InfoChannelPanel({ channel, code, trainingGroups = [], defaultTargets = null, coach = false, profileId = '', fitViewport = false, active = true, expandRequest, request = apiRequest, onOpenThread, isPrivateUnread, onPrivateViewed }) {
  const [privateReply, setPrivateReply] = useState(null)
  const [readDetailsMessage, setReadDetailsMessage] = useState(null)
  const chat = channel.data?.openChat || emptyChat
  const entries = useMemo(() => {
    const messages = chat.messages.map(item => ({ key: item.id, item, activityAt: item.privateThread?.latest.createdAt || item.createdAt }))
    if (!coach) return messages
    const direct = (chat.privateThreads || []).map(thread => ({
      key: privateThreadKey(thread.latest.thread), thread, activityAt: thread.latest.createdAt,
    }))
    return [...messages, ...direct].sort((a, b) => Date.parse(a.activityAt) - Date.parse(b.activityAt))
  }, [chat.messages, chat.privateThreads, coach])
  const setChat = updater => channel.setData(current => ({ ...current, openChat: updater(current?.openChat || emptyChat) }))
  const [unread, setUnread] = useState(0)
  const [limit, setLimit] = useState(pageSize)
  const anchor = useRef(null)
  const visibleEntries = useMemo(() => entries.slice(-limit), [entries, limit])
  const visibleMessages = useMemo(() => visibleEntries.map(entry => entry.item).filter(Boolean), [visibleEntries])
  const deletingMessage = useRef(false)
  const [deletingMessageId, setDeletingMessageId] = useState(null)
  const chatPanelRef = useRef(null)
  const expandedDialog = useRef(null)
  const resizeButton = useRef(null)
  const headingId = useId()
  const [expanded, setExpanded] = useState(false)
  const scroller = useRef(null), follow = useRef(true), seen = useRef(new Set())
  const resizeChat = next => {
    const dialog = expandedDialog.current
    const log = scroller.current
    const scrollTop = log?.scrollTop
    const following = follow.current
    if (next) {
      dialog.removeAttribute('open')
      dialog.showModal()
    } else {
      dialog.close()
      dialog.setAttribute('open', '')
    }
    setExpanded(next)
    resizeButton.current?.focus({ preventScroll: true })
    if (log) log.scrollTop = following ? log.scrollHeight : scrollTop
  }
  // Open the same window for loading and messages. Consume the header
  // shortcut once so a refresh never undoes a manual minimize.
  const handledExpand = useRef(null)
  useLayoutEffect(() => {
    if (!coach) return
    if (!active && expanded) resizeChat(false)
    if (!active || !expandRequest || handledExpand.current === expandRequest) return
    handledExpand.current = expandRequest
    if (!expanded) resizeChat(true)
  }, [coach, active, expandRequest, expanded])
  const engagement = useOpenChatEngagement({
    active: !coach && !!profileId && active && chat.enabled,
    messages: visibleMessages, scroller, code, request, setData: channel.setData,
  })
  const showOlder = () => {
    const log = scroller.current
    anchor.current = log.scrollHeight - log.scrollTop
    setLimit(current => current + pageSize)
  }
  useLayoutEffect(() => {
    const log = scroller.current
    if (log && anchor.current != null) log.scrollTop = log.scrollHeight - anchor.current
    anchor.current = null
  }, [limit])
  const load = () => channel.refresh({ force: true }).catch(() => {})
  const latestCoach = chat.messages.findLast(item => item.senderRole === 'coach' && !item.pending)
  const latestCoachId = latestCoach?.id
  useEffect(() => {
    if (!coach && profileId && chat.enabled && active && latestCoachId) {
      try {
        const isNew = localStorage.getItem(coachInfoReadKey(profileId)) !== latestCoachId
        if (markCoachMessageRead(localStorage,profileId,latestCoachId,latestCoach.createdAt) && isNew) {
          void request('/api/points',code,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'coach-info-opened',sourceKey:latestCoachId})}).catch(()=>{})
        }
      } catch { /* Storage can be disabled. Reading the chat still works. */ }
    }
  }, [coach, profileId, chat.enabled, active, latestCoachId, latestCoach?.createdAt, code, request])
  useLayoutEffect(() => {
    if (!active || channel.loading) return
    const ids = new Set(entries.map(entry => entry.key))
    if (follow.current && !privateReply && !readDetailsMessage && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
    else if (!follow.current) {
      const added = entries.filter(entry => !seen.current.has(entry.key)).length
      if (added) {
        setUnread(value => value + added)
        setLimit(current => current + added)
      }
    }
    seen.current = ids
  }, [entries, active, channel.loading])
  useLayoutEffect(() => {
    if (!coach || !active || !fitViewport || (!chat.enabled && !channel.loading) || !chatPanelRef.current) return
    const panel = chatPanelRef.current
    const footer = document.querySelector('.app-meta')
    // Mobile browser chrome changes the visual viewport during scrolling.
    // Use stable CSS viewport units there and measure only desktop layouts.
    const mobile = window.matchMedia('(max-width: 640px), (pointer: coarse)')
    const measure = () => {
      if (mobile.matches) {
        panel.style.removeProperty('--coach-info-chat-height')
        return
      }
      const top = panel.getBoundingClientRect().top
      const available = window.innerHeight - top - (footer?.offsetHeight || 0) - 12
      panel.style.setProperty('--coach-info-chat-height', Math.max(320, Math.min(768, available)) + 'px')
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [active, fitViewport, chat.enabled, channel.loading, coach, expanded])
  const remove = async (item) => {
    if (deletingMessage.current) return
    deletingMessage.current = true
    const label = item.sender?.displayName || (item.senderRole === 'coach' ? 'Tränaren' : 'Simmaren')
    const excerpt = item.content.length > 100 ? `${item.content.slice(0, 100)}…` : item.content
    if (!window.confirm(`Ta bort just ${label}s inlägg?\n\n”${excerpt}”`)) { deletingMessage.current = false; return }
    setDeletingMessageId(item.id)
    try {
      await request('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-open-chat-message', id: item.id }) })
      setChat(current => ({ ...current, messages: current.messages.filter(message => message.id !== item.id) }))
    } catch (error) {
      window.alert(error.message)
    } finally {
      deletingMessage.current = false
      setDeletingMessageId(null)
    }
  }
  const clear = async () => { if (!window.confirm('Rensa gruppmeddelanden, bilder och ursprungsfrågor i Tränarinfo? Privata dialoger finns kvar i inkorgen.')) return; try { await request('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'clear-open-chat' }) }); setChat(current => ({ ...current, messages: [] })) } catch (error) { window.alert(error.message) } }
  const resizeControl = coach && <button ref={resizeButton} type="button" className="secondary-button coach-chat-resize"
    onClick={() => resizeChat(!expanded)}><span aria-hidden="true">{expanded ? '↙' : '↗'}</span> {expanded ? 'Minimera' : 'Förstora'}</button>
  const inWindow = content => coach ? <dialog ref={expandedDialog} open className="coach-chat-window" aria-labelledby={headingId}
    role={expanded ? undefined : 'presentation'} onCancel={event => {
      if (event.target !== event.currentTarget) return
      event.preventDefault()
      resizeChat(false)
    }}>
    {content}
  </dialog> : content
  if (!channel.data) return inWindow(<section ref={chatPanelRef} className={coach ? 'message-channel-loading' : 'swimmer-message-channel channel-placeholder'} aria-busy={channel.loading}>
    {coach && <>{resizeControl}<span aria-hidden="true">💬</span><h2 id={headingId}>Info från tränarna</h2></>}
    <p role="status">{channel.error || 'Hämtar tränarinfon…'}</p>
    {channel.error && <button type="button" onClick={load}>Försök igen</button>}
    {coach && <div aria-hidden="true" className="message-loading-lines"><i /><i /><i /></div>}
  </section>)
  if (!chat.enabled) return coach ? inWindow(<section className="message-channel-loading">
    {expanded && resizeControl}<h2 id={headingId}>Tränarinfo är avstängd</h2>
    <p>{expanded ? 'Minimera för att välja en annan kanal.' : 'Klubbflödet och privata meddelanden finns i flikarna ovan.'}</p>
  </section>) : <section className="swimmer-message-channel channel-placeholder"><p>Gruppinformationen är avstängd.</p></section>
  const chatBackground = coach ? chatBackgroundUrl(chat.backgroundImage || '/assets/open-chat-bg-teal.png') : null
  return inWindow(<section ref={chatPanelRef} className={`open-chat-panel coach-open-chat${coach ? '' : ' swimmer-info-chat swimmer-message-channel'}`}
    style={chatBackground ? { backgroundImage: `linear-gradient(rgba(4,16,65,.48),rgba(4,16,65,.48)),url(${chatBackground})` } : undefined}>

    <div className="open-chat-heading">
      {coach ? <div><p className="eyebrow">Tränarinfo</p><h2 id={headingId}>Info från tränarna 💬</h2></div> : <span className="channel-heading-icon" aria-hidden="true">{chat.swimmerPrivate !== false && !chat.coachOnly ? '🔒' : '💬'}</span>}
      <small>{coach ? 'Välj mottagare ovanför textrutan · privata dialoger märks med 🔒' : chat.coachOnly ? 'Meddelanden från tränarna' : chat.swimmerPrivate !== false ? 'Dina frågor och svaren från tränarna är privata.' : 'Frågor i gruppchatten kan läsas av alla. Privata svar märks med 🔒.'}</small>
      {resizeControl}
      {coach && <details className="chat-management"><summary>Hantera</summary><button type="button" className="text-button danger-text" onClick={clear}>Rensa chatten</button></details>}
    </div>
    <div className="open-chat-messages" ref={scroller} role="log" aria-label="Tränarinfo och frågor" aria-live="polite" onScroll={event => { const el = event.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; if (follow.current) setUnread(0) }}>
      {entries.length > limit && <button className="text-button" type="button" onClick={showOlder}>Visa äldre meddelanden</button>}
      {entries.length ? visibleEntries.map(({ key, item, thread: direct }) => {
      if (direct) {
        const { latest, latestIncoming, swimmer } = direct
        return <article key={key} className="coach-direct-thread">
          <span aria-hidden="true">{swimmer.emoji || '🏊'}</span>
          <PrivateThreadPreview standalone name={swimmer.displayName} latest={latest}
            unread={isPrivateUnread?.(latest.thread, latestIncoming)} onOpen={() => setPrivateReply({ ...latest.thread, name: swimmer.displayName })} />
        </article>
      }
      const own = Boolean(!coach && profileId && item.senderProfileId === profileId)
      const canReply = (coach || own) && item.senderRole === 'swimmer' && item.senderProfileId && !item.pending
      const openReply = () => {
        const thread = { kind: 'question', id: item.id }
        if (coach) setPrivateReply({ ...thread, name: item.sender?.displayName })
        else onOpenThread?.(thread)
      }
      const latestReply = item.privateThread?.latest || item.privateReplies?.at(-1)
      const removeButton = !item.pending && (coach || own) && <button aria-busy={deletingMessageId === item.id} type="button" className="text-button danger-text"
        disabled={deletingMessageId !== null} onClick={() => remove(item)}>
        {deletingMessageId === item.id ? 'Tar bort…' : 'Ta bort'}
      </button>
      const timestamp = <small>{item.pending ? 'Skickar…' : formatFeedDate(item.createdAt)}</small>
      const original = <>
        {item.important && <span className="important-badge">Viktigt</span>}
        <strong>{own ? 'Du' : item.sender?.displayName || 'Simmare'}</strong>
        {coach && item.senderRole === 'coach' && <small className="info-target-label">Till {audienceLabel(trainingGroups, item.targetGroups ?? null)}</small>}
        {item.content && (!item.imageCount || item.content !== infoImageLabel(item.imageCount)) && <span className="private-question-content">{item.content}</span>}
        {item.senderRole === 'coach' && <InfoImages {...{item,code,request,active}} freshData={channel.freshData}/>}
        {item.requiresConfirmation && <MessageConfirmation {...{item,coach,code,request}} />}
        {coach && !item.engagement ? timestamp : <span className="info-message-meta">
          {timestamp}
          {item.engagement && <MessageEngagement item={item} coach={coach} engagement={engagement} onShowReaders={() => setReadDetailsMessage(item)} />}
          {!coach && removeButton}
        </span>}
        {coach && canReply && !latestReply && <small className="private-reply-hint">↩ Svara privat till {item.sender?.displayName || 'simmaren'}</small>}
      </>
      return <article className={`${item.senderRole === 'swimmer' ? 'swimmer-message' : 'coach-message'}${item.pending ? ' pending-message' : ''}`} key={item.id} data-own={own} data-important={item.important}>
        <span aria-hidden="true">{item.senderRole === 'coach' ? '🧑‍🏫' : (item.sender?.emoji || '🏊')}</span>
        <div data-open-chat-view={item.engagement && !coach ? item.id : undefined}>{
          coach && canReply && !latestReply
            ? <button type="button" className="private-reply-message" onClick={openReply} aria-haspopup="dialog">{original}</button>
            : original}
          {latestReply && canReply && coach && <PrivateThreadPreview latest={latestReply} name={item.sender?.displayName || 'simmaren'}
            unread={isPrivateUnread?.({ kind: 'question', id: item.id }, item.privateThread?.latestIncoming)} onOpen={openReply} />}
          {latestReply && canReply && !coach ? <button type="button" className="private-thread-reply" onClick={openReply} aria-haspopup="dialog">
            <strong>{latestReply.important && <b className="important-badge">Viktigt</b>}🔒 Privat till dig</strong>
            <span className="private-question-content">{latestReply.content}</span>
            <small>Öppna dialog →</small>
          </button> : !coach && canReply && <button type="button" className="text-button" onClick={openReply} aria-haspopup="dialog">🔒 Fortsätt privat →</button>}
        </div>
        {coach && removeButton}
      </article>
    }) : <p className="empty">Inga meddelanden ännu.</p>}</div>
    {unread > 0 && <button type="button" className="info-new-messages" onClick={() => { follow.current = true; setUnread(0); if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight }}>↓ {unread} nya meddelanden</button>}
    {(!chat.coachOnly || coach) && <InfoComposer {...{ code, coach, profileId, request, setChat, load, trainingGroups, defaultTargets, active }} onSend={() => { follow.current = true; setUnread(0) }} />}
    {channel.error && <p className="private-replies-warning" role="status">Uppdateringen misslyckades. Senast hämtade meddelanden visas. <button type="button" onClick={load}>Försök igen</button></p>}
    {engagement.error && <p className="private-replies-warning" role="status">{engagement.error}</p>}
    {chat.privateThreadsWarning && <p className="private-replies-warning" role="status">{chat.privateThreadsWarning} <button type="button" onClick={load}>Försök igen</button></p>}
    {chat.privateRepliesWarning && <p className="private-replies-warning" role="status">{chat.privateRepliesWarning}</p>}
    {coach && active && privateReply && <PrivateChatReply key={privateThreadKey(privateReply)} thread={privateReply}
      name={privateReply.name} coach code={code} request={request} onClose={() => setPrivateReply(null)} onViewed={messages => onPrivateViewed?.(privateReply, messages)} />}
    {coach && active && readDetailsMessage && <OpenChatReadDetails message={readDetailsMessage} code={code} request={request} onClose={() => setReadDetailsMessage(null)} />}
  </section>)
}
