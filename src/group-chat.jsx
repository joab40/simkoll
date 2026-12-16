import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import ChatReadDialog from './chat-read-dialog.jsx'
import { formatFeedDate } from './community-date.js'
import { useCommunityChannel } from './use-community-channel.js'
import { startVisiblePolling } from './visible-refresh.js'
import './group-chat.css'

const messageLimit = 2000
const get = (request, code, params, signal) => request(`/api/community?${new URLSearchParams(params)}`, code, { signal, retry: false })
const post = (request, code, body) => request('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const unreadLabel = count => count === 1 ? '1 oläst' : `${count > 99 ? '99+' : count} olästa`
export const unreadGroupMessages = groups => (groups ?? []).reduce((total, group) => total + group.unread, 0)
export function useGroupChats(code, request = apiRequest) {
  // A thread can be marked read before its directory arrives. Keep the read
  // cursor across in-flight polls, without hiding messages newer than it.
  const channel = useCommunityChannel({ code, request, channel: 'groupChat=list', interval: 15000 })
  const [reads, setReads] = useState(null)
  const onRead = (id, seq) => setReads(current => {
    const cursors = new Map(current?.code === code ? current.cursors : [])
    cursors.set(id, Math.max(seq, cursors.get(id) ?? 0))
    return { code, cursors }
  })
  const data = useMemo(() => {
    if (!channel.data || reads?.code !== code) return channel.data
    return { ...channel.data, groups: channel.data.groups.map(group => group.unread && group.lastSequence <= reads.cursors.get(group.id)
      ? { ...group, unread: 0 } : group) }
  }, [channel.data, reads, code])
  return { ...channel, data, onRead }
}

const memberKey = member => `${member.role}:${member.id}`

function messageReceipt(message, room) {
  if (!message?.seq || !message.senderId || !room.readPositions) return null
  const senderKey = `${message.senderRole}:${message.senderId}`
  let recipientCount = 0
  const seenBy = []
  for (const member of room.members) {
    const key = memberKey(member)
    if (key === senderKey) continue
    recipientCount += 1
    if (room.readPositions[key] >= message.seq) seenBy.push(member)
  }
  return { recipientCount, seenBy }
}

function mergeMessages(previous, next) {
  const byId = new Map(previous.map(message => [message.id, message]))
  for (const message of next) byId.set(message.id, message)
  return [...byId.values()].sort((a, b) => (a.seq ?? Infinity) - (b.seq ?? Infinity))
}

function GroupDirectory({ groups, selectedId, onSelect }) {
  return <ul className="group-chat-directory" aria-label="Dina grupper">
    {groups.map(group => <li key={group.id}>
      <button type="button" className="group-chat-row" aria-pressed={selectedId === group.id} onClick={() => onSelect(group.id)}>
        <span className="group-chat-icon" aria-hidden="true">💬</span>
        <span className="group-chat-row-name"><strong>{group.name}</strong><small>{group.memberCount} deltagare</small></span>
        {group.unread > 0 && <span className="group-chat-unread">{unreadLabel(group.unread)}</span>}
      </button>
    </li>)}
  </ul>
}

function GroupThread({ code, request, groupId, created, onRead, onManage, onBack, onUnavailable }) {
  const [room, setRoom] = useState(() => created?.id === groupId ? created : null)
  const [messages, setMessages] = useState([])
  const [older, setOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [readError, setReadError] = useState('')
  const [receiptMessageId, setReceiptMessageId] = useState(null)
  const [sendError, setSendError] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [retry, setRetry] = useState(0)
  const [newBelow, setNewBelow] = useState(false)
  const log = useRef(null)
  const endOfThread = useRef(null)
  const follow = useRef(true)
  const anchor = useRef(null)
  const sendingRef = useRef(false)
  const sendAttempt = useRef(null)
  const received = useRef({ seq: null, revision: null, more: false })
  const readSequence = useRef(0)
  const callbacks = useRef({ onRead, onUnavailable })
  callbacks.current = { onRead, onUnavailable }

  useEffect(() => {
    const controller = new AbortController()
    const refresh = async () => {
      const { seq, revision } = received.current
      try {
        const next = await get(request, code, {
          groupChat: 'thread', groupId, ...(seq == null ? {} : { after: seq }), ...(revision == null ? {} : { revision }),
        }, controller.signal)
        if (controller.signal.aborted) return
        const newest = next.messages.at(-1)?.seq ?? seq ?? 0
        received.current = { seq: newest, revision: next.group.revision, more: seq != null && next.hasMore }
        setRoom(current => ({ ...next.group, members: next.members ?? current?.members ?? [], readPositions: next.readPositions }))
        setReadError('')
        if (seq == null) setOlder(next.hasMore)
        if (next.messages.length) {
          setMessages(current => mergeMessages(current, next.messages))
          if (!follow.current && next.messages.some(message => !message.own)) setNewBelow(true)
        }
      } catch (error) {
        if (controller.signal.aborted) return
        setReadError(error.message)
        if ([401, 403, 404].includes(error.status)) {
          setRoom(null)
          setMessages([])
          setReceiptMessageId(null)
          received.current = { seq: null, revision: null, more: false }
          callbacks.current.onUnavailable()
        }
        throw error
      }
    }
    const stop = startVisiblePolling(refresh, 3000, { events: ['focus'] })
    return () => { controller.abort(); stop() }
  }, [code, groupId, request, retry])

  const renderedSequence = messages.at(-1)?.seq ?? 0
  const markRead = useCallback(() => {
    const { seq, more } = received.current
    if (!seq || seq <= readSequence.current || seq > renderedSequence || more || document.hidden || readError || receiptMessageId || !follow.current) return
    const end = endOfThread.current?.getBoundingClientRect()
    if (!end || end.top < 0 || end.bottom > Math.min(window.innerHeight, log.current.getBoundingClientRect().bottom)) return
    const previous = readSequence.current
    readSequence.current = seq
    post(request, code, { action: 'group-chat-read', groupId, seq }).then(result => {
      callbacks.current.onRead(groupId, result.readSequence)
    }).catch(() => {
      if (readSequence.current === seq) readSequence.current = previous
    })
  }, [code, groupId, request, renderedSequence, readError, receiptMessageId])

  const hasRoom = Boolean(room)
  useEffect(() => {
    if (!hasRoom || !endOfThread.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) markRead() }, { threshold: 1 })
    observer.observe(endOfThread.current)
    return () => observer.disconnect()
  }, [hasRoom, markRead])

  useLayoutEffect(() => {
    const element = log.current
    if (!element) return
    if (anchor.current != null) { element.scrollTop = element.scrollHeight - anchor.current; anchor.current = null }
    else if (follow.current && !receiptMessageId) { element.scrollTop = element.scrollHeight; markRead() }
  }, [messages, room, markRead, receiptMessageId])

  const scrollToLatest = () => {
    const element = log.current
    if (!element) return
    follow.current = true
    element.scrollTop = element.scrollHeight
    setNewBelow(false)
    markRead()
  }

  const loadOlder = async () => {
    const before = messages[0]?.seq
    if (!before || loadingOlder) return
    setLoadingOlder(true)
    try {
      const next = await get(request, code, { groupChat: 'thread', groupId, before, revision: received.current.revision })
      if (log.current) anchor.current = log.current.scrollHeight - log.current.scrollTop
      setOlder(next.hasMore)
      setMessages(current => mergeMessages(current, next.messages))
    } catch (error) { setReadError(error.message) }
    finally { setLoadingOlder(false) }
  }

  const send = async event => {
    event.preventDefault()
    const content = draft.trim()
    if (!room || !content || sendingRef.current) return
    const id = sendAttempt.current?.content === content ? sendAttempt.current.id : crypto.randomUUID()
    sendAttempt.current = { content, id }
    sendingRef.current = true
    setSending(true)
    setSendError('')
    setDraft('')
    follow.current = true
    setNewBelow(false)
    setMessages(current => mergeMessages(current, [{ id, content, own: true, pending: true }]))
    try {
      const { message } = await post(request, code, { action: 'group-chat-send', groupId, messageId: id, content })
      setMessages(current => mergeMessages(current, [message]))
      sendAttempt.current = null
    } catch (error) {
      setMessages(current => current.filter(message => message.id !== id || !message.pending))
      setDraft(current => current || content)
      setSendError(error.message)
      if (error.status === 404) {
        setRoom(null)
        setMessages([])
        setReceiptMessageId(null)
        setReadError(error.message)
        onUnavailable()
      }
    } finally { sendingRef.current = false; setSending(false) }
  }

  const receipts = useMemo(() => room ? messages.map(message => messageReceipt(message, room)) : [], [messages, room])
  if (!room) return <div className="group-chat-state">
    {onBack && <button type="button" className="text-button" onClick={onBack}>← Grupper</button>}
    <p role="status">{readError || 'Öppnar gruppchatten…'}</p>
    {readError && <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>Försök igen</button>}
  </div>

  const participants = room.members.map(member => member.name).filter(Boolean).join(', ')
  const openedReceipt = receiptMessageId ? messageReceipt(messages.find(message => message.id === receiptMessageId), room) : null
  return <section className="group-chat-thread" aria-label={`Gruppchatt · ${room.name}`}>
    <header className="group-chat-thread-heading">
      {onBack && <button type="button" className="group-chat-back" onClick={onBack} aria-label="Tillbaka till grupper">←</button>}
      <div><h3>{room.name}</h3><span title={participants}>{room.count ?? room.members.length} deltagare</span></div>
      {onManage && room.revision && <button type="button" className="secondary-button" onClick={() => onManage(room)}>Hantera grupp</button>}
    </header>
    <div className="group-chat-scroll" ref={log} onScroll={event => {
      const element = event.currentTarget
      follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
      if (follow.current) { setNewBelow(false); markRead() }
    }}>
      {older && <button aria-busy={loadingOlder} className="group-chat-older text-button" type="button" disabled={loadingOlder} onClick={loadOlder}>{loadingOlder ? 'Hämtar…' : 'Visa äldre meddelanden'}</button>}
      <ol className="group-chat-log" role="log" aria-label="Meddelanden i gruppen" aria-live="polite" aria-relevant="additions">
        {messages.map((message, index) => {
          const receipt = receipts[index]
          return <li key={message.id} className={message.own ? 'group-chat-own' : undefined}>
            {!message.own && <span className="group-chat-avatar" aria-hidden="true">{message.emoji || (message.senderRole === 'coach' ? '🧑‍🏫' : '🏊')}</span>}
            <div className="group-chat-bubble">
              {!message.own && <strong>{message.senderName || (message.senderRole === 'coach' ? 'Tränare' : 'Simmare')}</strong>}
              <p>{message.content}</p>
              <div className="group-chat-message-meta">
                {message.pending ? <small>Skickar…</small> : <time dateTime={message.createdAt}>{formatFeedDate(message.createdAt)}</time>}
                {receipt?.recipientCount > 0 && <button type="button" className="group-chat-receipt" aria-haspopup="dialog"
                  aria-label={`Sett av ${receipt.seenBy.length} av ${receipt.recipientCount}. Visa vilka.`}
                  onClick={() => setReceiptMessageId(message.id)}>
                  <svg width="16" height="14" viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m2 8 3 3 7-7m-2 7 1 1 7-7" />
                  </svg>
                  Sett av {receipt.seenBy.length} / {receipt.recipientCount}
                </button>}
              </div>
            </div>
          </li>
        })}
      </ol>
      <div className="group-chat-end" ref={endOfThread} aria-hidden="true" />
      {!messages.length && <p className="group-chat-empty">Skriv första meddelandet i gruppen.</p>}
    </div>
    <footer>
      {newBelow && <button type="button" className="group-chat-jump" onClick={scrollToLatest}>Nya meddelanden ↓</button>}
      {(readError || sendError) && <p className="group-chat-error" role="status">{sendError || readError}</p>}
      <form className="group-chat-compose" onSubmit={send}>
        <textarea value={draft} aria-label="Meddelande till gruppen" placeholder="Skriv till gruppen…" rows={1} maxLength={messageLimit}
          onChange={event => { setDraft(event.target.value); setSendError('') }} onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
              event.preventDefault()
              event.currentTarget.form.requestSubmit()
            }
          }} />
        <button type="submit" className="primary-button" aria-busy={sending} disabled={!draft.trim() || sending}>{sending ? 'Skickar…' : 'Skicka'} <span aria-hidden="true">↑</span></button>
      </form>
    </footer>
    {openedReceipt && <ChatReadDialog title={`Sett av ${openedReceipt.seenBy.length} / ${openedReceipt.recipientCount}`} eyebrow={room.name} onClose={() => setReceiptMessageId(null)}>
      {openedReceipt.seenBy.length ? <ul className="group-chat-receipt-people">
        {openedReceipt.seenBy.map(member => <li key={memberKey(member)}>
          <span className="group-chat-avatar" aria-hidden="true">{member.emoji || (member.role === 'coach' ? '🧑‍🏫' : '🏊')}</span>
          <strong>{member.name || (member.role === 'coach' ? 'Tränare' : 'Simmare')}</strong>
          {member.role === 'coach' && <small>Tränare</small>}
        </li>)}
      </ul> : <p className="info-read-dialog-note">Ingen mottagare har sett meddelandet ännu.</p>}
    </ChatReadDialog>}
  </section>
}

