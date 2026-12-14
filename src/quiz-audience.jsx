import React, { useEffect, useState } from 'react'

const byName = new Intl.Collator('sv-SE', { numeric: true, sensitivity: 'base' }).compare

export function useQuizPeople(code, request, enabled) {
  const [people, setPeople] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    request('/api/community?quiz=people', code, { signal: controller.signal, retry: false }).then(data => {
      if (!controller.signal.aborted) { setPeople(data.people); setError('') }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message)
    })
    return () => controller.abort()
  }, [code, request, enabled, attempt])
  const reload = () => { setError(''); setPeople(null); setAttempt(current => current + 1) }
  return { people, error, reload }
}

export default function QuizAudience({ teamMode, mode, clubAvailable, groups, targetGroups, targetProfiles, recipients, onMode, onGroups, onProfiles }) {
  const [search, setSearch] = useState('')
  const selected = new Set(targetProfiles)
  const matchingText = search.trim().toLocaleLowerCase('sv-SE')
  const activeGroups = new Set(groups.map(([id]) => id))
  const people = recipients.people?.filter(person => activeGroups.has(person.group))
  const eligible = new Set(people?.map(person => person.id))
  const unavailable = targetProfiles.filter(id => !eligible.has(id))
  const togglePeople = ids => {
    const remove = ids.every(id => selected.has(id))
    for (const id of ids) {
      if (remove) selected.delete(id)
      else selected.add(id)
    }
    onProfiles([...selected])
  }
  return <fieldset className="quiz-audience">
    <legend>{teamMode ? 'Vilka lag ska tävla?' : 'Vem ska få aktiviteten?'}</legend>
    <div className="quiz-group-pills">
      {clubAvailable && <label><input type="radio" name="quiz-audience" checked={mode === 'club'} onChange={() => onMode('club')} /> Hela klubben</label>}
      <label><input type="radio" name="quiz-audience" checked={mode === 'groups'} onChange={() => onMode('groups')} /> {teamMode ? 'Träningsgrupper' : 'Hela grupper'}</label>
      <label><input type="radio" name="quiz-audience" checked={mode === 'people'} onChange={() => onMode('people')} /> {teamMode ? 'Utvalda per träningsgrupp' : 'Välj simmare'}</label>
      {teamMode && <label><input type="radio" name="quiz-audience" checked={mode === 'custom'} onChange={() => onMode('custom')} /> Egna lag</label>}
    </div>
    {mode === 'groups' && <div className="quiz-group-pills quiz-target-groups">
      {groups.map(([id, name]) => <label key={id}><input type="checkbox" checked={targetGroups.includes(id)}
        onChange={() => onGroups(targetGroups.includes(id) ? targetGroups.filter(group => group !== id) : [...targetGroups, id])} /> {name}</label>)}
      {!groups.length && <p className="empty">Det finns inga aktiva grupper att välja.</p>}
    </div>}
    {(mode === 'people' || mode === 'custom') && <div className="quiz-people-picker">
      {recipients.error && <p className="quiz-error" role="alert">{recipients.error}
        {' '}<button type="button" className="text-button" onClick={recipients.reload}>Hämta igen</button></p>}
      {!recipients.error && !people && <p className="empty" role="status">Hämtar simmarna…</p>}
      {people && <>
        <div className="quiz-people-tools">
          <label><span className="sr-only">Sök simmare</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Sök simmare…" /></label>
          <span className="quiz-pill" data-tone="open" aria-live="polite">{selected.size - unavailable.length} valda</span>
        </div>
        {unavailable.length > 0 && <p className="quiz-error" role="status">
          {unavailable.length} tidigare val kan inte längre få quizet.
          {' '}<button type="button" className="text-button" onClick={() => onProfiles(targetProfiles.filter(id => eligible.has(id)))}>Rensa otillgängliga val</button>
        </p>}
        <div className="quiz-people-groups">
          {groups.map(([id, name]) => {
            const members = people.filter(person => person.group === id).sort((a, b) => byName(a.name, b.name))
            const visible = members.filter(person => person.name.toLocaleLowerCase('sv-SE').includes(matchingText))
            if (!visible.length) return null
            const count = members.filter(person => selected.has(person.id)).length
            return <details key={id} open={matchingText ? true : undefined} className="quiz-people-group">
              <summary><strong>{name}</strong><span>{count} av {members.length} valda</span></summary>
              {!matchingText && <button type="button" className="text-button quiz-select-group"
                onClick={() => togglePeople(members.map(person => person.id))}>{count === members.length ? 'Avmarkera hela gruppen' : 'Välj hela gruppen'}</button>}
              <div className="quiz-person-options">
                {visible.map(person => <label key={person.id}>
                  <input type="checkbox" checked={selected.has(person.id)} onChange={() => togglePeople([person.id])} />
                  <span aria-hidden="true">{person.emoji}</span><span>{person.name}</span>
                </label>)}
              </div>
            </details>
          })}
          {!people.some(person => person.name.toLocaleLowerCase('sv-SE').includes(matchingText)) && <p className="empty">Inga simmare att visa.</p>}
        </div>
      </>}
    </div>}
  </fieldset>
}
