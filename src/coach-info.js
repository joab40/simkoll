export function latestCoachMessageId(messages = []) {
  return messages.filter((item) => item.senderRole === 'coach')
    .slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.id || ''
}

export const coachInfoReadKey = (profileId) => `simkoll-coach-info-read-${profileId}`

export function markCoachMessageRead(storage, profileId, messageId, createdAt) {
  if (!storage || !profileId || !messageId) return false
  try {
    storage.setItem(coachInfoReadKey(profileId), messageId)
    if (createdAt) storage.setItem(coachInfoReadKey(profileId) + '-at', createdAt)
    return true
  } catch {
    return false
  }
}

export function swimmerInboxSummary({ preview, lastRead, notices, groupCount, confirmed = [] }) {
  const latest = preview?.latest
  const fresh = latest && latest.id !== lastRead
  const pending = (preview?.pending || []).filter(key => !confirmed.includes(key))
  const count = groupCount + notices.length + (fresh ? preview.unread || 1 : 0)
  const privateAlert = notices.find(item => item.important && !confirmed.includes('private:' + item.id.slice('message-'.length)))
  const important = pending.length ? 'Viktigt · ' + pending.length + ' att bekräfta'
    : privateAlert ? 'Viktigt privat meddelande' : fresh && latest.important ? 'Viktigt från tränarna' : ''
  const hint = notices.length ? 'Nytt privat meddelande från tränarna'
    : fresh ? (latest.imageCount ? '📷 ' : '') + latest.content
    : groupCount ? (groupCount === 1 ? 'Nytt i gruppchatten' : 'Nytt i grupper') : ''
  return { count, badge: count > 99 ? '99+' : count, hint, important,
    thread: pending.length ? null : privateAlert?.thread }
}
