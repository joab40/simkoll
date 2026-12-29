import { analyticsRows } from './analytics-rows.js'
import { trainingGroupId } from '../shared/club-modules.js'

// Same opt-in roster as the club room. Fetch only weekly counters. Neither
// the list nor any identities leave the server, even for an incomplete goal.
export async function huntTeam(profileId,group,invited,read=analyticsRows,social){
  if(!group)return null
  const fields='&select=profile_id,'+(social?.team?'club_key,club_group,':'')+'stars:training_state->huntTeam,profiles!inner(training_group)'+
    '&profiles.active=eq.true&profiles.approval_status=eq.approved&profiles.is_test_profile=eq.false&profiles.terms_accepted_at=not.is.null&order=club_key.asc'
  const response=await read('swim_legends_players?club_group=eq.'+group+fields)
  if(!response.ok||response.truncated)return false
  const members=(await response.json()).filter(row=>trainingGroupId(row.profiles?.training_group)===group&&
    (!invited||invited.includes(row.profile_id)))
  const me=members.find(row=>row.profile_id===profileId)
  if(!me)return null
  const others=members.filter(row=>row.profile_id!==profileId&&Array.isArray(row.stars)).map(row=>row.stars)
  const team=await social?.team?.(me.club_key)
  const away=team&&[...team.keys()].filter(id=>team.get(id).club_group!==group)
  if(away?.length){
    const extra=await read('swim_legends_players?club_key=in.('+away.join(',')+')'+fields)
    if(!extra.ok||extra.truncated)return false
    for(const row of await extra.json()){
      if(!away.includes(row.club_key)||team.get(row.club_key).profile_id!==row.profile_id||
        team.get(row.club_key).club_group!==row.club_group||trainingGroupId(row.profiles?.training_group)!==row.club_group||!Array.isArray(row.stars))continue
      others.push(row.stars.filter(r=>r.group===row.club_group).map(({week,stars})=>({week,stars,group})))
    }
  }
  return {group,others}
}
