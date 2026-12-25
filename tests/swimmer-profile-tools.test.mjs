import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { programKind } from '../shared/program-kind.js'

test('swimmer details keep compact strength assignment while full management has its own page', async () => {
  const source = await readFile(new URL('../src/coach-swimmers.jsx', import.meta.url), 'utf8')
  const swimmerSection = source.slice(source.indexOf('function Swimmers('))

  assert.match(source, /Profil skapad <strong>\{profile\.createdAt/)
  assert.match(source, /function SwimmerStrengthProgramCard/)
  assert.match(source, /className=\{`swimmer-strength-program-card/)
  assert.match(source, /Byt eller ta bort program/)
  assert.match(swimmerSection, /<SwimmerStrengthProgramCard profile=\{profile\}/)
  const programs = await readFile(new URL('../src/coach-programs.jsx', import.meta.url), 'utf8')
  assert.match(programs, /function CoachStrengthPrograms/)
  assert.match(programs, /<CoachTitle moduleKey=\{programType === 'dryland' \? 'dryland-programs' : 'strength-programs'\} as="h2">\{kind\.title\}<\/CoachTitle>/)
  assert.match(programs, /Tilldela \{kind\.name\}/)
  assert.equal(programKind('strength').title, 'Styrkeprogram')
  assert.equal(programKind('strength').name, 'styrkeprogram')
  assert.match(swimmerSection, /<SwimmerStrengthProgramCard programType="dryland"/)
  assert.doesNotMatch(source, /<details className="profile-tools strength-program-picker">/)
})

test('swimmer cards include a compact development-goal overview with direct navigation', async () => {
  const source = await readFile(new URL('../src/coach-swimmers.jsx', import.meta.url), 'utf8')

  assert.match(source, /function SwimmerDevelopmentGoalsCard/)
  assert.match(source, /className="swimmer-development-goals-card"/)
  assert.match(source, /Öppna och redigera →/)
  assert.match(source, /Tidigare mål \(\{previousGoals\.length\}\)/)
  const coach = await readFile(new URL('../src/coach-view.jsx', import.meta.url), 'utf8')
  assert.match(coach, /onCreateGoal=\{\(profileId\) => openGoalsForProfile\(profileId, '', true\)\}/)
  const coachGoals = await readFile(new URL('../src/coach-goals.jsx', import.meta.url), 'utf8')
  assert.match(coachGoals, /reveal=\{goal\.id === goalToReveal \? goalFocus : null\}/)
  assert.match(coachGoals, /if \(group\) group\.open = true/)
})

test('expanded swimmer cards show a compact planned and completed week', async () => {
  const [source, styles] = await Promise.all([
    readFile(new URL('../src/coach-swimmers.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/styles.css', import.meta.url), 'utf8'),
  ])

  assert.match(source, /function SwimmerCompactWeek/)
  assert.match(source, /<SwimmerCompactWeek training=\{training\} profileId=\{profile\.id\} \/>/)
  assert.match(source, /◆ Planerat/)
  assert.match(source, /✓ Genomfört/)
  assert.match(styles, /\.compact-week-grid/)
})
