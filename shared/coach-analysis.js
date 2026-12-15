// The model receives only these fixed topic names and coarse group-level signals.
export const analysisTopics = {
  evening: 'planerar simpass i eftermiddag eller kväll',
  sick: 'rapporterat sjukdom idag',
  mild: 'rapporterat känningar idag',
  pain: 'rapporterat smärta idag',
  absence: 'registrerad frånvaro idag',
  missing: 'saknar incheckning idag',
  done: 'rapporterat träning idag',
  fatigue: 'sjunkande fart- och kroppskänsla, två sjudagarsperioder',
  form: 'stigande fart- och kroppskänsla, två sjudagarsperioder',
  plan: 'planerade simpass utan kopplat pass idag eller imorgon',
  test: 'testlopp senaste veckan',
  races: 'tävlingsresultat senaste veckan',
  goals: 'klara mål senaste veckan',
  training: 'registrerade träningstider senaste veckan',
}
export const analysisTasks = {
  review: 'Vad är viktigast att följa upp i gruppen?',
  prepare: 'Vad behöver tränaren stämma av inför kvällspasset?',
  explain: 'Hur kan tränaren följa upp de valda signalerna i ett samtal?',
  progress: 'Vilka framsteg eller resultat kan vara värda att uppmärksamma?',
}
export function analysisInput(snapshot, task, focus = []) {
  if (!(snapshot.size >= 5)) return null
  const signals = {}
  for (const key of Object.keys(analysisTopics)) {
    const n = snapshot.sections[key]?.lines.length
    if (n) signals[key] = n >= 4 ? 'flera' : 'enstaka'
  }
  if (!Object.keys(signals).length) return null
  return { task, signals, focus: focus.filter(key => Object.hasOwn(signals, key)) }
}
