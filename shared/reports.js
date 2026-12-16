import { coachWeekMonday, coachWeekAddDays as shift } from './coach-week.js'
import { validActivityDay } from './activity-streak.js'
import { trainingGroupId } from './club-modules.js'

export const reportTypes = {
  overview: ['Verksamhetsrapport', 'Träning, närvaro och utveckling', 'swims', 'active', 'attendance', 'offered', 'meters', 'checkins', 'goals', 'talks', 'starts', 'bests'],
  training: ['Träning', 'Pass, träningsdagar och ansträngning', 'swims', 'strength', 'dryland', 'days', 'perSwimmer', 'effort', 'ratings'],
  attendance: ['Närvaro', 'Närvaro mot simmål och markerad frånvaro', 'attendance', 'withTarget', 'expected', 'completed', 'absent', 'swims'],
  health: ['Hälsa & återhämtning', 'Sjukdom, smärta och sömn', 'sick', 'pain', 'sleep', 'nights', 'illnessDays', 'painDays'],
  results: ['Tävling', 'Starter och personbästa i Tempus', 'starts', 'bests', 'competitors', 'firstTimes'],
  progress: ['Utveckling', 'Genomförda samtal och uppnådda mål', 'goals', 'achievers', 'talks', 'participants'],
  groups: ['Gruppjämförelse', 'Träningsmängd och deltagande per grupp', 'perSwimmer', 'attendance', 'active', 'swims', 'offered', 'meters'],
  engagement: ['Engagemang', 'Användning av Simkoll och incheckningar', 'active', 'checkins', 'respondents', 'activityDays'],
  planning: ['Planering', 'Planerade och genomförda simpass', 'planned', 'matched', 'adherence', 'extra', 'offered', 'meters'],
}

export const metrics = {
  swims: ['Genomförda simpass', '', 'Ett pass per simmare och passläge, enligt samma beräkning som i Veckan.'],
  active: ['Aktiva i Simkoll', '', 'Unika simmare med registrerad aktivitet i appen.'],
  attendance: ['Närvaro mot mål', '%', 'Genomförda simpass under måldagar delat med simmålet. Delveckor räknas per dag. Kan överstiga 100 %.'],
  offered: ['Erbjudna simpass', '', 'Gemensamma pass för flera grupper räknas en gång i totalen.'],
  meters: ['Erbjudna simmeter', 'm', 'Summan av kända distanser i erbjudna pass. Faktisk simsträcka kan variera.'],
  checkins: ['Incheckningar', '', 'Alla profilkopplade svar. Före och efter räknas var för sig.'],
  goals: ['Uppnådda mål', '', 'Unika utvecklingsmål som tränaren markerat som klara under perioden.'],
  talks: ['Genomförda samtal', '', 'Slutförda utvecklingssamtal med mötesdatum under perioden.'],
  starts: ['Tävlingsstarter', '', 'Tempusresultat med registrerad tid.'],
  bests: ['Personbästa', '', 'Förbättringar av tidigare bästa tid per gren och bassäng. Första tiden räknas separat.'],
  firstTimes: ['Första tider', '', 'Första registrerade tid per simmare, gren och bassäng.'],
  competitors: ['Tävlande', '', 'Unika simmare med resultat under perioden.'],
  strength: ['Styrkepass', '', 'Genomförda styrkepass enligt Veckan.'],
  dryland: ['Landpass', '', 'Genomförda landpass enligt Veckan.'],
  days: ['Träningsdagar', '', 'Dagar med minst ett genomfört pass, summerat per simmare.'],
  perSwimmer: ['Simpass per simmare', '', 'Genomförda simpass delat med alla simmare i urvalet.'],
  effort: ['Ansträngning', '/10', 'Genomsnittlig RPE från efterrapporter för simträning.'],
  ratings: ['RPE-svar', '', 'Antal simrapporter med angiven ansträngning.'],
  withTarget: ['Simmare med mål', '', 'Minst en dag med ett överenskommet simmål.'],
  expected: ['Mål i simpass', '', 'Veckomål fördelade på dagar som omfattas av målet. Senast startade målet gäller vid överlapp.'],
  completed: ['Simpass under måldagar', '', 'Genomförda pass de dagar simmaren haft ett simmål.'],
  absent: ['Markerad frånvaro', '', 'Simpass där tränarens frånvaromarkering gäller. Uteblivet svar räknas inte som frånvaro.'],
  sick: ['Sjukdagar', '', 'Dagar markerade som sjuk i sjukdomskollen, summerat per simmare.'],
  illnessDays: ['Besvarade sjukdomskollar', '', 'Enbart dagar med ett svar. Överhoppade frågor räknas bort.'],
  pain: ['Dagar med smärta', '', 'Högst en dag per simmare oavsett antal rapporter eller kroppsdelar.'],
  painDays: ['Dagar med smärtsvar', '', 'Dagar med besvarad smärtfråga, inklusive nej, summerat per simmare.'],
  sleep: ['Sömn i snitt', 'h', 'Genomsnitt för rapporterade nätter.'],
  nights: ['Rapporterade nätter', '', 'Antal besvarade sömnkollar.'],
  achievers: ['Simmare som nått mål', '', 'Unika simmare med minst ett uppnått utvecklingsmål.'],
  participants: ['Simmare med samtal', '', 'Unika simmare som genomfört utvecklingssamtal.'],
  respondents: ['Simmare som svarat', '', 'Unika simmare som checkat in.'],
  activityDays: ['Aktiva dagar', '', 'Antal dagar i appen summerat per simmare.'],
  planned: ['Planerade simpass', '', 'Summan av simmarnas egna planerade simpass.'],
  matched: ['Genomförda enligt plan', '', 'Genomförda simpass med samma dag och passläge som i simmarens plan.'],
  adherence: ['Genomförandegrad', '%', 'Andelen planerade simpass som genomfördes enligt plan.'],
  extra: ['Utanför egen plan', '', 'Genomförda simpass utan motsvarande pass i simmarens plan.'],
}

