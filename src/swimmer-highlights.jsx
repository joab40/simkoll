import React from 'react'
import './swimmer-highlights.css'

const highlightTypes = new Set(['streak', 'personal-best', 'test-race', 'game-release'])
export const isSwimmerHighlight = item => highlightTypes.has(item.type)

const shortDate = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'Europe/Stockholm' })
const resultDate = date => <time dateTime={date}>{shortDate.format(new Date(`${date}T12:00:00Z`))}</time>

function highlightContent(item, onPlay) {
  switch (item.type) {
    case 'streak':
      return { icon: '🔥', title: `Grattis till ${item.days} dagar i rad!` }
    case 'personal-best':
      return { icon: '🏅', title: 'Grattis till nytt personbästa!', detail: <>{item.competition} · {resultDate(item.date)}</> }
    case 'test-race':
      return {
        icon: '🏊', title: 'Snyggt simmat på testloppet!',
        detail: <><strong>{item.time}</strong> · {item.event}<small>{item.pool} m bassäng · {resultDate(item.date)}</small></>,
      }
    case 'game-release':
      return { icon: item.game.emoji, title: 'Nytt veckospel!', detail: item.game.title, action: onPlay }
  }
}

export default function SwimmerHighlights({ items, onDismiss, onGame }) {
  const newestByType = new Map()
  for (const item of items) if (!newestByType.has(item.type)) newestByType.set(item.type, item)
  if (!newestByType.size) return null

  return <section className="swimmer-highlights" aria-label="Spel och framsteg" aria-live="polite">
    {[...newestByType.values()].map(item => {
      const dismiss = () => onDismiss([item.id])
      const content = highlightContent(item, () => { dismiss(); onGame(item.game.route) })
      return <article className={`swimmer-highlight swimmer-highlight--${item.type}`} key={item.id}>
        <span className="swimmer-highlight-icon" aria-hidden="true">{content.icon}</span>
        <div className="swimmer-highlight-body">
          <h2>{content.title}</h2>
          {content.detail && <p>{content.detail}</p>}
          {item.points > 0 && <span className="swimmer-highlight-points">+{item.points} poäng</span>}
          {content.action && <button type="button" className="swimmer-highlight-play" onClick={content.action}>Spela →</button>}
        </div>
        <button type="button" className="swimmer-highlight-dismiss" onClick={dismiss} aria-label={`Stäng kortet ${content.title}`}>×</button>
      </article>
    })}
  </section>
}
