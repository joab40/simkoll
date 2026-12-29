import { analyticsRows } from './analytics-rows.js'
import { trainingGroupId } from '../shared/club-modules.js'

// Same opt-in roster as the club room. Fetch only weekly counters. Neither
// the list nor any identities leave the server, even for an incomplete goal.
export async function huntTeam(profileId,group,invited,read=analyticsRows){
  if(!group)return null
  const query='swim_legends_players?club_group=eq.'+group+
    '&select=profile_id,stars:training_state->huntTeam,profiles!inner(training_group)'+
    '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null&order=club_key.asc'
  const response=await read(query)
  if(!response.ok||response.truncated)return false
  const members=(await response.json()).filter(row=>trainingGroupId(row.profiles?.training_group)===group&&
    (!invited||invited.includes(row.profile_id)))
  if(!members.some(row=>row.profile_id===profileId))return null
  return {group,others:members.filter(row=>row.profile_id!==profileId&&Array.isArray(row.stars)).map(row=>row.stars)}
}