export const reportGrants = value => ({
  groups: [...new Set((Array.isArray(value?.groups) ? value.groups : []).filter(id => id && trainingGroupId(id) === id))],
  types: Object.keys(reportTypes).filter(key => Array.isArray(value?.types) && value.types.includes(key)),
  individual: value?.individual === true,
})

export const periods = { week:'Vecka', month:'Månad', quarter:'Kvartal', term:'Termin', year:'År', custom:'Egen period' }
export function reportDates(preset, date) {
  if (preset === 'week') {
    const start = coachWeekMonday(date)
    return { start, end:shift(start,6) }
  }
  const span = { month:1, quarter:3, term:6, year:12 }[preset]
  const year = Number(date.slice(0,4))
  const month = Math.floor((Number(date.slice(5,7)) - 1) / span) * span
  const day = offset => new Date(Date.UTC(year,month + offset,1)).toISOString().slice(0,10)
  return { start:day(0), end:shift(day(span),-1) }
}
export const lengthDays = ({start,end}) => (Date.parse(end)-Date.parse(start))/86400000 + 1
export function reportPeriods({ start, end, compare = 'none' }) {
  if (![start,end].every(d => validActivityDay(d) && d >= '2000-01-01' && d < '2100-01-01') ||
      end < start || lengthDays({start,end}) > 366 || !['none','previous','year'].includes(compare)) return null
  const ranges = [{start,end}]
  if (compare === 'previous') ranges.push({start:shift(start,-lengthDays({start,end})),end:shift(start,-1)})
  if (compare === 'year') {
    const prior = d => {
      const day = (Number(d.slice(0,4))-1) + d.slice(4)
      return validActivityDay(day) ? day : day.slice(0,8)+'28'
    }
    ranges.push({start:prior(start),end:prior(end)})
  }
  return ranges
}
