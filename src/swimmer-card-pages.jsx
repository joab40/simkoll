import React, { Children, useId, useState } from 'react'
import { cardVisible, useCoachCardCategories } from './coach-card-categories.jsx'
import './swimmer-card-pages.css'

const pages = [
  { id: 'overview', label: 'Översikt', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  { id: 'goals', label: 'Mål & pass', icon: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5m-5 0 6-6m0 0V2l-3 3v4h4l3-3z' },
  { id: 'analysis', label: 'Analys', icon: 'M3 3v18h18M7 15l4-5 4 3 6-8' },
  { id: 'profile', label: 'Profil', icon: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0' },
]

export function SwimmerCardGroup({ title, children }) {
  return <section className="swimmer-card-group">
    <h3>{title}</h3>
    {children}
  </section>
}

export default function SwimmerCardPages({ name, children }) {
  const categories = useCoachCardCategories()
  const [selected, setSelected] = useState('overview')
  const [visited, setVisited] = useState([])
  const controls = useId()
  // Keep the same category rules as CoachCategorizedCard, including while
  // loading. The account settings have no category and are always available.
  const groups = Children.toArray(children).filter(group =>
    Children.toArray(group.props.children).some(card => !card.props.id || cardVisible(categories, card.props.id)))
  const available = pages.filter(page => groups.some(group => group.props.page === page.id))
  const current = available.find(page => page.id === selected) || available[0]
  if (categories && !categories.layout && !categories.error) return <p role="status">Hämtar simmarkort…</p>
  if (!current) return null
  return <>
    {available.length > 1 && <div className="swimmer-card-nav" role="group" aria-label={`Simmarkort för ${name}`}>
      {available.map(({ id, label, icon }) => <button key={id} type="button" aria-pressed={id === current.id}
        aria-controls={controls} onClick={() => {
          // Keep edited forms and disclosures intact when switching back.
          setVisited(previous => previous.includes(current.id) ? previous : [...previous, current.id])
          setSelected(id)
        }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
        {label}
      </button>)}
    </div>}
    <div id={controls}>
      {available.map(({ id, label }) => (id === current.id || visited.includes(id)) &&
        <section key={id} aria-label={label} hidden={id !== current.id} className="swimmer-card-page">
          {groups.filter(group => group.props.page === id)}
        </section>)}
    </div>
  </>
}
