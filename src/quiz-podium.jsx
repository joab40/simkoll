import React from 'react'

const medals = ['🥇', '🥈', '🥉']
const score = new Intl.NumberFormat('sv-SE')

export default function QuizPodium({ entries, questionCount, compact = false }) {
  if (!entries.length) return <p>Inga svar kom in i quizet.</p>
  const places = [1, 2, 3].filter(rank => entries.some(person => person.rank === rank))
  const winners = entries.filter(person => person.rank === 1)
  return <>
    {!compact && <section className="quiz-podium" aria-label="Prispall"
      style={{ '--finale': (places.length - 1) * 1.4 + .25 + 's' }}>
      <h3>{winners.length > 1 ? 'Delad seger!' : 'Prispall'}</h3>
      <div className="podium-places">
        {places.map((rank, index) => <div key={rank} data-rank={rank} className="podium-place"
          style={{ '--reveal': (places.length - index - 1) * 1.4 + 's' }}>
          <div className="podium-names">
            {entries.filter(person => person.rank === rank).map((person,i) => <div key={i}>
              <span aria-hidden="true">{person.emoji || '🏊'}</span>
              <strong>{person.name}</strong>
              <small>{person.correctCount} av {questionCount} rätt</small>
            </div>)}
          </div>
          <div className="podium-step">
            <span aria-label={'Plats ' + rank}>{medals[rank - 1]}</span>
            <b>{score.format(entries.find(person => person.rank === rank).points)} p</b>
          </div>
        </div>)}
      </div>
      <div className="podium-confetti" aria-hidden="true">
        {Array.from({ length: 48 }, (_, i) => <i key={i} style={{ left: (i * 37 % 100) + '%', '--lag': (i % 9) * .1 + 's' }}/>)}
      </div>
    </section>}
    <ol className={compact ? 'quiz-standings' : 'quiz-live-ranking podium-ranking'}
      style={{ '--delay': (places.length - 1) * 1.4 + .65 + 's' }}>
      {entries.map((person, i) => <li key={i} data-winner={person.rank === 1 || undefined}>
        <span className="quiz-live-place">{person.rank}</span>
        <div className="quiz-live-ranking-name"><strong>{person.name}</strong><small>{person.correctCount} av {questionCount} rätt</small></div>
        <div className="quiz-live-score"><strong>{score.format(person.points)}</strong><small>poäng</small></div>
      </li>)}
    </ol>
  </>
}
