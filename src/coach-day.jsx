import React from 'react'
import './coach-day.css'

const icons = {
  planned: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  done: 'M4 13l5 5L20 6',
  other: 'M3 8h18M7 3v3m10-3v3M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 13h2m4 0h2m-8 4h2',
  'not-reported': 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a9 6 0 0 1 11-5m2 3h6',
  'reported-pain': 'M4 13l9-9a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7ZM8 9l7 7m-5-4h.1m3 0h.1',
  'reported-sick': 'M10 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM13 9v8m-8-7h2M5 6h2',
  'reported-mild': 'M2 12h5l3-8 4 16 3-8h5',
  settings: 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  chevron: 'M6 9l6 6 6-6',
}

export function DayIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>
}

export function DayRow({ title, tone, count, loading, error, children }) {
  const hint = loading ? 'Hämtar…' : error ? (count ? 'Delvis underlag' : 'Underlag saknas') : ''
  const heading = <>
    <span className="day-row-symbol"><DayIcon name={tone} /></span>
    <strong>{title}{hint && <small role="status">{hint}</small>}</strong>
    <b>{loading || (error && !count) ? '–' : error ? `≥${count}` : count}</b>
  </>
  if (!count && !error) return <div className="day-row day-row-empty">{heading}</div>
  return <details className={`day-row ${tone}`}>
    <summary>{heading}<DayIcon name="chevron" /></summary>
    <div className="day-row-content">{children}</div>
  </details>
}
