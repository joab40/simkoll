import { moduleAllowsGroup } from '../shared/club-modules.js'
import { qualificationClasses } from '../shared/qualifications.js'

function divisionOf(name) {
  const label = String(name || '').trim().toLowerCase()
  if (['kvinna','dam','damer','flickor','female','woman','women'].includes(label)) return 'F'
  if (['man','herr','herrar','pojkar','male','men'].includes(label)) return 'M'
  return null
}

export function tempusClassData(profile, swimmer) {
  const id = String(profile.tempus_id || '')
  if (!/^\d{1,12}$/.test(id) || String(swimmer?.swimmer_id ?? swimmer?.id)!==id) return null
  const year = Number(swimmer.birth_year)
  const division = divisionOf(swimmer.class_name)
  if (!division || !/^\d{4}$/.test(String(swimmer.birth_year)) || year<1900 || year>new Date().getFullYear()) return null
  return {profile_id:profile.id,tempus_id:id,birth_year:year,division}
}

// Only use individual classes. A name, licence number or relay must never
// determine a swimmer's competition category.
export function matchQualificationClass(meet, data) {
  if (!data || !['F','M'].includes(data.division) || !Number.isInteger(data.birth_year)) return null
  const age = meet.season - data.birth_year
  const matches = qualificationClasses(meet.standards).filter(label=>{
    const parts = label.trim().match(/^(Flickor|Pojkar|Damer|Herrar|Dam|Herr)\s+(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*år$/i)
    return parts && divisionOf(parts[1])===data.division && age>=Number(parts[2]) && age<=Number(parts[3])
  })
  return matches.length===1 ? matches[0] : null
}

// Batch once per existing Tempus sync. Do not fetch any additional swimmer pages.
export function qualificationSync(setting) {
  const records = [], missing = []
  return {
    add(profile,swimmer) {
      if (!moduleAllowsGroup(setting,profile.training_group) || profile.is_test_profile) return
      const record = tempusClassData(profile,swimmer)
      if (record) records.push(record)
      else missing.push(profile.id)
    },
    async save(request,failures) {
      try {
        for (let i=0;i<missing.length;i+=50) {
          const result = await request('qualification_tempus?profile_id=in.('+missing.slice(i,i+50).join(',')+')',{method:'DELETE'})
          if (!result.ok) throw new Error()
        }
        if (!records.length) return
        const result = await request('qualification_tempus?on_conflict=profile_id',{method:'POST',
          headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(records)})
        if (!result.ok) throw new Error()
      } catch {
        failures.push('Kvalklasser kunde inte uppdateras. Kontrollera SQL 181.')
      }
    },
  }
}
