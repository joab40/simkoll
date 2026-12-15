import React, { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { WorkoutContent, WorkoutMeta } from './workout-card.jsx'
import { enterBalanceFullscreen as enterFullscreen, exitBalanceFullscreen as exitFullscreen } from './balance-fullscreen.js'
import { stockholmActivityDay } from '../shared/activity-streak.js'
import { workoutPreviewContext } from '../shared/workout-preview.js'
import { useScreenWakeLock } from './use-screen-wake-lock.js'
import './workout-presentation.css'

const maxPasses = 3
const textSizes = [['auto', 'Auto'], ['mini', 'Mini'], ['small', 'Liten'], ['compact', 'Kompakt'], ['normal', 'Normal'], ['large', 'Stor']]
const timeLabels = new Map([['morning', 'Morgon'], ['afternoon', 'Eftermiddag / kväll']])
const timeLabel = slot => timeLabels.get(slot) || slot || ''

function PresentedWorkout({ workout, groupNames }) {
  const titleId = useId()
  return <article className="workout-presentation-pass" aria-labelledby={titleId}>
    <header>
      {workout.timeOfDay && <p>{timeLabel(workout.timeOfDay)}</p>}
      <h3 id={titleId}>{workout.title || 'Träningspass'}</h3>
      <WorkoutMeta workout={workout} groupNames={groupNames} />
    </header>
    <div className="workout-presentation-content">
      {workout.content?.trim() ? <WorkoutContent content={workout.content} /> : <p>Passupplägg saknas.</p>}
      {workout.note?.trim() && <aside><strong>Tränarens kommentar</strong><p>{workout.note}</p></aside>}
    </div>
  </article>
}

export default function WorkoutPresentation({ workouts, date, groups = [], poolLength, onClose }) {
  const dialog = useRef(null)
  const screen = useRef(null)
  const closeButton = useRef(null)
  const titleId = useId()
  const settingsId = useId()
  const [picked, setPicked] = useState(() => workouts.slice(0, maxPasses).map(workout => workout.id))
  const sizeKey = poolLength ? 'simkoll-pool-text-size' : 'simkoll-workout-text-size'
  const [textSize, setTextSize] = useState(() => {
    try {
      const saved = localStorage.getItem(sizeKey)
      if (textSizes.some(([size]) => size === saved)) return saved
    } catch { /* Storage can be blocked by the browser. */ }
    return poolLength ? 'auto' : 'normal'
  })
  const [settingsOpen, setSettingsOpen] = useState(workouts.length > maxPasses)
  const [fullscreen, setFullscreen] = useState(false)
  const groupNames = new Map(groups)
  const visible = workouts.filter(workout => picked.includes(workout.id))
  const canFullscreen = document.fullscreenEnabled || document.webkitFullscreenEnabled
  const title = poolLength ? 'Bassängvy' : date === stockholmActivityDay() ? 'Dagens pass' : 'Träningspass'
  const subtitle = [workoutPreviewContext(date), poolLength && poolLength + ' m bassäng'].filter(Boolean).join(' · ')

  useScreenWakeLock()
  useEffect(() => {
    const element = dialog.current
    const target = screen.current
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    const syncFullscreen = () => setFullscreen((document.fullscreenElement || document.webkitFullscreenElement) === target)

    document.body.style.overflow = 'hidden'
    element.showModal()
    closeButton.current.focus({ preventScroll: true })
    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('webkitfullscreenchange', syncFullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('webkitfullscreenchange', syncFullscreen)
      void exitFullscreen(target, document).catch(() => {})
      element.close()
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (textSize !== 'auto' || settingsOpen) return
    const panel = screen.current
    const viewport = panel.querySelector('.workout-presentation-scroll')
    const pass = viewport.querySelector('.workout-presentation-pass')
    if (!pass) return
    let disposed = false
    const fit = () => {
      if (disposed || !viewport.clientHeight) return
      // Keep long workouts readable and scrollable even when they cannot fit.
      const width = pass.clientWidth
      let low = Math.round(Math.max(16, Math.min(width / 30, viewport.clientHeight / 38, 36)))
      let high = Math.round(Math.max(low, Math.min(width / 17, viewport.clientHeight / 10, 76)))
      const apply = px => panel.style.setProperty('--presentation-base', px + 'px')
      while (low < high) {
        const mid = Math.ceil((low + high) / 2)
        apply(mid)
        if (viewport.scrollHeight <= viewport.clientHeight && viewport.scrollWidth <= viewport.clientWidth) low = mid
        else high = mid - 1
      }
      apply(low)
    }
    const observer = new ResizeObserver(fit)
    observer.observe(viewport)
    fit()
    document.fonts?.ready.then(fit)
    return () => {
      disposed = true
      observer.disconnect()
      panel.style.removeProperty('--presentation-base')
    }
  }, [textSize, settingsOpen, picked, workouts])

  const toggleWorkout = id => setPicked(current => {
    const next = current.includes(id) ? current.filter(key => key !== id) : [...current, id]
    return next.length >= 1 && next.length <= maxPasses ? next : current
  })

  const toggleFullscreen = async () => {
    const target = screen.current
    if (fullscreen) {
      await exitFullscreen(target, document).catch(() => {})
      return
    }
    const mode = await enterFullscreen(target, document)
    if (!target.isConnected) await exitFullscreen(target, document).catch(() => {})
    else if (mode === 'native') setSettingsOpen(false)
  }

  return createPortal(<><dialog className="workout-presentation" ref={dialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div ref={screen} className="workout-presentation-screen" data-text-size={textSize} data-pass-count={visible.length} data-pool-view={Boolean(poolLength)}>
      <header className="workout-presentation-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          <time dateTime={date}>{subtitle}</time>
        </div>
        <div className="workout-presentation-actions">
          {canFullscreen && <button type="button" className="workout-presentation-fullscreen"
            onClick={toggleFullscreen}>{fullscreen ? 'Avsluta helskärm' : 'Helskärm'}</button>}
          <button type="button" aria-expanded={settingsOpen} aria-controls={settingsId}
            onClick={() => setSettingsOpen(open => !open)}>Visning</button>
          <button type="button" ref={closeButton} onClick={onClose}>Stäng <span aria-hidden="true">×</span></button>
        </div>
      </header>
      <section id={settingsId} className="workout-presentation-controls" aria-label="Visningsinställningar" hidden={!settingsOpen}>
        {workouts.length > 1 && <fieldset className="workout-presentation-choices">
          <legend>Välj pass <small>{visible.length}/{Math.min(maxPasses, workouts.length)}</small></legend>
          <div>
            {workouts.map(workout => {
              const checked = picked.includes(workout.id)
              const detail = [timeLabel(workout.timeOfDay), ...(workout.targetGroups || []).map(group => groupNames.get(group) || group)]
                .filter(Boolean).join(' · ')
              return <label key={workout.id}>
                <input type="checkbox" checked={checked} disabled={checked ? picked.length === 1 : picked.length >= maxPasses}
                  onChange={() => toggleWorkout(workout.id)} />
                <span><strong>{workout.title || 'Träningspass'}</strong>{detail && <small>{detail}</small>}</span>
              </label>
            })}
          </div>
        </fieldset>}
        <div className="workout-presentation-options">
          <fieldset>
            <legend>Textstorlek</legend>
            <div className="workout-presentation-density">
              {textSizes.map(([size, label]) => <button key={size} type="button" aria-pressed={textSize === size}
                onClick={() => {
                  setTextSize(size)
                  setSettingsOpen(false)
                  try { localStorage.setItem(sizeKey, size) } catch { /* Keep the selection for this view. */ }
                }}>{label}</button>)}
            </div>
          </fieldset>
          <button type="button" onClick={() => window.print()}>Skriv ut</button>
        </div>
      </section>
      {visible.length > 1 && <p className="workout-presentation-rotate">Vrid mobilen för att visa passen bredvid varandra.</p>}
      <div className="workout-presentation-scroll" role="region" aria-label="Passupplägg" tabIndex={0}>
        <div className="workout-presentation-grid" style={{ '--presentation-columns': Math.max(1, visible.length) }}>
          {visible.map(workout => <PresentedWorkout key={workout.id} workout={workout} groupNames={groupNames} />)}
        </div>
      </div>
    </div>
  </dialog>
    <section className="workout-presentation-print" aria-hidden="true">
      <header><h2>{title}</h2><p>{subtitle}</p></header>
      {visible.map(workout => <PresentedWorkout key={workout.id} workout={workout} groupNames={groupNames} />)}
    </section>
  </>, document.body)
}
