import React, { useEffect, useRef, useState } from 'react'
import { apiRequest } from './api-request.js'
import { legendsUrl } from './swim-legends.jsx'
import './legends-checkin.css'

const passNames = { swim: 'simpass', strength: 'styrkepass', dryland: 'landpass' }

function AvatarMedal({ model }) {
  const portrait = useRef(null)
  useEffect(() => {
    const canvas = portrait.current
    let active = true, release
    // The energy and the progress bar are usable even on a slow image load.
    import('./legends-illustration.jsx').then(({ requestArtist, paintLook }) => {
      if (!active) return
      release = requestArtist(model, paint => {
        if (!active) return
        paintLook(paint, canvas, model, 'face')
        canvas.dataset.ready = 'true'
      }, () => {})
    }).catch(() => {})
    return () => { active = false; release?.() }
  }, [model])
  return <div className="sl-checkin-medal" aria-hidden="true">
    <canvas ref={portrait} width="300" height="300" />
    <svg viewBox="0 0 24 24"><path d="M14 1 3 14h7l-1 9 12-14h-8z" /></svg>
  </div>
}

function detail({ activity, alreadyLogged, rest, target, done, energy, diary }) {
  if (energy && diary) return `Pass +${energy} · Dagboksbonus +${diary}`
  if (diary) return 'Veckans dagboksbonus'
  if (alreadyLogged) return 'Passet är redan räknat.'
  if (rest) return 'Passet är loggat under en vilovecka.'
  if (!passNames[activity]) return 'Aktiviteten räknas bara i träningsloggen.'
  if (!target) return 'Inget veckomål för den här aktiviteten.'
  if (done > target) return `Du har redan nått målet på ${target} ${passNames[activity]}.`
  return null
}

function CheckinCard({ receipt }) {
  const { model, nickname, activity, done, target, total, energy, diary, rest, alreadyLogged } = receipt
  const amount = energy + diary
  const goal = target > 0 && !rest
  const subline = detail(receipt)
  const previous = alreadyLogged ? done : Math.max(0, done - 1)
  const width = count => Math.min(100, 100 * count / target) + '%'
  return <section className="sl-checkin" aria-label="Swim Legends">
    <div className="sl-checkin-head">
      <AvatarMedal model={model} />
      <div>
        <div className="sl-checkin-name">Swim Legends · {nickname}</div>
        <strong>{amount > 0 ? <>+{amount} <span>energi</span></> : <span>Ingen ny energi</span>}</strong>
        {subline && <div className="sl-checkin-detail">{subline}</div>}
      </div>
    </div>
    <div className="sl-checkin-week">
      <b>{goal ? <>{done}{done <= target && ` av ${target}`} {passNames[activity]}</> : <>{total} pass</>}</b>
      <span>{goal && total !== done ? `${total} pass den här veckan` : 'Den här veckan'}</span>
    </div>
    {goal && <div className="sl-checkin-track" aria-hidden="true">
      <div style={{ '--from': width(previous), width: width(done) }} />
      {target <= 20 && Array.from({ length: target - 1 }, (_, i) => <i key={i} style={{ left: width(i + 1) }} />)}
    </div>}
    {goal && !alreadyLogged && done === target && <div className="sl-checkin-goal">★ Du klarade veckomålet!</div>}
  </section>
}

export function LegendsCheckin({ code, profileId, checkin }) {
  const [receipt, setReceipt] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    apiRequest(legendsUrl + '&player=' + encodeURIComponent(profileId), code, {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'checkin-receipt', checkin }),
    }).then(data => {
      if (!signal.aborted && data.receipt) setReceipt(data.receipt)
    }).catch(() => { /* The check-in is saved even if the game is unavailable. */ })
    return () => controller.abort()
  }, [code, profileId, checkin])
  return <div className="sl-checkin-status" role="status" aria-atomic="true">
    {receipt && <div><CheckinCard receipt={receipt} /></div>}
  </div>
}
