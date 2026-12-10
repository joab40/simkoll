import React, { useState } from 'react'
import { coachWeekAddDays } from '../shared/coach-week.js'
import { flightTaperComparison } from '../shared/flight-taper-profile.js'
import { FLIGHT_TAPER_JOURNEY_DAYS, flightTaperJourney } from '../shared/flight-taper-journey.js'
import { formatTrainingTime } from '../shared/swim-times.js'

const dateLabel = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const shortDate = date => dateLabel.format(new Date(date + 'T12:00Z'))
const comparisonDate = (date, current) => shortDate(date) + (date.slice(0, 4) === current.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`)
const number = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 })
const seconds = new Intl.NumberFormat('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const average = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 1 })
const labels = {
  'race-pb': 'Tempus-PB',
  'race-result': 'Tävlingsresultat från Tempus',
  'under-pb': 'Snabbare än tidigare Tempus-PB',
  improved: 'Snabbare registrerad tid',
  test: 'Registrerat testlopp',
  competition: 'Registrerat tävlingsresultat',
}
const position = (index, length) => 2 + 96 * index / (length - 1)

function comparisonDifference(centis, reference) {
  const delta = reference - centis
  if (!delta) return 'Samma tid'
  return `${seconds.format(Math.abs(delta) / 100)} s ${delta > 0 ? 'snabbare' : 'långsammare'}`
}

export function FlightTimeReferences({ date, centis, pb, tests, missingPb }) {
  if (!pb && !tests && !missingPb) return null
  const testDetails = [
    tests?.reference != null && `Median ${formatTrainingTime(tests.reference)} · ${tests.priorDays} testdagar`,
    tests?.taperStart && `Toppning från ${comparisonDate(tests.taperStart, date)}`,
  ].filter(Boolean).join(' · ')
  return <div className="flight-time-references">
    {(pb || missingPb) && <div className={`flight-time-reference${pb && centis < pb.centis ? ' is-faster' : ''}`}>
      <span>Pers i Tempus</span>
      <strong>{pb ? comparisonDifference(centis, pb.centis) : 'Jämförelse saknas'}</strong>
      <small>{pb ? `${formatTrainingTime(pb.centis)} · ${comparisonDate(pb.date, date)}` : missingPb}</small>
    </div>}
    {tests && <div className={`flight-time-reference${tests.reference > centis ? ' is-faster' : ''}`}>
      <span>{tests.taperStart ? 'Testreferens inför toppningen' : 'Testreferens · 56 dagar'}</span>
      <strong>{tests.reference == null ? `${tests.priorDays} av 3 jämförbara testdagar` : comparisonDifference(centis, tests.reference)}</strong>
      {testDetails && <small>{testDetails}</small>}
    </div>}
  </div>
}

function Trend({ metric, dates, comparison }) {
  const { points, max, label, key } = metric
  const y = value => 13 + 74 * (max - value) / (max - 1)
  const x = index => `${position(index, dates.length)}%`
  const hasCompetition = points.some(point => Number.isFinite(point.competitionValue))
  const hasData = hasCompetition || points.some(point => Number.isFinite(point.value))
  const { recent, previous } = comparison
  return <div className={`taper-journey-trend taper-journey-${key}`}>
    <div className="taper-journey-label">
      <strong>{label} <small>1–{max}</small></strong>
      {previous.mean != null && recent.mean != null && <span title={`${previous.samples} respektive ${recent.samples} rapporterade dagar`}>
        Veckosnitt <b>{average.format(previous.mean)} → {average.format(recent.mean)}</b>
      </span>}
      {hasCompetition && <span className="taper-journey-race-feel">◆ Fartkänsla efter tävling</span>}
    </div>
    {hasData ? <svg role="img" aria-label={`${label} dag för dag på skalan 1 till ${max}`}>
      {[13, 50, 87].map(level => <line className="taper-journey-grid" key={level} x1={x(0)} x2={x(dates.length - 1)} y1={`${level}%`} y2={`${level}%`} />)}
      <line className="taper-journey-divider" x1="50%" x2="50%" y1="13%" y2="87%" />
      {points.slice(1).map(({ trend }, index) => trend != null && points[index].trend != null &&
        <line className="taper-journey-line" key={dates[index + 1]} x1={x(index)} x2={x(index + 1)}
          y1={`${y(points[index].trend)}%`} y2={`${y(trend)}%`} />)}
      {points.map(({ value }, index) => Number.isFinite(value) &&
        <circle key={dates[index]} cx={x(index)} cy={`${y(value)}%`} r="3.5">
          <title>{`${shortDate(dates[index])} · ${number.format(value)} av ${max}`}</title>
        </circle>)}
      {points.map(({ competitionValue }, index) => Number.isFinite(competitionValue) &&
        <svg key={dates[index]} x={x(index)} y={`${y(competitionValue)}%`} width="1" height="1" overflow="visible">
          <path className="taper-journey-race-feel-mark" d="M 0 -5 L 5 0 L 0 5 L -5 0 Z">
            <title>{`${shortDate(dates[index])} · ${competitionValue} av ${max} efter tävling`}</title>
          </path>
        </svg>)}
    </svg> : <p className="flight-muted">Inga rapporterade värden i perioden.</p>}
  </div>
}

export default function FlightTaperJourney({ data, line = [] }) {
  const [chosenEnd, setChosenEnd] = useState('')
  const firstEnd = coachWeekAddDays(data.start, FLIGHT_TAPER_JOURNEY_DAYS - 1)
  const earliest = firstEnd <= data.asOf ? firstEnd : data.asOf
  const performances = data.taperPerformances ?? []
  const recentStart = coachWeekAddDays(data.asOf, -6)
  const pbLifts = new Map()
  for (const day of line) {
    if (!(day.timeLift > 0)) continue
    const event = day.events.find(item => item.date === day.date && item.pbKind)
    if (event) pbLifts.set(`${event.seriesKey}:${event.date}`, { kind: event.pbKind, steps: day.timeLift })
  }
  const isPbSignal = item => item.kind === 'race-pb' || item.kind === 'under-pb' || pbLifts.has(item.key)
  const latest = performances.find(item => item.date >= recentStart
    && (isPbSignal(item) || item.kind === 'race-result' || item.kind === 'test' || item.kind === 'competition' || item.testComparison))
  const requestedEnd = chosenEnd || latest?.date || data.asOf
  const end = requestedEnd >= earliest && requestedEnd <= data.asOf ? requestedEnd : data.asOf
  const { dates, metrics } = flightTaperJourney(data.days, end)
  const comparison = flightTaperComparison(data.days, end)
  const inPeriod = performances.filter(item => item.date >= dates[0] && item.date <= end)
  const resultDates = new Map()
  for (const item of inPeriod) {
    resultDates.set(item.date, Boolean(resultDates.get(item.date) || isPbSignal(item)))
  }
  return <section className="taper-journey" aria-label="Toppningsresa">
    <header>
      <div><h3>Toppningsresa</h3><p>{shortDate(dates[0])}–{shortDate(end)} · Två veckor</p></div>
      <label className="flight-field">Visa fram till
        <input type="date" min={earliest} max={data.asOf} value={end} onChange={event => {
          if (event.target.validity.valid && event.target.value) setChosenEnd(event.target.value)
        }} />
      </label>
    </header>
    {metrics.map((metric, index) => <Trend key={metric.key} metric={metric} dates={dates} comparison={comparison[index]} />)}
    {resultDates.size > 0 && <div className="taper-journey-events">
      <strong>Tider att följa upp</strong>
      <div className="taper-journey-track" aria-hidden="true">
        {[...resultDates].map(([date, pb]) => <i key={date} className={pb ? 'taper-journey-pb' : undefined}
          style={{ left: `${position(dates.indexOf(date), dates.length)}%` }} />)}
      </div>
    </div>}
    <div className="taper-journey-axis" aria-hidden="true">
      <span>{shortDate(dates[0])}</span><span>{shortDate(dates[7])}</span><span>{shortDate(end)}</span>
    </div>
    <p className="taper-journey-key">Punkterna visar dagsvärden. Linjen visar snittet för upp till tre dagar när minst två värden finns.</p>
    {inPeriod.length > 0 && <ul className="taper-journey-results">
      {inPeriod.map(item => {
        const lift = pbLifts.get(item.key)
        const missingPb = item.pbReference || item.pbComparable == null ? null
          : data.tempusHistoryAvailable === false ? 'Tempus-historiken kunde inte hämtas.'
          : item.pbComparable ? 'Ingen tidigare tid i samma gren och bassäng.' : 'Tiden har andra simförutsättningar.'
        return <li key={item.key} className={isPbSignal(item) ? 'taper-journey-result-pb' : undefined}>
          <time dateTime={item.date}>{shortDate(item.date)}</time>
          <div><strong>{labels[item.kind]}</strong>
            <span>{item.label}{item.competition && ` · ${item.competition}`}</span>
          </div>
          <div className="taper-journey-time">
            <strong>{formatTrainingTime(item.centis)}</strong>
            {lift && <span className="taper-journey-lift">{lift.kind === 'near' ? 'Nära Tempus-PB · ' : ''}+{number.format(lift.steps)} steg</span>}
            {item.reference && !item.testComparison && !item.pbReference && <span>{comparisonDifference(item.centis, item.reference.centis)} än {formatTrainingTime(item.reference.centis)} ({comparisonDate(item.reference.date, item.date)})</span>}
          </div>
          <FlightTimeReferences date={item.date} centis={item.centis} pb={item.pbReference} tests={item.testComparison} missingPb={missingPb} />
        </li>
      })}
    </ul>}
  </section>
}
