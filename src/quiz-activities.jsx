import ModuleHelp from './module-help.jsx'
import React from 'react'
import { activityNames } from '../shared/quiz.js'

const activities = {
  knowledge: ['#a06400', '#fff3ce', 'Rätt svar, poäng och livequiz.', 'Vilket simsätt inleder individuell medley?', 'M6 3h12v5a6 6 0 0 1-12 0ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 2v5m-5 2h10'],
  poll: ['#1379aa', '#dff4ff', 'Låt gruppen rösta på ett förslag.', 'Vad vill ni fokusera på nästa vecka?', 'M2 20h20M5 20V4h14v16M8 11l3 3 5-6'],
  cloud: ['#7652c9', '#eee7ff', 'Ett ord var. Vanliga ord blir större.', 'Vilket ord beskriver vårt lag?', 'M7 19a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.6 4.6 0 0 1-1 9Z'],
  open: ['#007d70', '#daf6ed', 'Samla idéer och reflektioner i fritext.', 'Vad vill ni ta med er från lägret?', 'M3 3h13v10H8l-5 4ZM10 17h7l4 4V8h-2'],
  scale: ['#365fbe', '#e3edff', 'Skatta från 1 till 5 och se snittet.', 'Hur trygg känner du dig i starten?', 'M3 5h18M3 12h18M3 19h18M8 3v4m8 3v4m-6 3v4'],
  team: ['#bd5114', '#ffeadb', 'Skapa egna lag och tävla live eller i egen takt.', 'Hur många längder är 400 m i kortbana?', 'M2 2l5 1 12 12-4 4L3 7ZM14 20l6-6m-3 3 5 5M14 7l4-4 4-1-1 5-4 4M4 14l6 6m-3-3-5 5'],
}

export function activityExample(kind) {
  const prompt = activities[kind][3]
  const title = { knowledge: 'Simregler', team: 'Bassängkampen', cloud: 'Vårt lag',
    poll: 'Nästa veckas träning', scale: 'Starten', open: 'Efter lägret' }[kind]
  const choices = {
    knowledge: ['Fjärilsim', 'Ryggsim', 'Bröstsim', 'Frisim'],
    poll: ['Starter', 'Vändningar', 'Fart', 'Teknik'],
    team: ['8', '12', '16', '20'],
  }
  return { title, question: { prompt, options: choices[kind] || [], correctIndex: kind === 'knowledge' ? 0 : kind === 'team' ? 2 : null } }
}

export function ActivityIcon({ kind = 'knowledge' }) {
  const [ink, bg, , , path] = activities[kind]
  return <span className="qa-symbol" style={{ background: bg, color: ink }} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
  </span>
}

export function ActivityPicker({ choose, children }) {
  return <>
    <header className="coach-module-heading"><div><h1>Quiz<ModuleHelp moduleKey="quiz" /></h1><p>Skapa egna frågor eller importera ett quiz från ChatGPT.</p></div>{children}</header>
    <section className="qa-picker">
      <div className="qa-grid">
        {Object.entries(activities).map(([kind, [ink, , description, example]]) =>
          <button type="button" key={kind} style={{'--accent':ink}} onClick={() => choose(kind)}>
            <ActivityIcon kind={kind}/><strong>{activityNames[kind]}</strong><span aria-hidden="true">→</span>
            <span>{description}</span><em>“{example}”</em>
          </button>)}
      </div>
      <p>Efter publicering får simmarna ett kort på startsidan. Välj <b>Presentera</b> för att gå igenom svaren på storbild.</p>
    </section>
  </>
}

export function ActivityHint({ kind }) {
  return <div className="qa-hint"><ActivityIcon kind={kind}/><span>{({
    team: 'Välj minst två träningsgrupper. Varje grupp är ett lag. Andelen rätt bland dem som svarat avgör placeringen.',
    scale: 'Skriv en fråga där 1 betyder väldigt lite och 5 väldigt mycket. Du får se snittet och fördelningen.',
    poll: 'Varje simmare väljer ett alternativ per fråga. Resultatet visas i antal och procent.',
    open: 'Varje svar får vara högst 320 tecken. Välj själv vilka svar som visas på storbild.',
    cloud: 'Varje simmare skriver ett ord per fråga. Välj själv vilka ord som visas på storbild.',
  })[kind]}</span></div>
}

export function TeamTable({ results, groups, questionCount, final = false }) {
  const names = new Map(groups)
  const teams = (results.teams || []).map(team => ({ ...team,
    score: team.points != null ? team.points / team.members : 100 * team.correct / (team.members * questionCount),
  })).sort((a,b) => b.score - a.score)
  const teamName = team => team.name || names.get(team.id) || team.id
  const winners = teams.filter(team => team.score === teams[0].score)
  return <div className="qa-teams">
    {final && winners.length > 0
      ? <header className="quiz-team-victory"><span>{winners.length > 1 ? 'Delad seger' : 'Vinnande lag'}</span>
          <h3>🏆 {winners.map(teamName).join(' · ')}</h3></header>
      : <h3>Lagställning</h3>}
    {!teams.length && <p>Väntar på lagens svar…</p>}
    {teams.map(team => {
      const rank = teams.findIndex(t => t.score === team.score) + 1
      return <div key={team.id} data-leader={rank === 1}>
        <b>{rank}</b>
        <span>{teamName(team)} · {team.members} deltagare</span>
        <strong>{team.score.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} {team.points != null ? 'p i snitt' : '% rätt'}</strong>
      </div>
    })}
  </div>
}

export function WrittenResults({ kind, items, selected, onSelect }) {
  if (!items.length) return <p>Väntar på svar…</p>
  if (onSelect) return <fieldset className="qa-review"><legend>Välj vad som får visas på storbild</legend>
    <button className="text-button" type="button" onClick={()=>onSelect(items.map(item=>item.text))}>Välj alla</button>
    <button className="text-button" type="button" onClick={()=>onSelect([])}>Rensa val</button>
    {items.map(({text,count}) => <label key={text}><input type="checkbox" checked={selected.includes(text)}
      onChange={event=>onSelect(event.target.checked ? [...selected,text] : selected.filter(t=>t!==text))}/>{text} <b>×{count}</b></label>)}
  </fieldset>
  const visible = items.filter(item => selected.includes(item.text))
  if (!visible.length) return <p>Inga svar valda för storbild.</p>
  if (kind === 'open') return <div className="qa-notes">{visible.map(({text,count})=><blockquote key={text}>{text}{count>1 && <small> ×{count}</small>}</blockquote>)}</div>
  return <div className="qa-cloud">{visible.map(({text,count})=><strong key={text}
    style={{fontSize:(1.1 + 2.4 * Math.sqrt((count-1)/Math.max(1,visible[0].count-1)))+'em'}}>{text} <small>×{count}</small></strong>)}</div>
}

export function ScaleMean({ counts }) {
  const total = counts.reduce((a,b)=>a+b,0)
  return total > 0 && <p className="qa-mean">Snitt <b>{(counts.reduce((sum,n,i)=>sum+n*(i+1),0)/total).toLocaleString('sv-SE',{maximumFractionDigits:1})} / 5</b></p>
}
