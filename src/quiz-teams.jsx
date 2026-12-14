import React from 'react'
import { MAX_QUIZ_TEAMS } from '../shared/quiz.js'

export const starterTeams = () => [{ name: 'Delfinerna', members: [] }, { name: 'Hajarna', members: [] }]

// Keep manual assignments when the coach changes the audience.
export function arrangeTeams(teams, ids) {
  const available = new Set(ids)
  const next = teams.map(team => ({ ...team, members: team.members.filter(id => available.delete(id)) }))
  for (const id of available) {
    const smallest = next.reduce((a,b) => a.members.length <= b.members.length ? a : b)
    smallest.members.push(id)
  }
  return next
}

function drawTeams(teams, ids) {
  const shuffled = [...ids]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = swap
  }
  return arrangeTeams(teams.map(team => ({ ...team, members: [] })), shuffled)
}

export default function QuizTeams({ teams, ids, people, onChange }) {
  const names = new Map(people.map(person => [person.id, person.name]))
  const move = (id, index) => onChange(teams.map((team,i) => ({ ...team,
    members: i === index ? [...team.members, id] : team.members.filter(member => member !== id),
  })))
  const addTeam = () => {
    let n = teams.length + 1
    while (teams.some(team => team.name === 'Lag ' + n)) n++
    onChange([...teams, { name: 'Lag ' + n, members: [] }])
  }

  return <section className="quiz-teams">
    <h3>Fördela simmarna</h3>
    <p>Välj simmare ovan. De fördelas automatiskt. Byt lagnamn eller flytta en simmare med menyn vid namnet. Lagen gäller bara här.</p>
    <div className="quiz-team-tools">
      <button type="button" className="secondary-button" disabled={teams.length >= MAX_QUIZ_TEAMS} onClick={addTeam}>+ Lägg till lag</button>
      <button type="button" className="secondary-button" disabled={ids.length < 2}
        onClick={() => onChange(drawTeams(teams, ids))}>Lotta jämna lag</button>
    </div>
    <div className="quiz-team-grid">
      {teams.map((team,index) => <section key={index} style={{'--team-color': ['#087a80','#6951af','#bc571d','#317539'][index % 4]}}>
        <div>
          <strong>Lag {index+1} · {team.members.length} simmare</strong>
          {teams.length > 2 && <button className="text-button" type="button" aria-label={'Ta bort lag ' + (index+1)}
            onClick={()=>onChange(arrangeTeams(teams.filter((_,i)=>i!==index), ids))}>Ta bort</button>}
        </div>
        <input aria-label={'Namn på lag ' + (index+1)} value={team.name} maxLength={40}
          onChange={event => onChange(teams.map((item,i)=>i===index ? {...item,name:event.target.value} : item))}/>
        {!team.members.length && <small>Välj fler simmare eller flytta hit en deltagare.</small>}
        {team.members.map(id => <label key={id}><span>{names.get(id) || 'Ej tillgänglig'}</span>
          <select aria-label={'Flytta ' + names.get(id)} value={index} onChange={event => move(id,Number(event.target.value))}>
            {teams.map((option,i)=><option value={i} key={i}>{index === i ? 'Flytta till…' : option.name || 'Lag ' + (i+1)}</option>)}
          </select>
        </label>)}
      </section>)}
    </div>
  </section>
}
