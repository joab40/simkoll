import { useState, useRef, useEffect } from 'react'
import { apiRequest } from './api-request.js'
import { attendanceFromCheckins } from './attendance.js'
import { compareCheckinsNewest } from './checkin-status.js'
import { activityLabel } from '../shared/checkin-activity.js'
import { todayKey, dateKey, responseDate } from './local-dates.js'
import { STROKE_OPTIONS } from './checkin-options.js'

export default function AttendancePanel({ groups, code, profiles, responses, date: selectedDate }) {
  const [open, setOpen] = useState(false)
  const [attendance, setAttendance] = useState({})
  const [checkinResponses, setCheckinResponses] = useState([])
  const [attendanceLoading, setAttendanceLoading] = useState(true)
  const [savingProfiles, setSavingProfiles] = useState(() => new Set())
  const savingProfilesRef = useRef(new Set())
  const [sortPresent, setSortPresent] = useState(false)
  const [group, setGroup] = useState('all')
  const [lanePlannerOpen, setLanePlannerOpen] = useState(false)
  const date = selectedDate || todayKey()
  const [slot, setSlot] = useState(new Date().getHours() < 13 ? 'morning_swim' : 'afternoon_swim')
  const responseSignature = responses.map((item) => `${item.profileId || ''}:${item.type || ''}:${item.createdAt || ''}`).join('|')
  useEffect(() => {
    let active = true
    setAttendanceLoading(true)
    setCheckinResponses([])
    Promise.all([
      apiRequest(`/api/profiles?attendance=true&date=${date}&slot=${slot}`, code),
      apiRequest(`/api/responses?date=${date}`, code).then((data) => data.responses || []),
    ]).then(([data, currentResponses]) => {
      if (!active) return
      const dayResponses = currentResponses.filter((item) => dateKey(responseDate(item)) === date)
      setCheckinResponses(dayResponses.slice().sort(compareCheckinsNewest))
      const nextAttendance = attendanceFromCheckins(data.attendance || [], dayResponses, slot)
      setAttendance((current) => {
        savingProfilesRef.current.forEach((profileId) => { nextAttendance[profileId] = current[profileId] })
        return nextAttendance
      })
    }).catch((error) => { if (active && open) window.alert(error.message || 'Kunde inte hämta närvaron.') })
      .finally(() => { if (active) setAttendanceLoading(false) })
    return () => { active = false }
  }, [code, date, slot, responseSignature, open])
  const groupOrder = { ungdom_orange: 1, ungdom_svart: 2, junior: 3 }
  const visible = profiles.filter((profile) => group === 'all' || profile.trainingGroup === group).slice().sort((a, b) => {
    if (sortPresent && Boolean(attendance[b.id]) !== Boolean(attendance[a.id])) return Number(Boolean(attendance[b.id])) - Number(Boolean(attendance[a.id]))
    return (group === 'all' ? (groupOrder[a.trainingGroup] || 9) - (groupOrder[b.trainingGroup] || 9) : 0) || a.displayName.localeCompare(b.displayName, 'sv')
  })
  const presentCount = visible.filter((profile) => attendance[profile.id]).length
  const toggle = async (profile) => {
    const profileId = profile.id
    if (attendanceLoading || savingProfilesRef.current.has(profileId)) return
    const previous = Boolean(attendance[profileId])
    const next = !previous
    savingProfilesRef.current.add(profileId)
    setSavingProfiles((current) => new Set(current).add(profileId))
    setAttendance((current) => ({ ...current, [profileId]: next }))
    try {
      const result = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set-attendance', profileId, date, slot, present: next }) })
      if (result.attendance?.present !== next) throw new Error('Närvaron kunde inte bekräftas. Försök igen.')
      setAttendance((current) => ({ ...current, [profileId]: result.attendance.present }))
    } catch (error) {
      setAttendance((current) => ({ ...current, [profileId]: previous }))
      window.alert(error.message)
    } finally {
      savingProfilesRef.current.delete(profileId)
      setSavingProfiles((current) => { const nextSaving = new Set(current); nextSaving.delete(profileId); return nextSaving })
    }
  }
  const checkinLabel = (item) => {
    if (!item) return 'Ej checkat in'
    if (item.competition) return 'Incheckad · Tävling, inte detta simpass'
    if (['before', 'after'].includes(item.type) && item.activityType && item.activityType !== 'swim') return `Incheckad · ${activityLabel(item.activityType)}, inte detta simpass`
    if (['before', 'after'].includes(item.type) && !item.trainingSlot) return 'Incheckad · Pass ej angivet'
    if (['before', 'after'].includes(item.type) && item.trainingSlot !== slot) return `Incheckad för ${item.trainingSlot === 'morning_swim' ? 'morgonpasset' : 'eftermiddag / kväll'}, inte detta pass`
    const status = item.competition && item.type === 'before' ? '🏁 Ska tävla'
      : item.competition && item.type === 'after' ? '🏅 Har tävlat'
        : item.type === 'after' ? '✓ Har tränat'
          : item.type === 'before' ? '→ Ska träna'
            : item.type === 'sick' ? '🤒 Incheckad · Känner sig sjuk'
              : item.type === 'rest' ? '⏸️ Incheckad · Ingen träning idag' : '✓ Incheckad'
    return item.lateEntry ? `${status} · Efterregistrerad` : status
  }
  return <section className="attendance-panel"><div className="attendance-panel-head"><button aria-busy={attendanceLoading} type="button" className="attendance-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>📋 Närvaro under simpass<span>{attendanceLoading ? 'Hämtar närvaro…' : `${presentCount}/${visible.length} närvarande`}</span></button><button type="button" className="lane-planner-button" onClick={() => setLanePlannerOpen(true)} disabled={attendanceLoading || savingProfiles.size > 0 || !presentCount}>🏊 Banor</button></div>{open && <div className="attendance-body"><div className="library-controls"><label>Simpass<select value={slot} onChange={(event) => setSlot(event.target.value)}><option value="morning_swim">Morgonpass</option><option value="afternoon_swim">Eftermiddag / kväll</option></select></label>{groups.length > 1 && <label>Grupper<select value={group} onChange={(event) => setGroup(event.target.value)}><option value="all">Hela urvalet</option>{groups.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}<label className="attendance-sort"><input type="checkbox" checked={sortPresent} onChange={(event) => setSortPresent(event.target.checked)} /> Visa närvarande först</label></div>{attendanceLoading && <p className="attendance-loading" role="status">⏳ Hämtar närvaron och check-in-svar…</p>}<div className="attendance-list">{visible.map((profile) => { const item = checkinResponses.find((response) => response.profileId === profile.id && response.trainingSlot === slot && response.competition !== true && (!response.activityType || response.activityType === 'swim')) || checkinResponses.find((response) => response.profileId === profile.id); const saving = savingProfiles.has(profile.id); return <button key={profile.id} className={attendance[profile.id] ? 'present' : ''} disabled={attendanceLoading || saving} aria-busy={saving} onClick={() => toggle(profile)}><span>{profile.emoji}</span><strong>{profile.displayName}</strong><small>{saving ? 'Sparar närvaro…' : checkinLabel(item)}</small><b>{saving ? '…' : attendance[profile.id] ? '✓' : '○'}</b></button> })}</div></div>}{lanePlannerOpen && <LaneAssignmentAssistant code={code} profiles={visible.filter((profile) => attendance[profile.id])} date={date} slot={slot} onClose={() => setLanePlannerOpen(false)} />}</section>
}

