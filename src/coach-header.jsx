import { UNASSIGNED } from '../shared/coach-group-filter.js'
import React, { useEffect, useRef, useState } from 'react'
import { coachMessageBadge } from './coach-message-badge.js'
import { groupMenuOffset } from './coach-group-menu-position.js'
import './coach-header.css'

function CoachMessageMenu({ count, groups, active, onPrepare, onOpen }) {
  const menu = useRef(null)
  const trigger = useRef(null)
  const groupUnread = groups.reduce((sum, group) => sum + group.unread, 0)
  const badge = coachMessageBadge(count)
  const shortcuts = [...groups].sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0)).slice(0, 4)
  const close = () => {
    menu.current.open = false
    trigger.current.focus()
  }
  const open = (channel, id) => {
    close()
    onOpen(channel, id)
  }
  const unreadBadge = value => value > 0 && <b aria-hidden="true">{coachMessageBadge(value).text}</b>

  const prepareInfo = () => onPrepare?.('info')
  return <div className="coach-message-access">
    <button type="button" onPointerEnter={prepareInfo} onFocus={prepareInfo} onPointerDown={prepareInfo}
      onClick={() => onOpen('info')} className={`coach-message-button${active ? ' active' : ''}`} aria-label={badge.label} title={badge.label} aria-current={active ? 'page' : undefined}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-3 3v-11a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" /><path d="M7 10h8M7 14h5" /></svg>
      <span className="coach-message-button-label">Meddelanden</span>
      {badge.count > 0 && <b className="coach-message-badge" aria-hidden="true">{badge.text}</b>}
    </button>
    {groups.length > 0 && <details className="coach-message-menu" ref={menu} onToggle={event => { if (event.currentTarget.open) onPrepare?.() }} onKeyDown={event => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.stopPropagation()
      close()
    }
  }}>
    <summary ref={trigger} className="coach-message-button" aria-label={`Gruppchattar, ${groupUnread} olästa meddelanden`} title="Gruppchattar">
      <span aria-hidden="true">⌄</span>
      {groupUnread > 0 && <b className="coach-message-badge" aria-hidden="true">{coachMessageBadge(groupUnread).text}</b>}
    </summary>
    <div className="coach-message-menu-panel">
      <button type="button" className="coach-message-menu-link" onClick={() => open('groups')}
        aria-label={groupUnread ? `Gruppchattar, ${groupUnread} olästa meddelanden` : undefined}>
        <strong>Gruppchattar</strong>{unreadBadge(groupUnread)}<span aria-hidden="true">›</span>
      </button>
      <button type="button" className="coach-message-menu-link" onClick={() => open('groups', 'new')}>
        <strong>Ny grupp</strong><span aria-hidden="true">+</span>
      </button>
      {shortcuts.length > 0 && <ul aria-label="Genvägar till grupper">
        {shortcuts.map(({ id, name, unread }) => <li key={id}>
          <button type="button" className="coach-message-menu-room" onClick={() => open('groups', id)}
            aria-label={unread ? `${name}, ${unread} olästa meddelanden` : undefined}>
            <span>{name}</span>{unreadBadge(unread)}<span aria-hidden="true">›</span>
          </button>
        </li>)}
      </ul>}
    </div>
    </details>}
  </div>
}

export default function CoachHeader({ brand, groups, selectedGroups, allGroupsSelected, unassigned, unassignedCount, onGroupsChange, onSaveGroups, messagesVisible = true, messageCount = 0, messageGroups = [], messagesActive = false, onMessages, onPrepareMessages, children }) {
  const groupMenu = useRef(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const change = selection => {
    setNotice('')
    onGroupsChange(selection)
  }
  const save = async () => {
    setSaving(true)
    try { await onSaveGroups(); setNotice('Förvalet är sparat.') }
    catch (error) { setNotice(error.message) }
    finally { setSaving(false) }
  }
  const positionGroupMenu = () => {
    const menu = groupMenu.current, panel = menu?.querySelector(':scope > div')
    if (!menu?.open || !panel) return
    panel.style.left = `${groupMenuOffset(menu.getBoundingClientRect().left, panel.getBoundingClientRect().width, window.innerWidth)}px`
  }
  useEffect(() => {
    positionGroupMenu()
    window.addEventListener('resize', positionGroupMenu)
    return () => window.removeEventListener('resize', positionGroupMenu)
  }, [selectedGroups, messagesVisible])
  return <header className="coach-top-header">
    {brand}
    <div className="coach-header-actions">
      <details ref={groupMenu} onToggle={positionGroupMenu} className="coach-group-filter coach-group-filter-header"><summary>
        {unassigned ? 'Utan grupp' : allGroupsSelected ? 'Alla simmare' : selectedGroups.length === 1
          ? <span>{groups.find(([id]) => id === selectedGroups[0])?.[1]}</span>
          : selectedGroups.length ? 'Grupper · ' + selectedGroups.length : 'Välj grupp'}
      </summary>
        <div><strong>Visa simmare</strong>
          <button type="button" aria-pressed={allGroupsSelected} disabled={saving} onClick={() => change(null)}>Alla simmare</button>
          {groups.map(([value, label]) => {
            const checked = !allGroupsSelected && selectedGroups.includes(value)
            return <label key={value}><input type="checkbox" checked={checked}
              disabled={saving || (checked && selectedGroups.length === 1)}
              onChange={() => change(checked ? selectedGroups.filter(id => id !== value)
                : allGroupsSelected ? [value] : [...selectedGroups, value])} />{label}</label>
          })}
          {(unassignedCount > 0 || unassigned) && <button type="button" aria-pressed={unassigned} disabled={saving} onClick={() => change(UNASSIGNED)}>
            Visa {unassignedCount} simmare utan grupp
          </button>}
          {onSaveGroups && (unassigned || allGroupsSelected || selectedGroups.length > 0) &&
            <button aria-busy={saving} type="button" disabled={saving} onClick={save}>{saving ? 'Sparar…' : 'Spara som förval'}</button>}
          {notice && <small role="status">{notice}</small>}
        </div></details>
      {messagesVisible && <CoachMessageMenu count={messageCount} groups={messageGroups} active={messagesActive} onPrepare={onPrepareMessages} onOpen={onMessages} />}
      {children}
    </div>
  </header>
}
