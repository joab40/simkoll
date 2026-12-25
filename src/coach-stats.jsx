import { CoachCategorizedCard } from './coach-card-categories.jsx'
import { HelpTip } from './app-help.jsx'

export function EmptyPeriod({ title, periodLabel }) {
  return <section className="empty-period"><span>≈</span><p className="eyebrow">{periodLabel}</p><h2>{title}</h2><p>När simmarna har svarat visas sammanställningen här.</p></section>
}

export function Stat({ title, value, note, helpTerm, onOpen, trend, categoryId }) {
  const card = <article className={`stat${onOpen ? ' stat-drilldown' : ''}`}>{onOpen && <button type="button" className="stat-drilldown-trigger" onClick={onOpen} aria-label={`Se alla svar för ${title}`} aria-haspopup="dialog" />}<span className="stat-title">{title} <HelpTip term={helpTerm || title} /></span><strong>{value}</strong><small>{note}</small>{trend}{onOpen && <span className="stat-drilldown-hint" aria-hidden="true">Visa svar →</span>}</article>
  return categoryId ? <CoachCategorizedCard id={categoryId}>{card}</CoachCategorizedCard> : card
}