function LaneAssignmentAssistant({ code, profiles, date, slot, onClose }) {
  const [lanes, setLanes] = useState(4)
  const [mode, setMode] = useState('balanced_freestyle')
  const [distance, setDistance] = useState(50)
  const [fastLane, setFastLane] = useState('none')
  const [laneConfig, setLaneConfig] = useState(() => Array.from({ length: 4 }, () => ({ stroke: 'freestyle', sprinters: false })))
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [generated, setGenerated] = useState(false)
  const [published, setPublished] = useState(false)
  const [laneMap, setLaneMap] = useState({})
  const [laneLabels, setLaneLabels] = useState([])
  const [laneOrder, setLaneOrder] = useState([])
  const [excludedProfileIds, setExcludedProfileIds] = useState([])
  const [draggingProfileId, setDraggingProfileId] = useState(null)
  const [fullScreen, setFullScreen] = useState(false)
  const plannerRef = useRef(null)
  const restoredLanePlan = useRef(false)
  const laneStorageKey = `simkoll-lanes-${code}-${date || todayKey()}-${slot || 'afternoon_swim'}`
  useEffect(() => { apiRequest('/api/profiles?laneTimes=true', code).then((data) => setResults(data.results || [])).catch(() => {}).finally(() => setLoading(false)) }, [code])
  useEffect(() => { setLaneConfig((current) => Array.from({ length: Math.max(1, Number(lanes) || 1) }, (_, index) => current[index] || { stroke: 'freestyle', sprinters: false })); if (restoredLanePlan.current) restoredLanePlan.current = false; else { setGenerated(false); setPublished(false) } }, [lanes])
  useEffect(() => { setLaneLabels((current) => Array.from({ length: Math.max(1, Number(lanes) || 1) }, (_, index) => current[index] || String(index + 1))) }, [lanes])
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(laneStorageKey) || 'null')
      if (!saved?.laneMap) return
      restoredLanePlan.current = true
      if (saved.lanes) setLanes(saved.lanes)
      if (saved.mode) setMode(saved.mode)
      if (saved.distance) setDistance(saved.distance)
      if (Array.isArray(saved.laneConfig)) setLaneConfig(saved.laneConfig)
      if (Array.isArray(saved.laneLabels)) setLaneLabels(saved.laneLabels)
      if (Array.isArray(saved.laneOrder)) setLaneOrder(saved.laneOrder)
      if (Array.isArray(saved.excludedProfileIds)) setExcludedProfileIds(saved.excludedProfileIds)
      setLaneMap(saved.laneMap)
      setGenerated(true)
      setPublished(true)
    } catch { /* en skadad lokal sparning ska inte stoppa banvyn */ }
  }, [laneStorageKey])
  useEffect(() => { const sync = () => setFullScreen(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', sync); return () => document.removeEventListener('fullscreenchange', sync) }, [])
  const strokeLabel = { freestyle: 'Frisim', backstroke: 'Ryggsim', breaststroke: 'Bröstsim', butterfly: 'Fjäril', individual_medley: 'Medley' }
  // Tempus-resultat är normalt lagrade som hundradelar (t.ex. 2773 = 27,73 s
  // och 6004 = 1:00,04). Decimalvärden som redan är sekunder lämnas orörda.
  const normalizedTime = (value) => { const number = Number(value); return Number.isFinite(number) ? (number >= 100 ? number / 100 : number) : Infinity }
  const strokeTerms = { freestyle: ['frisim', 'freestyle'], backstroke: ['rygg', 'backstroke'], breaststroke: ['bröst', 'breaststroke'], butterfly: ['fjäril', 'butterfly'], individual_medley: ['medley'] }
  const bestTime = (profile, stroke = null) => results.filter((item) => {
    if (item.profile_id !== profile.id || !Number.isFinite(Number(item.result_time)) || !new RegExp(`\\b${distance}\\s*(m|meter)?\\b`, 'i').test(String(item.event || ''))) return false
    const terms = stroke ? strokeTerms[stroke] : null
    return !terms || terms.some((term) => String(item.event || '').toLowerCase().includes(term))
  }).reduce((best, item) => Math.min(best, normalizedTime(item.result_time)), Infinity)
  const formatSwimTime = (seconds) => { const minutes = Math.floor(seconds / 60); const remainder = (seconds - minutes * 60).toFixed(2).padStart(5, '0'); return `${minutes}:${remainder}` }
  const timeLabel = (profile, stroke = null) => Number.isFinite(bestTime(profile, stroke)) ? formatSwimTime(bestTime(profile, stroke)) : 'Tid saknas'
  const compareTimes = (a, b, stroke = null) => { const aTime = bestTime(a, stroke || (mode === 'special' ? a.primaryStroke : null)), bTime = bestTime(b, stroke || (mode === 'special' ? b.primaryStroke : null)); if (aTime !== bTime) { if (!Number.isFinite(aTime)) return 1; if (!Number.isFinite(bTime)) return -1; return aTime - bTime } return a.displayName.localeCompare(b.displayName, 'sv') }
  const create = () => {
    const specialStrokeOrder = { freestyle: 0, butterfly: 1, breaststroke: 2, backstroke: 3, individual_medley: 4 }
    const sorted = profiles.slice().sort((a, b) => (mode === 'balanced_special' ? (specialStrokeOrder[a.primaryStroke] ?? 99) - (specialStrokeOrder[b.primaryStroke] ?? 99) : 0) || compareTimes(a, b))
    const next = {}
    const count = Math.max(1, Number(lanes) || 1)
    // I jämna frisimheat placeras de snabbaste centralt, sedan utåt.
    // Exempel: 4 banor => 2, 3, 1, 4 · 3 banor => 2, 1, 3.
    const centerOutOrder = Array.from({ length: count }, (_, index) => index).sort((a, b) => Math.abs(a - (count - 1) / 2) - Math.abs(b - (count - 1) / 2) || a - b)
    const sprintLane = laneConfig.findIndex((config) => config.sprinters)
    const fastestCount = Math.max(1, Math.ceil(sorted.length / count))
    const baseSize = Math.floor(sorted.length / count)
    const remainder = sorted.length % count
    sorted.forEach((profile, index) => {
      let lane
      if (mode === 'balanced_freestyle') lane = centerOutOrder[index % count]
      else if (mode === 'balanced_lanes_freestyle') {
        // Sammanhängande snabbhetsgrupper: snabbast på bana 1, därefter bana 2 osv.
        const largeLaneSize = baseSize + 1
        lane = remainder > 0 && index < remainder * largeLaneSize
          ? Math.floor(index / largeLaneSize)
          : remainder + (baseSize ? Math.floor((index - remainder * largeLaneSize) / baseSize) : 0)
        lane = Math.min(count - 1, lane)
      } else lane = index % count
      if (mode === 'special') { const preferred = laneConfig.findIndex((config) => config.stroke === (profile.primaryStroke || 'freestyle') && !config.sprinters); lane = preferred >= 0 ? preferred : lane }
      if (mode === 'special' && sprintLane >= 0 && index < fastestCount) lane = sprintLane
      if (mode === 'balanced_freestyle' && fastLane !== 'none' && index < fastestCount) lane = Number(fastLane) - 1
      next[profile.id] = lane + 1
    })
    setLaneMap(next); setLaneOrder(sorted.map((profile) => profile.id)); setExcludedProfileIds([]); setGenerated(true); setPublished(false)
  }
  const count = Math.max(1, Number(lanes) || 1)
  const assignmentCount = count
  const assignments = Array.from({ length: assignmentCount }, (_, index) => profiles.filter((profile) => !excludedProfileIds.includes(profile.id) && laneMap[profile.id] === index + 1).sort((a, b) => { const aOrder = laneOrder.indexOf(a.id), bOrder = laneOrder.indexOf(b.id); if (aOrder >= 0 && bOrder >= 0 && aOrder !== bOrder) return aOrder - bOrder; return compareTimes(a, b, mode === 'special' ? laneConfig[index]?.stroke : null) }))
  const orderedLaneViews = assignments.map((lane, index) => ({ lane, index })).sort((a, b) => {
    const aLabel = Number(laneLabels[a.index]); const bLabel = Number(laneLabels[b.index])
    if (Number.isFinite(aLabel) && Number.isFinite(bLabel)) return aLabel - bLabel
    if (Number.isFinite(aLabel)) return -1
    if (Number.isFinite(bLabel)) return 1
    return a.index - b.index
  })
  const moveProfile = (profileId, targetLane) => {
    const target = Number(targetLane)
    if (!target || target < 1 || target > assignmentCount) return
    setLaneMap((current) => {
      const next = { ...current }
      if (!next[profileId] || Number(next[profileId]) === target) return current
      // En manuell flytt ska bara flytta den valda simmaren. Mållanan kan
      // därför tillfälligt innehålla fler simmare – tränaren styr upplägget.
      next[profileId] = target
      return next
    })
    setPublished(false)
  }
  const startDraggingProfile = (event, profileId) => {
    setDraggingProfileId(profileId)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', profileId)
  }
  const dropOnLane = (event, laneIndex) => {
    event.preventDefault()
    const profileId = event.dataTransfer.getData('text/plain') || draggingProfileId
    if (profileId) moveProfile(profileId, laneIndex + 1)
    setDraggingProfileId(null)
  }
  const reorderProfile = (profileId, beforeProfileId) => {
    if (!profileId || !beforeProfileId || profileId === beforeProfileId) return
    setLaneOrder((current) => {
      const next = current.filter((id) => id !== profileId)
      const targetIndex = next.indexOf(beforeProfileId)
      next.splice(targetIndex < 0 ? next.length : targetIndex, 0, profileId)
      return next
    })
    setPublished(false)
  }
  const toggleProfileIncluded = (profileId) => {
    setExcludedProfileIds((current) => current.includes(profileId) ? current.filter((id) => id !== profileId) : [...current, profileId])
    setPublished(false)
  }
  const updateLaneLabel = (index, value) => {
    const currentLabels = laneLabels
    const other = currentLabels.findIndex((label, labelIndex) => labelIndex !== index && String(label).trim() === String(value).trim() && String(value).trim() !== '')
    const nextLabels = [...currentLabels]
    if (other >= 0) {
      nextLabels[other] = currentLabels[index]
      setLaneMap((current) => {
        const next = { ...current }
        Object.keys(next).forEach((profileId) => {
          if (Number(next[profileId]) === index + 1) next[profileId] = other + 1
          else if (Number(next[profileId]) === other + 1) next[profileId] = index + 1
        })
        return next
      })
      setLaneConfig((current) => {
        const next = [...current]
        const temporary = next[index]
        next[index] = next[other]
        next[other] = temporary
        return next
      })
    }
    nextLabels[index] = value
    setLaneLabels(nextLabels)
    setPublished(false)
  }
  const dropOnProfile = (event, targetProfileId) => {
    event.preventDefault()
    event.stopPropagation()
    const profileId = event.dataTransfer.getData('text/plain') || draggingProfileId
    if (profileId) {
      if (Number(laneMap[profileId]) === Number(laneMap[targetProfileId])) reorderProfile(profileId, targetProfileId)
      else moveProfile(profileId, laneMap[targetProfileId])
    }
    setDraggingProfileId(null)
  }
  const dragOverProfile = (event, targetProfileId) => {
    event.preventDefault()
    event.stopPropagation()
    const profileId = event.dataTransfer.getData('text/plain') || draggingProfileId
    if (!profileId || profileId === targetProfileId || Number(laneMap[profileId]) !== Number(laneMap[targetProfileId])) return
    const target = event.currentTarget.getBoundingClientRect()
    const targetLane = assignments.find((items) => items.some((item) => item.id === targetProfileId)) || []
    const sourceIndex = targetLane.findIndex((item) => item.id === profileId)
    const targetIndex = targetLane.findIndex((item) => item.id === targetProfileId)
    if (event.clientY < target.top + target.height / 2 && sourceIndex > targetIndex) reorderProfile(profileId, targetProfileId)
    if (event.clientY >= target.top + target.height / 2 && sourceIndex < targetIndex) reorderProfile(targetProfileId, profileId)
  }
  const saveLanePlan = () => {
    try {
      localStorage.setItem(laneStorageKey, JSON.stringify({ lanes, mode, distance, laneConfig, laneLabels, laneOrder, excludedProfileIds, laneMap, savedAt: new Date().toISOString() }))
      setPublished(true)
    } catch { window.alert('Banfördelningen kunde inte sparas på den här enheten.') }
  }
  const toggleFullscreen = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else if (plannerRef.current?.requestFullscreen) await plannerRef.current.requestFullscreen(); else setFullScreen((value) => !value) } catch { setFullScreen((value) => !value) } }
  return <div className="lane-planner-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section ref={plannerRef} className={`lane-planner-modal${fullScreen ? ' lane-planner-fullscreen' : ''}`} role="dialog" aria-modal="true" aria-labelledby="lane-planner-title"><div className="lane-planner-heading"><div><p className="eyebrow">Närvarande idag · {profiles.length} simmare</p><h2 id="lane-planner-title">Banindelning</h2></div><div className="lane-planner-heading-actions"><button type="button" className="secondary-button" onClick={toggleFullscreen}>{fullScreen || document.fullscreenElement ? '↙ Lämna fullskärm' : '⛶ Fullskärm'}</button><button type="button" className="text-button" onClick={onClose}>Stäng ×</button></div></div><div className="lane-planner-form"><label>Antal banor<input type="number" min="1" max="20" value={lanes} onChange={(event) => { setLanes(event.target.value); setGenerated(false) }} /></label><label>Upplägg<select value={mode} onChange={(event) => { setMode(event.target.value); setGenerated(false) }}><option value="balanced_freestyle">Jämna heat frisim</option><option value="balanced_lanes_freestyle">Jämna banor frisim</option><option value="balanced_special">Jämna heat special</option><option value="special">Specialpass efter simsätt</option></select></label><label>Relevant distans<select value={distance} onChange={(event) => { setDistance(Number(event.target.value)); setGenerated(false) }}><option value="50">50 m · fart</option><option value="100">100 m</option><option value="200">200 m · längre serie</option><option value="400">400 m+</option></select></label>{mode === 'balanced_freestyle' && <label>Snabb bana<select value={fastLane} onChange={(event) => { setFastLane(event.target.value); setGenerated(false) }}><option value="none">Ingen – fördela jämnt</option>{Array.from({ length: Math.max(1, Number(lanes) || 1) }, (_, index) => <option key={index + 1} value={index + 1}>Bana {index + 1} – snabbaste gruppen</option>)}</select></label>}{mode === 'special' && <div className="lane-config-grid lane-planner-wide"><strong>Simsätt per bana</strong><small>Tryck på varje bana och välj simsätt. Markera en bana för sprinters om den ska samla de snabbaste simmarna.</small>{laneConfig.map((config, index) => <article key={index}><strong>Bana {index + 1}</strong><select value={config.stroke} onChange={(event) => { setLaneConfig((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, stroke: event.target.value } : item)); setGenerated(false) }}>{STROKE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><label><input type="checkbox" checked={Boolean(config.sprinters)} onChange={(event) => { setLaneConfig((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, sprinters: event.target.checked } : item)); setGenerated(false) }} /> Sprinterbana</label></article>)}</div>}</div><p className="lane-planner-help">{loading ? 'Hämtar relevanta Tempus-resultat…' : 'Snabbaste sparade tid på vald distans läggs först. Välj snabb bana om de snabbaste ska samlas på samma bana.'}</p><button type="button" className="primary-button" onClick={create}>Skapa banfördelning →</button>{generated && <><div className="lane-planner-results">{orderedLaneViews.map(({ lane, index }) => <article key={index} onDragEnter={(event) => event.preventDefault()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropOnLane(event, index)} onClick={() => { if (draggingProfileId) { moveProfile(draggingProfileId, index + 1); setDraggingProfileId(null) } }}><label className="lane-number">Bana <input type="text" inputMode="numeric" value={laneLabels[index] ?? String(index + 1)} onChange={(event) => updateLaneLabel(index, event.target.value)} /></label>{lane.length ? lane.map((profile) => <span key={profile.id} draggable="true" className={draggingProfileId === profile.id ? 'is-dragging' : ''} onDragStart={(event) => startDraggingProfile(event, profile.id)} onDragOver={(event) => dragOverProfile(event, profile.id)} onDrop={(event) => dropOnProfile(event, profile.id)} onDragEnd={() => setDraggingProfileId(null)} onClick={(event) => { event.stopPropagation(); if (draggingProfileId && draggingProfileId !== profile.id) { if (Number(laneMap[draggingProfileId]) === Number(laneMap[profile.id])) reorderProfile(draggingProfileId, profile.id); else moveProfile(draggingProfileId, laneMap[profile.id]); setDraggingProfileId(null) } else setDraggingProfileId(profile.id) }}><span>{profile.emoji} {profile.displayName}</span>{!fullScreen && <small>{timeLabel(profile, mode === 'special' ? laneConfig[index]?.stroke : null)}</small>}<small className="lane-drag-hint">Dra simmaren uppåt eller nedåt</small><button type="button" className="lane-exclude-button" onClick={(event) => { event.stopPropagation(); toggleProfileIncluded(profile.id) }}>Ta bort</button></span>) : <small>Tom</small>}</article>)}</div>{excludedProfileIds.length > 0 && <div className="lane-excluded-list"><strong>Inte med i banfördelningen</strong>{profiles.filter((profile) => excludedProfileIds.includes(profile.id)).map((profile) => <button type="button" key={profile.id} onClick={() => toggleProfileIncluded(profile.id)}>{profile.emoji} {profile.displayName} · Lägg tillbaka</button>)}</div>}<div className="lane-planner-publish-actions"><button type="button" className="secondary-button" onClick={saveLanePlan}>Spara banfördelning</button>{published && <span>Publicerad för närvarande grupp</span>}</div>{published && !fullScreen && <section className="lane-published-view"><p className="eyebrow">Publicerad banfördelning</p><h3>Så här ser dagens upplägg ut</h3><div>{orderedLaneViews.map(({ lane, index }) => <article key={index}><strong>Bana {laneLabels[index] || index + 1}</strong><small>{laneConfig[index] ? `${strokeLabel[laneConfig[index].stroke] || 'Frisim'}${laneConfig[index].sprinters ? ' · Sprinters' : ''}` : 'Frisim'}</small>{lane.length ? lane.map((profile) => <span key={profile.id}>{profile.emoji} {profile.displayName}</span>) : <em>Tom bana</em>}</article>)}</div></section>}</>}</section></div>
}
