import { CoachTitle } from './module-help.jsx'
import { AsyncButton } from './async-button.jsx'
import { useState, useEffect } from 'react'
import { rewardProgress, rewardDistribution } from '../shared/reward-levels.js'
import { apiRequest } from './api-request.js'
import { deferredPanel } from './deferred-panel.jsx'
import { confirmDestructive } from './coach-actions.js'

const RewardArtStudio = deferredPanel(() => import('./reward-art-studio.jsx'))

export default function CoachRewards({ code, accountRole = 'coach' }) {
  const [data, setData] = useState({ levels: [], rules: [], profiles: [] })
  const [drafts, setDrafts] = useState({})
  const [newLevel, setNewLevel] = useState({ name: 'Platina', emoji: '🏅', minPoints: 400 })
  const [status, setStatus] = useState('Hämtar kompletta poäng…')
  const load = () => apiRequest('/api/points', code).then((next) => { setData(next); setDrafts(Object.fromEntries(next.levels.map((level) => [level.id, { ...level }]))); setStatus('') })
  useEffect(() => { load().catch((error) => setStatus(error.message)) }, [code])
  const levelFor = (total, levels) => rewardProgress(total, levels).current
  const distribution = rewardDistribution(data.profiles, data.levels)
  const updateDraft = (id, key, value) => setDrafts((current) => ({ ...current, [id]: { ...current[id], [key]: value } }))
  const save = async (level) => {
    const draft = drafts[level.id]
    const previewLevels = data.levels.map((item) => item.id === level.id ? { ...draft, minPoints: Number(draft.minPoints) } : item)
    const affected = data.profiles.filter((profile) => levelFor(profile.total, data.levels)?.id !== levelFor(profile.total, previewLevels)?.id).length
    if (draft.minPoints === 0 && level.minPoints !== 0) return window.alert('Startnivån måste ligga på 0 poäng.')
    if (!window.confirm(`${affected} profil${affected === 1 ? '' : 'er'} kan få en annan nivå. Vill du spara ändringen?`)) return
    try { await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update-level', ...draft, minPoints: Number(draft.minPoints) }) }); await load() } catch (error) { window.alert(error.message) }
  }
  const add = async (event) => {
    event.preventDefault()
    try { await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'add-level', ...newLevel, minPoints: Number(newLevel.minPoints) }) }); setNewLevel({ name: '', emoji: '🏅', minPoints: '' }); await load() } catch (error) { window.alert(error.message) }
  }
  const remove = async (level) => {
    if (!confirmDestructive(`Nivån “${level.name}” tas bort. Simmarnas poäng behålls och deras nivå räknas om.`)) return
    try { await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete-level', id: level.id }) }); await load() } catch (error) { window.alert(error.message) }
  }
  return <section className="coach-rewards"><div className="coach-module-heading period-heading"><div><CoachTitle moduleKey="rewards" as="h2" /></div></div>{status ? <p className="form-error">{status}</p> : <><div className="reward-admin-grid"><section className="coach-card"><h3>Så får simmarna poäng</h3><div className="point-rules">{data.rules.map((rule) => <div key={rule.activity}><strong>{rule.activity}</strong><b>+{rule.points} p</b><small>{rule.limit}</small></div>)}</div></section><section className="coach-card"><h3>Fördelning just nu</h3><div className="level-distribution level-distribution-grid">{data.levels.map((level) => <div key={level.id}><span>{level.emoji}</span><strong>{distribution.get(level.id) || 0}</strong><small>{level.name}</small></div>)}</div><p className="reward-note">{data.profiles.length} aktiva, godkända profiler · testprofiler ingår inte. Samma fullständiga poängsumma används i simmarvyn och tränarvyn.</p><p className="reward-note">Nivån visar aktivitet och positiva bidrag i Simkoll. Den bedömer inte simmarens prestation eller förmåga.</p></section></div><section className="level-editor"><div><h3>Nivågränser</h3><small>Simmarnas poäng förändras inte när en gräns ändras.</small></div>{data.levels.map((level, index) => { const draft = drafts[level.id] || level; return <article key={level.id}><input className="emoji-input" aria-label="Emoji" maxLength="16" value={draft.emoji} onChange={(event) => updateDraft(level.id, 'emoji', event.target.value)} /><input aria-label="Nivåns namn" maxLength="30" value={draft.name} onChange={(event) => updateDraft(level.id, 'name', event.target.value)} /><label>Från <input type="number" min={index === 0 ? 0 : 1} disabled={index === 0} value={draft.minPoints} onChange={(event) => updateDraft(level.id, 'minPoints', event.target.value)} /> poäng</label><span>{data.profiles.filter((profile) => levelFor(profile.total, Object.values(drafts).map((item) => ({ ...item, minPoints: Number(item.minPoints) })))?.id === level.id).length} profiler i förhandsvisningen</span><AsyncButton onClick={() => save(level)}>Spara</AsyncButton>{index > 0 && <button className="delete-level" onClick={() => remove(level)}>Radera</button>}</article> })}<form className="add-level" onSubmit={add}><input className="emoji-input" required maxLength="16" value={newLevel.emoji} onChange={(event) => setNewLevel({ ...newLevel, emoji: event.target.value })} /><input required maxLength="30" placeholder="Ny nivå" value={newLevel.name} onChange={(event) => setNewLevel({ ...newLevel, name: event.target.value })} /><label>Från <input type="number" min="1" required value={newLevel.minPoints} onChange={(event) => setNewLevel({ ...newLevel, minPoints: event.target.value })} /> poäng</label><button className="primary-button">Lägg till nivå +</button></form></section>{['head_coach', 'superadmin'].includes(accountRole) && <RewardArtStudio levels={data.levels} code={code} onSaved={load} accountRole={accountRole} />}</>}</section>
}
