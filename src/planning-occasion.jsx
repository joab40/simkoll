import { useState } from 'react'

export function PlanningPastDay({ date, past, defer = false, children }) {
  const [hasOpened, setHasOpened] = useState(false)
  if (!past) return children
  const day = new Date(`${date}T12:00:00Z`)
  return <details className="planning-past-day" onToggle={event => { if (defer && event.currentTarget.open) setHasOpened(true) }}>
    <summary>
      <span><strong>{day.toLocaleDateString('sv-SE', { weekday: 'long', timeZone: 'Europe/Stockholm' })}</strong>
        <small>{day.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', timeZone: 'Europe/Stockholm' })}</small></span>
      <span aria-hidden="true">⌄</span>
    </summary>
    {(!defer || hasOpened) && children}
  </details>
}

export function SwimOccasion({ occasion, children }) {
  if (occasion.items.length < 2) return children
  const morning = occasion.time ? Number(occasion.time.split(':')[0]) < 12 : occasion.timeOfDay === 'morning'
  return <section className="swim-occasion"><header><strong>{morning ? '🌅 Morgonträning' : '🌇 Eftermiddagsträning'} {occasion.time} · {occasion.items.length} passalternativ</strong><small>{occasion.location ? `${occasion.location} · ` : ''}Välj ett upplägg, mängderna läggs inte ihop.</small></header><div className="swim-occasion-options">{children}</div></section>
}

export function amountRangeLabel(range) {
  return range.max ? range.min === range.max ? range.max.toLocaleString('sv-SE') : `${range.min.toLocaleString('sv-SE')}–${range.max.toLocaleString('sv-SE')}` : '–'
}
