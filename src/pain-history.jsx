import React, { useEffect, useState } from 'react'
import { painLabels } from '../shared/checkin-pain.js'
import { apiRequest } from './api-request.js'
import { painHistory } from './pain-history.js'
import './pain-history.css'

const dateLabel = date => new Date(date + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })
const scoreLabel = score => score ? score + '/10' : 'Ingen smärta'

function AreaHistory({ report }) {
  const { key, count, points, last, change } = report
  const direction = change == null ? 'En svarsdag' : change > 0 ? '↑ Högre' : change < 0 ? '↓ Lägre' : '→ Samma nivå'
  return <details className="pain-area">
    <summary>
      <span><strong>{painLabels[key]}</strong><small>{count > 1 ? 'Återkommande · ' + count + ' dagar' : '1 dag med smärta'}</small></span>
      <span><b>{scoreLabel(last.score)}</b><small>{dateLabel(last.date)}</small></span>
      <span className="pain-change" data-direction={change == null ? '' : Math.sign(change)}>
        {direction}{change != null && ' · ' + points[0].score + ' → ' + last.score}
      </span>
    </summary>
    <div className="pain-points" tabIndex={0} aria-label={'Svar för ' + painLabels[key] + ', senaste först'}>
      {[...points].reverse().map(({ date, type, slot, score }, index) => <div key={index}>
        <span>{dateLabel(date)} <small>{type === 'before' ? 'Före' : 'Efter'}{slot === 'strength' ? ' · styrka' : slot === 'morning_swim' ? ' · morgon' : slot === 'afternoon_swim' ? ' · em/kväll' : ''}</small></span>
        <i aria-hidden="true"><i style={{ width: score * 10 + '%', background: score >= 7 ? '#b54637' : score >= 4 ? '#cf821c' : '#168184' }} /></i>
        <b>{score ? score + '/10' : 'Nej'}</b>
      </div>)}
    </div>
  </details>
}

export function PainHistory({ profileId, code, request = apiRequest }) {
  const [days, setDays] = useState(28)
  const [phase, setPhase] = useState('')
  const [data, setData] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setData(null)
    request('/api/responses?painHistory=' + encodeURIComponent(profileId), code)
      .then(result => { if (active) setData({ ...result, profileId }) })
      .catch(() => { if (active) setData({ error: true, profileId }) })
    return () => { active = false }
  }, [profileId, code, request, retry])

  const ready = data?.profileId === profileId && !data.error
  const { reports, answeredDays } = ready ? painHistory(data, days, phase) : { reports: [] }
  const recurring = reports.filter(item => item.count > 1).length
  const count = recurring || reports.length
  const label = !answeredDays ? 'Inga svar' : !count ? 'Ingen smärta' :
    [count, recurring ? 'återkommande' : '', count === 1 ? 'område' : 'områden'].filter(Boolean).join(' ')
  return <details className="pain-history">
    <summary>Smärthistorik
      {ready && <span className={recurring ? 'pain-repeat' : ''}>{label} · {days} dagar{phase && (phase === 'before' ? ' · före' : ' · efter')}</span>}
    </summary>
    {data?.error ? <p role="alert">Kunde inte hämta historiken. <button type="button" className="text-button" onClick={() => setRetry(n => n + 1)}>Försök igen</button></p>
      : !ready ? <p role="status">Hämtar historik…</p> : <>
        <div className="pain-filters">
          <select aria-label="Period för smärthistorik" value={days} onChange={event => setDays(Number(event.target.value))}>
            {[7,28,90].map(n => <option key={n} value={n}>{n} dagar</option>)}
          </select>
          <select aria-label="När svarade simmaren?" value={phase} onChange={event => setPhase(event.target.value)}>
            <option value="">Före och efter</option><option value="before">Före passet</option><option value="after">Efter passet</option>
          </select>
        </div>
        {!answeredDays ? <p>Inga svar på smärtfrågan för det här urvalet.</p>
          : !reports.length ? <p>Ingen smärta rapporterad under {answeredDays} {answeredDays === 1 ? 'svarsdag' : 'svarsdagar'}.</p>
          : <>
            <p>Återkommande betyder att samma ställe markerats minst två olika dagar. Tryck på ett område för att se svaren.</p>
            {reports.map(report => <AreaHistory key={report.key + days + phase} report={report}/>)}
            <p>Pilen jämför första markeringen med senaste svaret för området på en annan dag. Ett uttryckligt nej räknas som 0. Överhoppade svar och enbart andra markeringar räknas inte.</p>
          </>}
      </>}
  </details>
}
