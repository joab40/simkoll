import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { formatFeedDate } from './community-date.js'
import { useCommunityChannel } from './use-community-channel.js'
import { MessageConfirmation } from './message-confirmations.jsx'
import PrivateReplyAi from './private-reply-ai.jsx'
import { DraftImages, ImagePicker, ImportantButton, ImportantNote, useImportantNotice, InfoImages, uploadInfoImages, useInfoImages } from './coach-info-images.jsx'
import { infoImageLabel } from '../shared/coach-info-images.js'
import './private-chat-reply.css'

export { privateThreadKey } from './private-thread-preview.js'

export function PrivateComposer({ thread, coach, code, request, onSent, busy, setBusy, disabled, question, children }) {
  const input = useRef(null), sending = useRef(false)
  const [content, setContent] = useState('')
  const {important, setImportant, notice, requiresConfirmation, setRequiresConfirmation} = useImportantNotice()
  const [status, setStatus] = useState('')
  const attachments = useInfoImages({ sending:busy, setStatus, onStart: () => {} })
  const hasImages = coach && attachments.images.length > 0
  const canSend = thread.id && !busy && !disabled && !attachments.preparing && (hasImages || content.trim())
  const send = async event => {
    event.preventDefault()
    if (sending.current || !canSend) return
    sending.current = true
    setBusy(true)
    setStatus('')
    try {
      const post = body => request('/api/community', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const media = hasImages ? await uploadInfoImages(attachments.images, post, setStatus, thread) : {}
      const result = await post({ action:'trainer-thread-message', kind:thread.kind, threadId:thread.id,
        content:content.trim(), ...(coach ? notice : {}), ...media })
      setContent('')
      attachments.clear()
      setImportant(false)
      setStatus(children ? 'Det privata meddelandet är skickat.' : '')
      onSent(result.message)
      window.dispatchEvent(new Event('simkoll-private-messages-changed'))
    } catch (reason) { setStatus(reason.message || 'Meddelandet kunde inte skickas. Försök igen.') }
    finally { sending.current = false; setBusy(false) }
  }
  if (!thread.id) return <form className="private-message-form" onSubmit={send}>{children}</form>
  return <form className="private-message-form" onSubmit={send} aria-busy={busy}>
    {children}
    {coach && <>
      <div className="private-message-tools">
        <ImagePicker attachments={attachments} sending={busy}/>
        <ImportantButton important={important} setImportant={setImportant} sending={busy}/>
      </div>
      {important && <ImportantNote {...{requiresConfirmation, setRequiresConfirmation}} sending={busy}/>}
      <DraftImages attachments={attachments} sending={busy}/>
    </>}
    <label>{children ? 'Meddelande' : 'Privat meddelande'}
      <textarea ref={input} required={!hasImages} maxLength={1000} rows={children ? 3 : 2}
        value={content} disabled={busy} onPaste={coach ? attachments.paste : undefined}
        onChange={event => { setContent(event.target.value); if (!attachments.preparing) setStatus('') }}
        placeholder={children ? 'Skriv ett privat meddelande…' : 'Skriv ett svar…'} />
    </label>
    {coach && question && <details className="private-ai-options">
      <summary>Svarshjälp med AI</summary>
      <PrivateReplyAi draft={content} disabled={busy}
      onUse={text => { setContent(text); setStatus(''); input.current?.focus() }}
      onGenerate={draft => request('/api/community', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'propose-private-reply', messageId: thread.id, draft }) })} />
    </details>}
    {status && <p role="status">{status}</p>}
    <div className="private-send-row">
      {children && <small>🔒 Privat · {content.length}/1000</small>}
      <button aria-busy={busy} className="primary-button" type="submit" disabled={!canSend}>{busy ? 'Skickar…' : 'Skicka privat ↑'}</button>
    </div>
  </form>
}