function GroupEditor({ code, accountId, request, directory, room, onClose, onSaved, onRemoved }) {
  const [id] = useState(() => room?.id || crypto.randomUUID())
  const [name, setName] = useState(room?.name || '')
  const roster = directory.data
  const [selected, setSelected] = useState(() => new Set((room?.members ?? []).map(memberKey)))
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const saving = useRef(false)

  const toggle = id => setSelected(current => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const isSelected = (role, id) => selected.has(`${role}:${id}`) || (role === 'coach' && id === accountId)
  const unknown = roster ? (room?.members ?? []).filter(member => !(member.role === 'coach' ? roster.coaches : roster.swimmers).some(person => person.id === member.id)) : []
  const save = async (event, deleting = false) => {
    event.preventDefault()
    if (saving.current || (!deleting && (!roster || !name.trim()))) return
    if (deleting && !window.confirm(`Ta bort gruppen ”${room.name}” och alla dess meddelanden?`)) return
    saving.current = true
    setBusy(deleting ? 'delete' : 'save')
    setError('')
    try {
      if (deleting) {
        await post(request, code, { action: 'group-chat-delete', groupId: id, revision: room.revision })
        onRemoved(id)
      } else {
        await post(request, code, {
          action: 'group-chat-save', groupId: id, revision: room?.revision, name,
          swimmerIds: roster.swimmers.filter(person => isSelected('swimmer', person.id)).map(person => person.id),
          coachIds: roster.coaches.filter(person => isSelected('coach', person.id)).map(person => person.id),
        })
        onSaved(id, name.trim(), selectedCount)
      }
    } catch (failure) { setError(failure.message) }
    finally { saving.current = false; setBusy(false) }
  }

  const choices = (title, role, people) => {
    const search = filter.trim().toLocaleLowerCase('sv-SE')
    const matching = people.filter(person => `${person.name} ${person.group ?? ''}`.toLocaleLowerCase('sv-SE').includes(search))
    const allSelected = matching.every(person => isSelected(role, person.id))
    const toggleMatches = () => setSelected(current => {
      const next = new Set(current)
      for (const person of matching) {
        const key = `${role}:${person.id}`
        if (allSelected) next.delete(key)
        else next.add(key)
      }
      return next
    })
    return <fieldset disabled={busy}><legend>{title}</legend>
      {role === 'swimmer' && matching.length > 1 && <button type="button" className="text-button" onClick={toggleMatches}>
        {allSelected ? 'Avmarkera' : 'Välj'} alla {matching.length}{search ? ' träffar' : ' simmare'}
      </button>}
      <div className="group-chat-people">{matching.map(person => {
        const self = role === 'coach' && person.id === accountId
        return <label key={person.id}>
          <input type="checkbox" checked={isSelected(role, person.id)} disabled={self} onChange={() => toggle(`${role}:${person.id}`)} />
          <span>{person.emoji && <span aria-hidden="true">{person.emoji} </span>}{person.name}{self && ' · du'}{person.group && <small>{person.group}</small>}</span>
        </label>
      })}</div>
      {!matching.length && <small>Inga matchande deltagare.</small>}
    </fieldset>
  }
  const selectedCount = selected.size + Number(Boolean(accountId) && !selected.has(`coach:${accountId}`)) - unknown.length

  return <form className="group-chat-editor" onSubmit={save}>
    <header><h3>{room ? 'Hantera grupp' : 'Ny grupp'}</h3><span>{selectedCount} valda</span></header>
    <label>Namn<input type="text" value={name} onChange={event => setName(event.target.value)} placeholder="T.ex. SM i Umeå" maxLength={80} required disabled={busy} /></label>
    {roster ? <>
      <label>Sök deltagare<input type="search" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Namn eller träningsgrupp" disabled={busy} /></label>
      <div className="group-chat-roster">{choices('Simmare', 'swimmer', roster.swimmers)}{choices('Tränare', 'coach', roster.coaches)}</div>
      {unknown.length > 0 && <p className="group-chat-error">Inaktiva deltagare tas bort när du sparar.</p>}
    </> : directory.error ? <button type="button" className="secondary-button" onClick={() => directory.refresh().catch(() => {})}>Hämta deltagare igen</button>
      : <p role="status">Hämtar deltagare…</p>}
    {(error || directory.error) && <p className="group-chat-error" role="alert">{error || directory.error}</p>}
    <div className="group-chat-editor-actions">
      <button aria-busy={busy === 'save'} className="primary-button" type="submit" disabled={busy || !roster || !name.trim()}>{busy === 'save' ? 'Sparar…' : room ? 'Spara ändringar' : 'Skapa grupp'}</button>
      <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Avbryt</button>
      {room && <button type="button" className="text-button group-chat-delete" disabled={busy} aria-busy={busy === 'delete'} onClick={event => save(event, true)}>{busy === 'delete' ? 'Tar bort…' : 'Ta bort grupp'}</button>}
    </div>
  </form>
}

export function CoachGroupChats({ code, accountId, request, channel, target, onTargetHandled }) {
  const groups = channel.data?.groups ?? []
  const createRequested = target?.id === 'new'
  const [selected, setSelected] = useState(createRequested ? '' : target?.id ?? '')
  const [editing, setEditing] = useState(createRequested ? { room: null } : null)
  const [created, setCreated] = useState(null)
  const [status, setStatus] = useState('')
  const directory = useCommunityChannel({ code, request, channel: 'groupChat=roster', active: false })
  useEffect(() => {
    if (!selected || editing) void directory.refresh({ maxAge: 30000 }).catch(() => {})
  }, [selected, editing, directory.refresh])
  useEffect(() => {
    if (!target) return
    setCreated(null)
    setEditing(createRequested ? { room: null } : null)
    setSelected(createRequested ? '' : target.id ?? '')
    setStatus('')
    onTargetHandled?.(target)
  }, [target, createRequested, onTargetHandled])
  const update = () => channel.refresh({ force: true }).catch(() => {})
  const closeThread = () => { setCreated(null); setEditing(null); setSelected('') }

  return <section className="group-chat-coach" aria-label="Gruppchattar">
    <header className="group-chat-coach-heading"><div><h2>Gruppchattar</h2><p>För tävlingar, läger och andra tillfällen.</p></div>
      <button type="button" className="primary-button" disabled={Boolean(editing)} onClick={() => { setEditing({ room: null }); setStatus('') }}>Ny grupp +</button>
    </header>
    {status && <p className="group-chat-status" role="status">{status}</p>}
    {channel.error && <p className="group-chat-error" role="status">{channel.error} <button type="button" className="text-button" onClick={update}>Försök igen</button></p>}
    {!selected && !editing && !channel.data && !channel.error && <p className="group-chat-state" role="status">Hämtar grupper…</p>}
    {(channel.data || selected || editing) && <div className="group-chat-workspace" data-open={Boolean(selected || editing)}>
      <aside>{!channel.data ? null : groups.length > 0 ? <GroupDirectory groups={groups} selectedId={selected} onSelect={id => { setCreated(null); setSelected(id); setEditing(null); setStatus('') }} />
        : <p className="group-chat-state">Dina grupper visas här när du skapat eller lagts till i en grupp.</p>}</aside>
      {editing ? <GroupEditor directory={directory} key={editing.room?.id ?? 'new'} code={code} accountId={accountId} request={request} room={editing.room} onClose={() => setEditing(null)}
        onSaved={(id, name, count) => {
          // A successful create already authorizes composing while the first thread read is in flight.
          setCreated(editing.room ? null : { id, name, members: [], count })
          setSelected(id); setEditing(null); setStatus(`${name} är sparad.`); void update()
        }}
        onRemoved={id => {
          channel.setData(current => current && ({ ...current, groups: current.groups.filter(group => group.id !== id) }))
          closeThread(); setStatus('Gruppen är borttagen.'); void update()
        }} />
        : selected ? <GroupThread key={selected} created={created} code={code} groupId={selected} request={request} onBack={closeThread}
          onManage={room => { setEditing({ room }); setStatus('') }} onRead={channel.onRead} onUnavailable={update} />
        : groups.length > 0 && <div className="group-chat-state group-chat-coach-placeholder">Välj en grupp för att öppna chatten.</div>}
    </div>}
  </section>
}

export function SwimmerGroupChat({ code, request = apiRequest, target, onTargetHandled }) {
  const channel = useGroupChats(code, request)
  const groups = channel.data?.groups ?? []
  const unread = unreadGroupMessages(groups)
  const [expanded, setExpanded] = useState(Boolean(target))
  const [selected, setSelected] = useState(target?.id ?? '')
  const region = useId()
  const card = useRef(null)
  useEffect(() => {
    if (!target) return
    setExpanded(true)
    setSelected(target.id)
    onTargetHandled?.(target)
    card.current?.scrollIntoView({ block: 'start' })
  }, [target, onTargetHandled])
  if (!groups.length && !target && (!expanded || !selected)) return null
  const summary = groups.length === 1 ? groups[0].name : groups.length ? `${groups.length} grupper` : 'Öppna gruppen'

  return <section className="swimmer-group-chat" data-unread={unread > 0} ref={card} aria-label="Gruppchatt">
    <button className="swimmer-group-toggle" type="button" aria-expanded={expanded} aria-controls={region} onClick={() => {
      if (!expanded) {
        if (groups.length === 1) setSelected(groups[0].id)
        else if (!groups.some(group => group.id === selected)) setSelected('')
      }
      setExpanded(value => !value)
    }}>
      <span className="group-chat-icon" aria-hidden="true">💬</span>
      <span className="group-chat-row-name"><strong>Gruppchatt</strong><small>{summary}</small></span>
      <span className="swimmer-group-status" aria-live="polite">{unread > 0 && <strong className="group-chat-unread">{unreadLabel(unread)} {unread === 1 ? 'meddelande' : 'meddelanden'}</strong>}</span>
      <span className="swimmer-group-chevron" aria-hidden="true" />
    </button>
    {expanded && <div className="swimmer-group-content" id={region}>
      {(groups.length > 1 || !selected) && <GroupDirectory groups={groups} selectedId={selected} onSelect={setSelected} />}
      {selected && <GroupThread key={selected} code={code} request={request} groupId={selected}
        onRead={channel.onRead} onUnavailable={() => { setSelected(''); void channel.refresh({ force: true }).catch(() => {}) }} />}
      {channel.error && <p className="group-chat-error" role="status">{channel.error}</p>}
    </div>}
  </section>
}
