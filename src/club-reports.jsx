import ModuleHelp, { CoachTitle } from './module-help.jsx'
import React, { useEffect, useRef, useState } from 'react'
import { UNASSIGNED } from '../shared/coach-group-filter.js'
import { apiRequest } from './api-request.js'
import { reportDates, reportTypes, reportPeriods, periods } from '../shared/reports.js'
import { stockholmActivityDay, shiftActivityDay, validActivityDay } from '../shared/activity-streak.js'
import ReportOutput from './report-output.jsx'
import './club-reports.css'

const endpoint = '/api/weekly-report?report=club'
const icons = {
  overview:'M4 20V4h16v16z M8 15v-3m4 3V8m4 7v-5',
  training:'M3 9q3 -3 6 0t6 0t6 0 M3 15q3 -3 6 0t6 0t6 0',
  attendance:'M5 5h14v15H5z M9 3v4m6-4v4M8 13l3 3 5-6',
  health:'M3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3q0 4-9 12Q3 13 3 9z M4 12h5l2-3 2 6 2-3h5',
  results:'M7 4h10v5a5 5 0 0 1-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 2v6m-4 0h8',
  progress:'M3 18l6-7 4 3 8-10m-7 0h7v7',
  groups:'M3 20h18M6 17V9h4v8m4 0V4h4v13',
  engagement:'M3 5h18v12H9l-5 4v-4H3z M7 9h10m-10 4h6',
  planning:'M4 5h16v15H4z M4 10h16M9 3v4m6-4v4m-7 7h3m3 0h2',
}
export default function ClubReports({ code, selectedGroups, allGroupsSelected, unassigned, aiEnabled, initialType, request = apiRequest }) {
  const [options,setOptions] = useState(null)
  const [attempt,setAttempt] = useState(0)
  const [error,setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    request(endpoint,code,{signal:controller.signal}).then(data => {
      if (!controller.signal.aborted) setOptions(data)
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  },[code,attempt,request])
  if (error || !options?.groups.length || !options.types.length) return <>
    <header className="coach-module-heading"><div><CoachTitle moduleKey="reports" /></div></header>
    {error ? <p role="alert">{error} <button type="button" className="secondary-button" onClick={() => setAttempt(n => n+1)}>Försök igen</button></p>
      : !options ? <p role="status">Hämtar rapportval…</p>
      : <p>Du saknar rapporttyper eller grupper. Be huvudtränaren kontrollera dina val under Tränarkonton.</p>}
  </>
  const generate = body => request(endpoint,code,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const initial = unassigned ? [UNASSIGNED] : allGroupsSelected ? options.groups.map(g=>g.id) : selectedGroups
  return <ReportBuilder options={options} generate={generate} selectedGroups={initial} aiEnabled={aiEnabled} initialType={initialType} />
}

function ReportBuilder({options,generate,selectedGroups,aiEnabled,initialType}) {
  const today = stockholmActivityDay()
  const [type,setType] = useState(options.types.includes(initialType) ? initialType : options.types[0])
  const [preset,setPreset] = useState('month')
  const [range,setRange] = useState(() => ({...reportDates('month',today), end:today}))
  const [compare,setCompare] = useState('previous')
  const [groups,setGroups] = useState(() => options.groups.filter(g => selectedGroups.includes(g.id)).map(g => g.id))
  const [person,setPerson] = useState('')
  const [board,setBoard] = useState(false)
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  const [result,setResult] = useState(null)
  const top = useRef(null)
  const available = options.groups.filter(g => type !== 'results' || options.competitionGroups.includes(g.id))
  const selected = available.filter(g => groups.includes(g.id))
  const people = options.people.filter(p => selected.some(g => g.id === p.group)).sort((a,b) => a.name.localeCompare(b.name,'sv'))
  const criteria = { type,...range,compare,groupIds:selected.map(g => g.id),profileId:person,board }
  const periodsToShow = reportPeriods(criteria)
  const allLabel = options.clubWide && available.length===options.groups.length ? 'Hela klubben' : 'Alla tillgängliga'
  const scope = person ? people.find(p => p.id === person)?.name : allLabel === 'Hela klubben' && selected.length===available.length ? allLabel : selected.map(g => g.name).join(' · ')
  const changeGroup = next => { setGroups(next); setPerson(''); setError('') }
  function choosePeriod(key, date) {
    setPreset(key)
    if (key !== 'custom') {
      const next = reportDates(key,date)
      setRange({...next,end:next.end > today ? today : next.end})
    }
  }
  function show(report) {
    setResult(report)
    requestAnimationFrame(() => top.current?.scrollIntoView({block:'start'}))
  }
  async function submit(event) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try { show(await generate(criteria)) }
    catch (e) { setError(e.message) }
    finally { setPending(false) }
  }
  return <section className="club-reports" ref={top}>
    {result ? <ReportOutput report={result} scope={scope} onEdit={() => show(null)}
      ask={aiEnabled && !person && !board && type !== 'health' && result.count >= 5 ? question => generate({...criteria,question}) : null} /> :
    <form onSubmit={submit} onChange={() => setError('')}>
      <header className="coach-module-heading"><div><h1>Rapporter<ModuleHelp moduleKey="reports" /></h1>
        <p>Välj vad du vill följa upp. Du kan jämföra perioder, presentera resultatet och exportera siffrorna.</p></div>
      </header>
      <fieldset disabled={pending}>
        <legend>Välj rapport</legend>
        <div className="report-types">
          {options.types.map(key => <button key={key} type="button" aria-pressed={type===key} onClick={() => {
            setType(key); setBoard(false); setPerson(''); setError('')
          }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[key]} /></svg>
            <span><strong>{reportTypes[key][0]}</strong><small>{reportTypes[key][1]}</small></span>
          </button>)}
        </div>
      </fieldset>
      <fieldset className="report-config" disabled={pending}>
        <legend>Period och urval</legend>
        <div className="report-range">
          <label>Period<select value={preset} onChange={e => choosePeriod(e.target.value,today)}>
            {Object.entries(periods).map(([id,label]) => <option value={id} key={id}>{label}</option>)}
          </select></label>
          {['start','end'].map(key => <label key={key}>{key === 'start' ? 'Från' : 'Till'}<input type="date" required min="2000-01-01" max={today} value={range[key]}
            onChange={e => { setPreset('custom'); setRange({...range,[key]:e.target.value}) }} /></label>)}
          <label>Jämför med<select value={compare} onChange={e => setCompare(e.target.value)}>
            <option value="previous">Föregående period</option><option value="year">Samma tid förra året</option><option value="none">Ingen jämförelse</option>
          </select></label>
        </div>
        <div className="report-range-info">
          {preset !== 'custom' && validActivityDay(range.start) && <>
            <button type="button" className="text-button" onClick={() => choosePeriod(preset,shiftActivityDay(range.start,-1))}>← Föregående</button>
            <button type="button" className="text-button" disabled={range.end>=today} onClick={() => choosePeriod(preset,shiftActivityDay(range.end,1))}>Nästa →</button>
          </>}
          {!periodsToShow ? <small role="alert">Ange en giltig period på högst 366 dagar.</small> : periodsToShow[1] &&
            <small>Jämförs med {periodsToShow[1].start} – {periodsToShow[1].end}</small>}
        </div>
        <div className="report-selection">
          <strong>Träningsgrupper</strong>
          <div className="report-groups">
            <button type="button" aria-pressed={selected.length===available.length} onClick={() => changeGroup(available.map(g => g.id))}>{allLabel}</button>
            {available.map(g => <button type="button" key={g.id} aria-pressed={groups.includes(g.id)}
              onClick={() => changeGroup(groups.includes(g.id) ? groups.filter(id => id!==g.id) : [...groups,g.id])}>
              {groups.includes(g.id) && '✓ '}{g.name}
            </button>)}
          </div>
          {type==='results' && available.length < options.groups.length && <small>Här visas grupper med Tävlingsresultat aktiverat.</small>}
          {type==='groups' && selected.length<2 && <small>Välj minst två grupper.</small>}
          {!selected.length && <small>Välj en grupp för att fortsätta.</small>}
          {!!options.people.length && type!=='groups' && !board && <label>Simmare<select value={person} onChange={e=>setPerson(e.target.value)}>
            <option value="">Alla i valda grupper</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>}
          {type==='overview' && <label className="report-board"><input type="checkbox" checked={board} onChange={e=>{setBoard(e.target.checked);setPerson('')}} />
            <span><strong>Styrelseversion</strong><small>Endast totalsiffror för minst fem simmare. Inga namn eller hälsouppgifter.</small></span></label>}
        </div>
        <div className="report-submit">
          {error && <span role="alert" className="form-error">{error}</span>}
          <button type="submit" className="primary-button" aria-busy={pending} disabled={pending || !periodsToShow || selected.length < (type==='groups' ? 2 : 1)}>
            {pending ? 'Skapar rapport…' : 'Skapa rapport →'}
          </button>
        </div>
      </fieldset>
    </form>}
  </section>
}
