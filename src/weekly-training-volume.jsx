import React from 'react'
import { weeklyTrainingVolume } from './weekly-training-sync.js'

export default function WeeklyTrainingVolume({ sessions }) {
  const { meters, minutes } = weeklyTrainingVolume(sessions)
  const display = item => item.value == null ? '–' : `${item.estimated ? '≈ ' : ''}${item.value.toLocaleString('sv-SE')}`
  const gaps = []
  if (meters.missing) gaps.push(`${meters.missing} simpass utan meter`)
  if (minutes.missing) gaps.push(`${minutes.missing} simpass utan tid`)
  return <div className="weekly-volume-summary" aria-live="polite">
    <div>
      <span><strong>{sessions.length}</strong> pass totalt</span>
      <span><strong>{display(meters)}</strong> simmeter</span>
      <span><strong>{display(minutes)}</strong> simminuter</span>
    </div>
    {(meters.estimated || minutes.estimated) && <small>≈ Inkluderar uppskattningar från planerade pass.</small>}
    {gaps.length > 0 && <small>{gaps.join(' · ')}</small>}
  </div>
}
