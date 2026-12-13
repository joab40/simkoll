import { validPain } from '../shared/checkin-pain.js'
import { checkinDay, compareCheckinsNewest } from './checkin-status.js'

// Keep an explicit later "no" alongside earlier reports. Skipped answers
// carry no information about whether the pain has changed.
export function dayPainReports(responses, profileById, date) {
  const reports = new Map()
  for (const item of responses) {
    const profile = profileById.get(item.profileId)
    if (!profile || item.competition || !['before', 'after'].includes(item.type) ||
        !validPain(item.pain) || checkinDay(item) !== date) continue
    const entry = reports.get(profile.id) ?? { profile, answers: [], peak: 0 }
    entry.answers.push(item)
    entry.peak = Math.max(entry.peak, ...Object.values(item.pain))
    reports.set(profile.id, entry)
  }
  const swimmers = [...reports.values()].filter(entry => entry.peak > 0)
  for (const entry of swimmers) entry.answers.sort(compareCheckinsNewest)
  return swimmers.sort((a, b) => b.peak - a.peak)
}