export default function PrivateChatReply({ thread, name, coach = false, code, request, onClose, onSent, onViewed }) {
  const dialog = useRef(null), log = useRef(null)
  const titleId = useId()
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const params = new URLSearchParams({ privateThread: thread.kind, threadId: thread.id })
  const channel = useCommunityChannel({ code, channel: params.toString(), request })
  const follow = useRef(true)
  const messages = channel.data?.messages
  const refresh = () => channel.refresh({ force: true }).catch(() => {})
  useEffect(() => {
    const element = dialog.current
    const previousFocus = document.activeElement
    element.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
      element.close()
      previousFocus?.focus()
    }
  }, [])
  const viewedId = useRef(null)
  const latestMessageId = messages?.at(-1)?.id
  useEffect(() => {
    if (onViewed && latestMessageId && viewedId.current !== latestMessageId) {
      viewedId.current = latestMessageId
      onViewed(messages)
    }
  }, [latestMessageId, messages, onViewed])
  useLayoutEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [latestMessageId])

  const sent = message => {
    follow.current = true
    setError('')
    channel.setData(current => ({ ...current, messages: [...current.messages.filter(item => item.id !== message.id), message] }))
    onSent?.()
  }
  const remove = async item => {
    if (busy || deleting || !window.confirm('Ta bort just det här privata meddelandet?')) return
    setDeleting(item.id)
    setError('')
    try {
      await request('/api/community', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-private-message', id: item.id }),
      })
      channel.setData(current => ({ ...current, messages: current.messages.filter(message => message.id !== item.id) }))
      onSent?.()
      window.dispatchEvent(new Event('simkoll-private-messages-changed'))
    } catch (reason) { setError(reason.message) }
    finally { setDeleting(null) }
  }
  const close = () => { if (!busy) onClose() }
  const conversation = channel.data?.question ? [channel.data.question, ...messages] : messages
  return <dialog className="trainer-thread-dialog" ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="trainer-thread">
      <header>
        <div><h2 id={titleId}>🔒 {coach ? `Privat dialog med ${name || 'simmaren'}` : 'Privat dialog med tränarna'}</h2>
          <p>{coach ? 'Synlig för simmaren och tränarna.' : 'Synlig för dig och tränarna.'}</p></div>
        <button type="button" className="secondary-button" autoFocus disabled={busy} onClick={close}>Stäng</button>
      </header>
      {channel.error && <div className="trainer-thread-error" role="status"><span>{channel.error}</span><button type="button" className="text-button" onClick={refresh}>Försök igen</button></div>}
      <div className="trainer-thread-log" ref={log} role="log" aria-label="Privata meddelanden" onScroll={event => {
        const el = event.currentTarget
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}>
        {conversation?.map(item => {
          const own = item.senderRole === (coach ? 'coach' : 'swimmer')
          return <article key={item.id} data-own={own} data-important={item.important}>
            {item.important && <span className="important-badge">Viktigt</span>}
            <strong>{own ? 'Du' : coach ? name || 'Simmaren' : 'Tränare'}</strong>
            {(!item.imageCount || item.content !== infoImageLabel(item.imageCount)) && <p>{item.content}</p>}
            {item.imageCount > 0 && <InfoImages item={item} code={code} request={request} active />}
            {item.requiresConfirmation && <MessageConfirmation {...{item,coach,code,request}} />}
            <time dateTime={item.createdAt}>{formatFeedDate(item.createdAt)}</time>
            {coach && item.id !== channel.data.question?.id && <button aria-busy={deleting === item.id} type="button" className="trainer-thread-remove"
              disabled={busy || Boolean(deleting)} onClick={() => remove(item)}>{deleting === item.id ? 'Tar bort…' : 'Ta bort'}</button>}
          </article>
        })}
        {channel.loading && !channel.data && <p role="status">Hämtar dialogen…</p>}
        {conversation?.length === 0 && <p>Skriv dialogens första meddelande.</p>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {channel.data && <PrivateComposer {...{thread, coach, code, request, busy, setBusy}}
        onSent={sent} question={channel.data.question} disabled={Boolean(deleting)} />}
    </div>
  </dialog>
}
