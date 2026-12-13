import React, { useState } from 'react'
import { featureFaqFor, FEATURE_FAQ_SECTIONS } from '../shared/feature-faq.js'
import { deferredPanel } from './deferred-panel.jsx'
import './feature-faq.css'

const TrainingHeartExamples = deferredPanel(() => import('./training-heart-examples.jsx'), 'Hämtar exempel…')
const FormKollenExamples = deferredPanel(() => import('./form-kollen-examples.jsx'), 'Hämtar exempel…')

export default function FeatureFaq({ role = 'swimmer', section }) {
  const [search, setSearch] = useState('')
  const words = search.toLocaleLowerCase('sv-SE').trim().split(/\s+/)
  const entries = featureFaqFor(role, section).filter(item => {
    const text = [item.question, ...item.answer].join(' ').toLocaleLowerCase('sv-SE')
    return words.every(word => text.includes(word))
  })
  const [showHeartExamples, setShowHeartExamples] = useState(false)
  const [showFormExamples, setShowFormExamples] = useState(false)
  return <div className="feature-faq">
    {!section && <input className="faq-search" type="search" value={search} onChange={event => setSearch(event.target.value)}
      aria-label="Sök i vanliga frågor" placeholder="Sök bland frågor och svar" />}
    {!entries.length && <p>Ingen träff. Prova ett kortare sökord.</p>}
    {FEATURE_FAQ_SECTIONS.filter(([key]) => entries.some(item => item.section === key)).map(([key, label]) => <section className="feature-faq-group" key={key} aria-label={label}>{!section && <h2>{label}</h2>}{entries.filter(item => item.section === key).map(item => <details key={item.id} onToggle={event => {
    if (event.target === event.currentTarget) {
      if (item.id === 'training-heart-examples') setShowHeartExamples(event.currentTarget.open)
      if (item.id === 'form-kollen-examples') setShowFormExamples(event.currentTarget.open)
    }
  }}><summary>{item.question}<span aria-hidden="true">+</span></summary>{item.id === 'form-kollen-examples' ? showFormExamples && <FormKollenExamples /> : item.id === 'training-heart-examples' ? showHeartExamples && <TrainingHeartExamples /> : item.answer.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</details>)}</section>)}</div>
}
