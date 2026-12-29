import AttendancePanel from './coach-attendance.jsx'
import { COACH_HELP } from '../shared/module-help.js'
import ModuleHelp, { CoachTitle } from './module-help.jsx'
import { UNASSIGNED, coachGroupFilter } from '../shared/coach-group-filter.js'
import Assistant from './assistant.jsx'
import { dayPainReports } from './day-pain.js'
import { painSummary } from '../shared/checkin-pain.js'
import React, { useRef, useState, useLayoutEffect, useEffect, useMemo } from 'react'
import { FeedbackBadge, useFeedbackCount } from './app-feedback-dialog.jsx'
import EvaluationInvite from './evaluation-invite.jsx'
import { apiRequest } from './api-request.js'
import { createCoachInfoPreload } from './coach-info-preload.js'
import { DayRow, DayIcon } from './coach-day.jsx'
import { CoachCategoryProvider, CoachCategorizedCard, CoachCategoryLoadError, CoachCategoryToggle, useCoachCardCategories, cardVisible } from './coach-card-categories.jsx'
import { deferredPanel, deferredExport } from './deferred-panel.jsx'
import { startVisiblePolling } from './visible-refresh.js'
import { compareCheckinsNewest } from './checkin-status.js'
import LaneUsagePanel from './lane-usage.jsx'
import { activityLabel } from '../shared/checkin-activity.js'
import { accountNavigation, COACH_NAV_ITEMS, coachShortcutOrder, COACH_MENU_SECTIONS, hasAttendanceReport, requiresCoachAccount } from '../shared/coach-navigation.js'
import { moduleAllowsGroup, CLUB_MODULES, moduleActive } from '../shared/club-modules.js'
import { WorkoutMeta, WorkoutContent } from './workout-card.jsx'
import { WORKOUT_FOCUSES } from '../shared/workout-focuses.js'
import CoachHeader from './coach-header.jsx'
import { TodayIllnessCards } from './coach-mild-illness.jsx'
import { PushNotificationControl } from './push-notifications.jsx'
import { todayKey, dateKey, responseDate } from './local-dates.js'
import { ClubBrand, APP_VERSION, BUILD_TIME, COMMIT_SHA } from './app-brand.jsx'
import { coachRoleLabel, confirmDestructive } from './coach-actions.js'
import { Faq, LegalPurpose, LegalPage, CoachTermsSection, SwimmerTermsSection } from './app-help.jsx'
import { PeriodOverview, WeeklyMeeting, History, CoachActivitySummary } from './coach-overview.jsx'
import { WorkoutEditor, WorkoutPresentation } from './workout-panels.jsx'

const CoachProfileSettings = deferredExport(() => import('./coach-accounts.jsx'), 'CoachProfileSettings')
const CoachAccountManagement = deferredExport(() => import('./coach-accounts.jsx'), 'CoachAccountManagement')
const PermissionOverview = deferredExport(() => import('./coach-accounts.jsx'), 'PermissionOverview')
const AuditLogs = deferredExport(() => import('./coach-admin.jsx'), 'AuditLogs')
const CoachActivityFeed = deferredExport(() => import('./coach-admin.jsx'), 'CoachActivityFeed')
const AnalysisDashboard = deferredExport(() => import('./analysis-dashboard.jsx'), 'AnalysisDashboard')
const CoachRewards = deferredPanel(() => import('./coach-rewards.jsx'), 'Öppnar belöningar…')
const CoachPrograms = deferredExport(() => import('./coach-programs.jsx'), 'CoachPrograms')
const CoachStrengthPrograms = deferredExport(() => import('./coach-programs.jsx'), 'CoachStrengthPrograms')
const CoachGameLibrary = deferredPanel(() => import('./coach-game-library.jsx'), 'Öppnar spelbiblioteket…')
const CoachGoals = deferredPanel(() => import('./coach-goals.jsx'), 'Öppnar mål…')
const DevelopmentTalkCoach = deferredPanel(() => import('./coach-development-talks.jsx'), 'Öppnar utvecklingssamtal…')
const CoachPlanning = deferredPanel(() => import('./coach-planning.jsx'), 'Öppnar veckoplaneringen…')
const CompetitionCalendar = deferredExport(() => import('./coach-competitions.jsx'), 'CompetitionCalendar')
const CompetitionSubmissionManager = deferredExport(() => import('./coach-competitions.jsx'), 'CompetitionSubmissionManager')
const CoachSettings = deferredExport(() => import('./coach-admin.jsx'), 'CoachSettings')
const CoachGroups = deferredExport(() => import('./coach-admin.jsx'), 'CoachGroups')
const CoachAppFeedback = deferredExport(() => import('./coach-admin.jsx'), 'CoachAppFeedback')
const EvaluationAdmin = deferredPanel(() => import('./evaluation-admin.jsx'), 'Öppnar utvärderingen…')
const WorkoutLibrary = deferredPanel(() => import('./workout-library.jsx'), 'Öppnar passbiblioteket…')
const Swimmers = deferredPanel(() => import('./coach-swimmers.jsx'), 'Öppnar simmarna…')
const CompetitionResults = deferredExport(() => import('./coach-competitions.jsx'), 'CompetitionResults')

const CoachControlPanel = deferredPanel(() => import('./coach-control-panel.jsx'))
const loadCoachMessages = () => import('./coach-messages.jsx')
const CoachMessages = deferredPanel(loadCoachMessages, 'Öppnar meddelanden…')
const SwimLegendsCoach = deferredPanel(() => import('./swim-legends-coach.jsx'), 'Öppnar Swim Legends…')
const Qualifications = deferredPanel(() => import('./qualifications.jsx'), 'Hämtar kvaltider…')
const SwimMeets = deferredPanel(() => import('./swim-meets.jsx'), 'Hämtar tävlingar…')
const SimkollJump = deferredPanel(() => import('./simkoll-jump.jsx'), 'Öppnar Simkoll Jump…')
const CoachFollowup = deferredPanel(() => import('./coach-followup.jsx'), 'Öppnar uppföljning…')
const ClubReports = deferredPanel(() => import('./club-reports.jsx'), 'Öppnar rapporter…')
const CoachQuizzes = deferredPanel(() => import('./coach-quizzes.jsx'), 'Öppnar Quiz…')
const CoachFlightRecord = deferredPanel(() => import('./coach-flight-record.jsx'), 'Öppnar Flight Record…')
const CoachFlightOverview = deferredPanel(() => import('./coach-flight-overview.jsx'), 'Öppnar Flight Record…')
const StorageAdmin = deferredPanel(() => import('./storage-admin.jsx'), 'Hämtar lagringsöversikten…')
const canSwitchToOwnSwimmerView = (role) => role === 'head_coach' || role === 'superadmin'

function CoachShortcuts({ items, view, onSelect, pendingCount, goalReplyCount, feedbackCount }) {
  const nav = useRef(null)
  const more = useRef(null)
  const panelId = React.useId()
  const [expanded, setExpanded] = useState(false)
  const [limit, setLimit] = useState(2)
  useLayoutEffect(() => {
    const measure = () => {
      const width = nav.current.clientWidth
      setLimit(width < 345 ? 2 : width < 580 ? 3 : width < 900 ? 5 : 8)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(nav.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => { setExpanded(false) }, [view])
  const primary = items.slice(0, limit)
  const current = items.find(item => item.key === view)
  if (current && !primary.includes(current)) primary[limit - 1] = current
  const rest = items.filter(item => !primary.includes(item))
  const link = item => {
    const count = item.key === 'swimmers' ? pendingCount : item.key === 'goals' ? goalReplyCount : 0
    return <button key={item.key} type="button" aria-current={item.key === view ? 'page' : undefined}
      onClick={() => { setExpanded(false); onSelect(item.key) }}>
      <span className="shortcut-full">{item.label}</span><span className="shortcut-short">{item.mobile || item.label}</span>
      {item.key === 'app-feedback' && feedbackCount != null && <FeedbackBadge state={feedbackCount} />}
      {count > 0 && <b className="tab-count">{count}</b>}
    </button>
  }
  return <nav ref={nav} className="coach-shortcuts" aria-label="Tränarens meny" onKeyDown={event => {
    if (expanded && event.key === 'Escape') { setExpanded(false); more.current?.focus() }
  }}>
    <div className="shortcut-row">
      {primary.map(link)}
      {rest.length > 0 && <button type="button" ref={more} aria-expanded={expanded} aria-controls={panelId}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Färre' : 'Fler'} <span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span></button>}
    </div>
    <div className="shortcut-rest" id={panelId} hidden={!expanded || !rest.length}>{rest.map(link)}</div>
  </nav>
}

export default function Coach(props) {
  return <CoachCategoryProvider key={props.code} code={props.code} accountRole={props.accountRole}>
    <CoachView {...props} />
  </CoachCategoryProvider>
}

function CoachView({ digestTarget, onDigestOpened, accountRole = 'coach', responses, profiles, pendingProfiles, onProfilesChange, coachActiveIds, code, loading, onLogout, onSwitchToSwimmer, onClear, messageTarget, onMessageTargetChange, onMessageTargetOpened, clubSettings }) {
  const feedbackCount = useFeedbackCount(code, accountRole === 'superadmin')
  const [editDayCategories, setEditDayCategories] = useState(false)
  const [view, setView] = useState('today')
  const [openFlightOverview, setOpenFlightOverview] = useState(false)
  const [focusedSwimmerId, setFocusedSwimmerId] = useState('')
  useEffect(() => { if (messageTarget) { setFocusedSwimmerId(''); setView('community') } }, [messageTarget])
  const [goalNavigation, setGoalNavigation] = useState(null)
  const [talkNavigation, setTalkNavigation] = useState(null)
  const [goalReplies, setGoalReplies] = useState([])
  useEffect(() => { const open = () => setView('community'); window.addEventListener('simkoll-coach-open-messages', open); return () => window.removeEventListener('simkoll-coach-open-messages', open) }, [])
  useEffect(() => { const open = () => setView('goals'); window.addEventListener('simkoll-coach-open-goals', open); return () => window.removeEventListener('simkoll-coach-open-goals', open) }, [])
  useEffect(() => {
    let active = true
    const refresh = () => apiRequest('/api/goals?coachAlerts=true', code, { retry: false }).then((data) => { if (active) setGoalReplies(data.profileIds || []) })
    const stop = startVisiblePolling(refresh, 60000, { events: ['focus', 'simkoll-home-open', 'simkoll-goal-replies-read'] })
    return () => { active = false; stop() }
  }, [code])
  const [coachMessageCount, setCoachMessageCount] = useState(0)
  const [coachMessageGroups, setCoachMessageGroups] = useState([])
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [attendanceRequest, setAttendanceRequest] = useState(null)
  const [digestGroups, setDigestGroups] = useState(null)
  useEffect(() => {
    if (!digestTarget) return
    setDigestGroups(digestTarget.groups?.length ? digestTarget.groups : null)
    setAssistantOpen(true)
    onDigestOpened(null)
  }, [digestTarget, onDigestOpened])
  useEffect(() => { const open = () => setAssistantOpen(true); window.addEventListener('simkoll-assistant-open', open); return () => window.removeEventListener('simkoll-assistant-open', open) }, [])
  const [summaryDate, setSummaryDate] = useState(todayKey())
  const [summaryWorkoutDay, setSummaryWorkoutDay] = useState(null)
  const [workoutRetry, setWorkoutRetry] = useState(0)
  const workoutDay = summaryWorkoutDay?.date === summaryDate && summaryWorkoutDay.code === code ? summaryWorkoutDay : null
  const [summaryPlanning, setSummaryPlanning] = useState({ plans: [], competitions: [] })
  const [groupChoice, setGroupChoice] = useState()
  const [availableGroups, setAvailableGroups] = useState([])
  const [groupsReady, setGroupsReady] = useState(false)
  const [profileError, setProfileError] = useState(false)
  const [groupsError, setGroupsError] = useState(false)
  const [groupRevision, setGroupRevision] = useState(0)
  const [submissionCompetitionId, setSubmissionCompetitionId] = useState('')
  const { settings: globalNavigationSettings, modules } = clubSettings
  const flightModule = modules?.['flight-record']
  const trendsModule = modules?.trends
  const competitionModule = modules?.competition
  const quizModule = modules?.quiz
  const [coachProfile, setCoachProfile] = useState(null)
  const [linkedProfile, setLinkedProfile] = useState(null)
  const navigationSettings = useMemo(() => accountNavigation(coachProfile, globalNavigationSettings), [coachProfile, globalNavigationSettings])
  const messagesEnabled = navigationSettings.coach?.community !== false
  const coachMessageSeenKey = coachProfile?.id ? `simkoll-coach-messages-seen-${coachProfile.id}` : null
  useEffect(() => {
    if (!messagesEnabled) return
    if (!coachMessageSeenKey || view !== 'community') return
    try { localStorage.setItem(coachMessageSeenKey, String(Date.now())) } catch {}
    setCoachMessageCount(0)
  }, [view, coachMessageSeenKey, messagesEnabled])
  useEffect(() => {
    if (!messagesEnabled) return
    if (!coachMessageSeenKey || view === 'community') return
    let active = true
    const stop = startVisiblePolling(() => {
      let seenAt = 0
      try { seenAt = Number(localStorage.getItem(coachMessageSeenKey) || 0) || 0 } catch {}
      return apiRequest(`/api/community?messageCount=true&since=${seenAt}`, code).then(data => {
        if (!active) return
        setCoachMessageCount(data.inboxCount ?? data.count ?? 0)
        setCoachMessageGroups(data.groups ?? [])
      })
    }, 15000)
    return () => { active = false; stop() }
  }, [code, coachMessageSeenKey, view === 'community', messagesEnabled])
  useEffect(() => {
    if (!code?.startsWith('coach.')) return
    let controller
    let loaded = false
    function loadProfile() {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      setProfileError(false)
      apiRequest('/api/auth', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'coach-profile' }), signal,
      }).then(({ account, linkedProfile }) => {
        if (signal.aborted) return
        if (!account?.id) return setProfileError(true)
        loaded = true
        setCoachProfile(account)
        setLinkedProfile(linkedProfile || null)
      }).catch(error => { if (!signal.aborted && (!loaded || error.status === 401)) setProfileError(true) })
    }
    loadProfile()
    if (accountRole === 'coach') window.addEventListener('focus', loadProfile)
    return () => { controller.abort(); window.removeEventListener('focus', loadProfile) }
  }, [code, groupRevision, accountRole])
  useEffect(() => {
    const closeMenus = (event) => {
      document.querySelectorAll('.coach-header-menu[open], .coach-group-filter[open], .coach-message-menu[open]').forEach(menu => {
        if (!menu.contains(event.target)) menu.open = false
      })
    }
    document.addEventListener('click', closeMenus)
    return () => document.removeEventListener('click', closeMenus)
  }, [])
  const aiEnabled = navigationSettings.aiEnabled !== false
  const groupOptions = availableGroups
  const defaults = coachProfile?.managed_groups
  const defaultSelection = defaults?.[0] === UNASSIGNED ? UNASSIGNED : defaults?.length ? defaults : null
  const selection = groupChoice === undefined ? defaultSelection : groupChoice
  const filter = useMemo(() => coachGroupFilter(groupOptions, selection, profiles), [groupOptions, selection, profiles])
  const { groups: selectedGroups, all: allGroupsSelected, unassigned, profiles: groupFilteredProfiles } = filter
  const filterKey = JSON.stringify(selection)
  const selectedOptions = useMemo(() => groupOptions.filter(([id]) => selectedGroups.includes(id)), [groupOptions, selectedGroups])
  const meetingGroups = selectedOptions.filter(([id]) => moduleAllowsGroup(modules?.meeting, id))
  const meetingProfiles = groupFilteredProfiles.filter(profile => !profile.isTestProfile && moduleAllowsGroup(modules?.meeting, profile.trainingGroup))
  const overviewVisible = (key) => key === 'today' || key === 'settings' || navigationSettings.overview?.[key] !== false
  const coachVisible = (key) => (key === 'today' || key === 'settings' || navigationSettings.coach?.[key] !== false)
    && (!Object.hasOwn(CLUB_MODULES, key) || moduleActive(modules?.[key]))
    && (key !== 'meeting' || modules?.meeting?.scope !== 'groups' || meetingGroups.length > 0)
    && (!requiresCoachAccount(key) || code?.startsWith('coach.'))
  const overviewItems = COACH_NAV_ITEMS
  const orderedOverviewKeys = coachShortcutOrder(navigationSettings.overviewOrder)
  const orderedOverviewItems = orderedOverviewKeys.map((key) => overviewItems.find((item) => item.key === key)).filter((item) => item && item.key !== 'community')
  const navItem = (key) => COACH_NAV_ITEMS.find((item) => item.key === key)
  const showTalks = coachVisible('talks') || Boolean(talkNavigation?.profileId) && navigationSettings.coach?.talks !== false
  // The collection switch controls invitations. Superadmins can still read the archive.
  const canManageEvaluation = accountRole === 'superadmin'
  const currentViewAllowed = view === 'evaluation' ? canManageEvaluation : view === 'talks' ? showTalks : coachVisible(view)
  useEffect(() => {
    if (COACH_NAV_ITEMS.some((item) => item.key === view) && !currentViewAllowed) setView('today')
  }, [view, currentViewAllowed])
  useEffect(() => {
    const controller = new AbortController()
    setGroupsError(false)
    apiRequest('/api/profiles?groups=true', code, { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return
      setAvailableGroups(data.groups.filter(item => item.active !== false && item.id && item.name).map(item => [item.id, item.name]))
      setGroupsReady(true)
    }).catch(() => { if (!controller.signal.aborted) setGroupsError(true) })
    return () => controller.abort()
  }, [code, groupRevision])
  const goalReplyCount = goalReplies.filter(id => filter.profileIds.has(id)).length
  const visiblePending = allGroupsSelected || unassigned ? pendingProfiles : []
  const activeProfilesToday = coachActiveIds.filter(id => filter.profileIds.has(id)).length
  const flightGroups = selectedOptions.filter(([id]) => moduleAllowsGroup(flightModule, id))
  const flightProfiles = groupFilteredProfiles.filter(profile => moduleAllowsGroup(flightModule, profile.trainingGroup))
  const trendProfiles = groupFilteredProfiles.filter(profile => moduleAllowsGroup(trendsModule, profile.trainingGroup))
  const groupFilteredResponses = responses.filter(filter.matchesResponse)
  const summaryCompetitionPlans = [
    ...summaryPlanning.plans.filter((item) => item.activityType === 'competition' && item.date === summaryDate && filter.matchesActivity(item)),
    ...summaryPlanning.competitions.filter((item) => item.startDate <= summaryDate && (item.endDate || item.startDate) >= summaryDate && filter.matchesActivity(item)),
  ].filter((item, index, items) => items.findIndex((candidate) => String(candidate.title || candidate.name || '').toLocaleLowerCase('sv-SE') === String(item.title || item.name || '').toLocaleLowerCase('sv-SE')) === index)
  const selectedDateResponses = groupFilteredResponses.filter((response) => dateKey(responseDate(response)) === summaryDate)
  const hasCompetitionOnSummaryDate = summaryCompetitionPlans.length > 0 || selectedDateResponses.some((item) => item.competition === true)
  const selectedActiveProfiles = new Set(selectedDateResponses.map((item) => item.profileId).filter(Boolean)).size
  const selectCoachView = (nextView) => { if (nextView === 'goals') setGoalNavigation(null); setTalkNavigation(null); setAttendanceRequest(null); setOpenFlightOverview(false); setView(nextView) }
  const flightOverview = <CoachCategorizedCard id="group-flight">
    <CoachFlightOverview key={filterKey} profiles={flightProfiles} availableGroups={flightGroups} asOf={todayKey()}
      code={code} request={apiRequest} initialOpen={openFlightOverview}
      onOpenSwimmer={coachVisible('swimmers') ? profileId => { setFocusedSwimmerId(profileId); setView('swimmers') } : undefined}
      onOpenSettings={() => selectCoachView('flight-record')} />
  </CoachCategorizedCard>
  const openViewFromMenu = (nextView) => { selectCoachView(nextView); document.querySelectorAll('.coach-header-menu, .coach-message-menu, .legacy-tools').forEach((menu) => { menu.open = false }) }
  const infoPreload = useMemo(() => createCoachInfoPreload(code, apiRequest), [code])
  useEffect(() => {
    window.addEventListener('simkoll-private-messages-changed', infoPreload.clear)
    return () => {
      window.removeEventListener('simkoll-private-messages-changed', infoPreload.clear)
      infoPreload.clear()
    }
  }, [infoPreload])
  const warmMessages = Boolean(coachProfile?.id && coachVisible('community') && view !== 'community')
  useEffect(() => {
    if (!warmMessages) return
    const timer = setTimeout(() => {
      if (document.visibilityState !== 'visible') return
      void loadCoachMessages().catch(() => {})
      infoPreload.prepare()
    }, 900)
    return () => clearTimeout(timer)
  }, [warmMessages, infoPreload])
  const prepareMessages = channel => {
    if (view === 'community') return
    if (channel === 'info') infoPreload.prepare()
    void loadCoachMessages().catch(() => {})
  }
  const openMessagesFromHeader = (channel, id) => {
    prepareMessages(channel)
    setFocusedSwimmerId('')
    onMessageTargetChange({ channel, id })
    openViewFromMenu('community')
  }
  const openGoalsForProfile = (profileId, goalId = '', create = false) => {
    setGoalNavigation({ profileId, goalId, create, key: Date.now() })
    setView('goals')
  }
  const shiftSummaryDate = (days) => { const next = new Date(`${summaryDate}T12:00:00`); next.setDate(next.getDate() + days); setSummaryDate(dateKey(next)) }
  const summaryDateLabel = new Date(`${summaryDate}T12:00:00`).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  useEffect(() => {
    if (!code || view !== 'today') return
    const request = new AbortController()
    const apply = workouts => {
      if (!request.signal.aborted) setSummaryWorkoutDay({ date: summaryDate, code, workouts })
    }
    apiRequest(`/api/workouts?date=${summaryDate}`, code, { signal: request.signal })
      .then(data => apply(data.workouts || (data.workout ? [data.workout] : [])))
      .catch(() => apply(null))
    return () => request.abort()
  }, [code, summaryDate, view, workoutRetry])
  useEffect(() => {
    if (!code || !['today', 'swimmers'].includes(view)) return
    let active = true
    if (view === 'swimmers') {
      apiRequest('/api/workouts?calendar=true', code).then(({ competitions }) => {
        if (active) setSummaryPlanning(current => ({ ...current, competitions: competitions || [] }))
      }).catch(() => {})
      return () => { active = false }
    }
    Promise.allSettled([apiRequest('/api/workouts?planning=true', code), apiRequest('/api/workouts?calendar=true', code)]).then(([planning, calendar]) => {
      if (active) setSummaryPlanning({
        plans: planning.status === 'fulfilled' ? planning.value.plans || [] : [],
        competitions: calendar.status === 'fulfilled' ? calendar.value.competitions || [] : [],
      })
    })
    return () => { active = false }
  }, [code, view])

  const saveGroups = async () => {
    const managedGroups = unassigned ? [UNASSIGNED] : allGroupsSelected ? [] : selectedGroups
    await apiRequest('/api/auth', code, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'coach-group-defaults', managedGroups }) })
    setCoachProfile(current => ({ ...current, managed_groups: managedGroups }))
  }
  const changeGroups = choice => {
    if (JSON.stringify(choice) === filterKey) return
    if (['workout', 'planning', 'goals', 'talks', 'competition-calendar', 'workout-library'].includes(view)
      && !window.confirm('Byta gruppurval? Osparade ändringar i den här vyn kan försvinna.')) return
    setFocusedSwimmerId('')
    setGoalNavigation(null)
    setTalkNavigation(null)
    setDigestGroups(null)
    setGroupChoice(choice)
  }
  const renderCoachMenuLink = (key) => {
    if (key === 'storage') return accountRole === 'superadmin' ? <button type="button" key={key} onClick={() => openViewFromMenu(key)}>Lagring och historik</button> : null
    if (key === 'push-settings') return <button type="button" key={key} onClick={() => openViewFromMenu(key)}>🔔 Notiser på min enhet</button>
    const item = navItem(key)
    if (!item || !coachVisible(key)) return null
    return <button type="button" key={key} onClick={() => openViewFromMenu(key)}>{item.label}{key === 'app-feedback' && accountRole === 'superadmin' && <FeedbackBadge state={feedbackCount} />}{key === 'goals' && goalReplyCount > 0 && <b className="tab-count">{goalReplyCount}</b>}</button>
  }
  if (profileError || groupsError || !groupsReady || (code?.startsWith('coach.') && !coachProfile)) {
    return <main className="coach-shell"><section className="empty-period">
      {profileError || groupsError ? <p role="alert">{profileError ? 'Kunde inte läsa tränarkontot. Försök igen eller kontakta superadmin.' : 'Kunde inte hämta grupperna.'} <button onClick={() => setGroupRevision(n => n + 1)}>Försök igen</button></p>
        : <p role="status">Hämtar dina grupper…</p>}
      <button className="text-button" onClick={onLogout}>Logga ut</button>
    </section></main>
  }
  const noGroupTargets = !selectedGroups.length
  const groupOnlyView = ['workout', 'planning', 'competition-calendar', 'quiz', 'push-settings'].includes(view)
  return (
    <main className="coach-shell">
      {assistantOpen && <Assistant key={JSON.stringify([code, digestGroups || selectedGroups, modules])} code={code} role="coach" groups={digestGroups || selectedGroups} openDigest={Boolean(digestGroups)}
        messageScope={coachVisible('community') ? (digestGroups ? digestGroups.join(',') : allGroupsSelected ? 'all' : unassigned ? UNASSIGNED : selectedGroups.join(',')) : undefined}
        scope={groupOptions.filter(([id]) => (digestGroups || selectedGroups).includes(id)).map(([,name]) => name).join(', ')}
        attendanceLinks={['followup','reports'].filter(coachVisible)
          .filter(key => key !== 'reports' || hasAttendanceReport(accountRole, coachProfile?.navigation_assignment, modules.reports))
          .map(key => ({ key, label: navItem(key).label, open: () => { openViewFromMenu(key); setAttendanceRequest(Date.now()) } }))}
        modules={modules} onClose={() => { setDigestGroups(null); setAssistantOpen(false) }} />}
      <CoachHeader brand={<ClubBrand assistantEnabled={aiEnabled} onAssistant={aiEnabled ? () => setAssistantOpen(true) : undefined} />} groups={groupOptions} selectedGroups={selectedGroups} allGroupsSelected={allGroupsSelected} unassigned={unassigned}
        unassignedCount={profiles.filter(profile => !profile.trainingGroup).length} onGroupsChange={changeGroups}
        onSaveGroups={coachProfile ? saveGroups : null} messagesVisible={coachVisible('community')} messageCount={coachMessageCount} messageGroups={coachMessageGroups} messagesActive={view === 'community'} onPrepareMessages={prepareMessages} onMessages={openMessagesFromHeader}>
        <details className="coach-header-menu"><summary aria-label="Öppna tränarmenyn"><span className="coach-menu-compact">Meny {accountRole === 'superadmin' && <FeedbackBadge state={feedbackCount} />} <span aria-hidden="true">☰</span></span><span className="coach-badge">{coachRoleLabel(accountRole)} {accountRole === 'superadmin' && <FeedbackBadge state={feedbackCount} />}⌄</span></summary><div>{canSwitchToOwnSwimmerView(accountRole) && <button type="button" className="coach-preview-menu-item" onClick={onSwitchToSwimmer}>🏊 Byt till min simmarvy</button>}{COACH_MENU_SECTIONS.map(([section, keys]) => { const links = keys.map(renderCoachMenuLink).filter(Boolean); return links.length ? <React.Fragment key={section}><strong>{section}</strong>{links}</React.Fragment> : null })}{accountRole === 'superadmin' && <button type="button" onClick={() => openViewFromMenu('logs')}>Loggar</button>}{accountRole !== 'coach' && <button type="button" onClick={() => openViewFromMenu('settings')}>Inställningar</button>}
          {canManageEvaluation && <button type="button" onClick={() => openViewFromMenu('evaluation')}>{moduleActive(modules?.evaluation) ? 'Utvärdering av Simkoll' : 'Utvärdering · rapportarkiv'}</button>}
          {coachProfile && <button type="button" onClick={() => openViewFromMenu('coach-profile')}>Mitt tränarkonto</button>}
          {['head_coach','superadmin'].includes(accountRole) && <button type="button" onClick={() => openViewFromMenu('coach-accounts')}>Tränarkonton</button>}<button type="button" onClick={onLogout}>Logga ut</button></div></details>
      </CoachHeader>
      <div className="coach-content" data-day-mode={view === 'today' ? (editDayCategories ? 'edit' : 'overview') : undefined}>
        {noGroupTargets && !unassigned && !allGroupsSelected && <p role="status">Ditt förval saknar aktiva grupper. Välj ett nytt förval i gruppmenyn.</p>}
        <CoachShortcuts items={orderedOverviewItems.filter((item) => overviewVisible(item.key) && coachVisible(item.key))}
          view={view} onSelect={selectCoachView} pendingCount={visiblePending.length} goalReplyCount={goalReplyCount}
          feedbackCount={accountRole === 'superadmin' ? feedbackCount : null} />
        {['today', 'control-panel', 'trends', 'planning', 'swimmers'].includes(view) && <CoachCategoryLoadError />}
        {view === 'today' && moduleActive(modules?.evaluation) && <EvaluationInvite key={code} code={code} />}
        {view === 'today' && <section className="coach-day coach-module-heading">
          <div>
            <div className="coach-day-title">
              <CoachTitle moduleKey="today" intro={false} />
              {summaryDate !== todayKey() && <button type="button" onClick={() => setSummaryDate(todayKey())}>Till idag</button>}
            </div>
            <small>{COACH_HELP.today.answer[0]}</small>
            <div className="coach-day-picker">
              <button type="button" onClick={() => shiftSummaryDate(-1)} aria-label="Föregående dag">←</button>
              <label>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18"/>
                </svg>
                {summaryDateLabel}
                <input type="date" value={summaryDate} onChange={(event) => event.target.value && setSummaryDate(event.target.value)} aria-label="Välj datum" />
              </label>
              <button type="button" onClick={() => shiftSummaryDate(1)} aria-label="Nästa dag">→</button>
            </div>
          </div>
          <div className="coach-day-stats" aria-live="polite">
            <div><strong>{summaryDate === todayKey() ? activeProfilesToday : selectedActiveProfiles}</strong>
              {summaryDate === todayKey() ? 'aktiva profiler idag' : 'profiler med svar'}</div>
            <div><strong>{selectedDateResponses.length}</strong>svar</div>
          </div>
          <CoachCategoryToggle editing={editDayCategories} onChange={setEditDayCategories} />
        </section>}
        {view === 'today' && <CoachCategorizedCard id="competition-day"><CompetitionDaySummary date={summaryDate} plans={summaryCompetitionPlans} responses={selectedDateResponses} profiles={groupFilteredProfiles} /></CoachCategorizedCard>}
        {view === 'today' && <CoachCategorizedCard id="today-workouts">
          <TodayWorkoutSummary key={summaryDate + filterKey} date={summaryDate} responses={selectedDateResponses} profiles={groupFilteredProfiles}
            code={code} groups={groupOptions} hasCompetition={hasCompetitionOnSummaryDate}
            workouts={workoutDay?.workouts?.filter(filter.matchesActivity)} loading={!workoutDay}
            onRetry={workoutDay?.workouts === null ? () => { setSummaryWorkoutDay(null); setWorkoutRetry(n => n + 1) } : undefined}
            onOpenSwimmer={coachVisible('swimmers') ? profileId => { setFocusedSwimmerId(profileId); setView('swimmers') } : undefined} />
        </CoachCategorizedCard>}

        {!currentViewAllowed ? null : loading ? <section className="empty-period"><span>≈</span><h2>Hämtar svar…</h2></section> : noGroupTargets && groupOnlyView ? (
          <header className="coach-module-heading"><div><h1>{navItem(view)?.label || 'Pushnotiser'}<ModuleHelp moduleKey={view} /></h1>
            <small>Välj en träningsgrupp i menyn högst upp för att använda den här vyn.</small></div></header>
        ) : view === 'coach-profile' && coachProfile ? (
          <CoachProfileSettings key={JSON.stringify(coachProfile.navigation_assignment)} code={code} globalSettings={globalNavigationSettings}
            account={coachProfile} linkedProfile={linkedProfile} setLinkedProfile={setLinkedProfile} onSaved={setCoachProfile} />
        ) : view === 'coach-accounts' && ['head_coach','superadmin'].includes(accountRole) ? (
          <><CoachAccountManagement groups={availableGroups} code={code} currentAccountId={coachProfile?.id} superadmin={accountRole === 'superadmin'} />
            {accountRole === 'superadmin' && <PermissionOverview />}</>
        ) : view === 'evaluation' && canManageEvaluation ? (
          <EvaluationAdmin key={code+JSON.stringify(modules?.evaluation)} code={code} setting={modules?.evaluation}/>
        ) : view === 'logs' ? (
          <AuditLogs code={code} />
        ) : view === 'storage' ? (
          accountRole === 'superadmin' ? <StorageAdmin code={code} /> : <p>Endast superadmin kan se lagringsöversikten.</p>
        ) : view === 'faq' ? (
          <Faq role="coach" />
        ) : view === 'legal' ? (
          <><header className="coach-module-heading"><div><CoachTitle moduleKey="legal" /></div></header><LegalPurpose /><LegalPage /><CoachTermsSection /><SwimmerTermsSection /></>
        ) : view === 'coach-feed' ? (
          <CoachActivityFeed code={code} />
        ) : view === 'control-panel' ? (
          <CoachControlPanel profiles={groupFilteredProfiles} asOf={todayKey()} code={code} request={apiRequest} includeAnonymous={allGroupsSelected} renderWeekOverview={({ responses: weekResponses, periodLabel, weekStart, feelingComparison, checkinComparison }) => <PeriodOverview responses={weekResponses} profiles={groupFilteredProfiles} title="Veckans incheckningar" periodLabel={periodLabel} showDays weekStart={weekStart} checkinComparison={checkinComparison} feelingComparison={feelingComparison} hideComments />} onOpenSwimmer={coachVisible('swimmers') ? profileId => { setFocusedSwimmerId(profileId); setView('swimmers') } : undefined}
            onMessage={coachVisible('community') ? profileId => { setFocusedSwimmerId(profileId); setView('community') } : undefined} />
        ) : view === 'flight-record' && currentViewAllowed ? (
          openFlightOverview ? flightOverview : <CoachFlightRecord key={filterKey} code={code} request={apiRequest} groups={flightGroups}
            onOpenOverview={flightProfiles.length ? () => setOpenFlightOverview(true) : undefined} />
        ) : view === 'trends' && currentViewAllowed ? (
          <>
            <header className="coach-module-heading"><div><CoachTitle moduleKey="trends">Gruppens utveckling</CoachTitle></div></header>
            {coachVisible('flight-record') && flightProfiles.length > 0 && flightOverview}
            <CoachCategorizedCard id="group-analysis">{trendProfiles.length === 0
              ? <p className="empty">Välj en träningsgrupp där Grupptrend är aktiv och det finns simmare.</p>
              : <AnalysisDashboard key={trendsModule.scope + filterKey} code={code} aiEnabled={aiEnabled} groupProfiles={trendProfiles} includeAnonymous={allGroupsSelected && trendsModule.scope === 'all'} />}
            </CoachCategorizedCard>
          </>
        ) : view === 'rewards' ? (
          <CoachRewards code={code} accountRole={accountRole} />
        ) : view === 'qualifications' && currentViewAllowed ? (
          <Qualifications key={JSON.stringify([code,modules.qualifications,filterKey])} code={code}
            profiles={groupFilteredProfiles.filter(p=>!p.isTestProfile && moduleAllowsGroup(modules.qualifications,p.trainingGroup))} />
        ) : view === 'meets' ? (
          <SwimMeets key={JSON.stringify([code,modules.meets])} code={code} aiEnabled={aiEnabled} profiles={groupFilteredProfiles} />
        ) : view === 'jump' ? (
          modules.jump.scope === 'groups' && !selectedGroups.some(id => moduleAllowsGroup(modules.jump, id))
            ? <header className="coach-module-heading"><div><h1>Simkoll Jump<ModuleHelp moduleKey="jump" /></h1><small>Välj en grupp där Simkoll Jump är aktiverat.</small></div></header>
            : <SimkollJump code={code} aiEnabled={aiEnabled} key={JSON.stringify([filterKey,modules.jump])}
                profiles={groupFilteredProfiles.filter(profile => moduleAllowsGroup(modules.jump, profile.trainingGroup))} />
        ) : view === 'followup' ? (
          <CoachFollowup key={JSON.stringify([code,filterKey,modules.followup,modules.talks,coachProfile?.navigation_assignment,attendanceRequest])}
            code={code} selection={unassigned ? UNASSIGNED : allGroupsSelected ? null : selectedGroups} setting={modules.followup}
            onOpenSwimmer={coachVisible('swimmers') ? id => { setFocusedSwimmerId(id); setView('swimmers') } : undefined}
            onOpenGoal={coachVisible('goals') ? openGoalsForProfile : undefined}
            onOpenTalk={coachVisible('talks') ? (profileId,talkId) => { setTalkNavigation({profileId,talkId,fromFollowup:true,key:Date.now()}); setView('talks') } : undefined} />
        ) : view === 'reports' ? (
          <ClubReports key={JSON.stringify([filterKey,modules,coachProfile?.navigation_assignment?.reports,attendanceRequest])} code={code}
            initialType={attendanceRequest ? 'attendance' : undefined}
            selectedGroups={selectedGroups} unassigned={unassigned} allGroupsSelected={allGroupsSelected} aiEnabled={aiEnabled} />
        ) : view === 'meeting' ? (
          meetingProfiles.length ? <WeeklyMeeting key={JSON.stringify([filterKey,modules.meeting])} code={code}
            profiles={meetingProfiles} groupLabel={allGroupsSelected && modules.meeting.scope === 'all' ? 'Alla simmare' : meetingGroups.map(([,name]) => name).join(' · ') || 'Utan grupp'} />
            : <header className="coach-module-heading"><div><h1>Veckobilden<ModuleHelp moduleKey="meeting" /></h1><small>Inga simmare i urvalet.</small></div></header>
        ) : view === 'programs' ? (
          <CoachPrograms code={code} onOpenDryland={coachVisible('dryland-programs') ? () => setView('dryland-programs') : undefined} profiles={groupFilteredProfiles} />
        ) : view === 'strength-programs' ? (
          <CoachStrengthPrograms code={code} profiles={groupFilteredProfiles} accountRole={accountRole} aiEnabled={aiEnabled} />
        ) : view === 'dryland-programs' ? (
          <CoachStrengthPrograms key="dryland" programType="dryland" code={code} profiles={groupFilteredProfiles} accountRole={accountRole} aiEnabled={aiEnabled} />
        ) : view === 'legends' && currentViewAllowed ? (
          <SwimLegendsCoach profiles={profiles} accountId={coachProfile?.id} key={JSON.stringify([code,modules.legends])} code={code} groups={availableGroups} setting={modules.legends} />
        ) : view === 'games' && currentViewAllowed ? (
          <CoachGameLibrary code={code} />
        ) : view === 'quiz' && currentViewAllowed ? (
          <CoachQuizzes key={`${filterKey}:${quizModule.scope}:${quizModule.groupIds.join(',')}`} code={code} clubAvailable={quizModule.scope === 'all'}
            aiEnabled={aiEnabled} groups={selectedOptions.filter(([id]) => moduleAllowsGroup(quizModule, id))} />
        ) : view === 'goals' ? (
          <CoachGoals key={filterKey} filterOwners={!allGroupsSelected} code={code} groups={selectedOptions} profiles={groupFilteredProfiles} aiEnabled={aiEnabled} initialProfileId={goalNavigation?.profileId || ''} initialGoalId={goalNavigation?.goalId || ''} initialCreate={goalNavigation?.create === true} navigationKey={goalNavigation?.key || 0} />
        ) : view === 'talks' && showTalks ? (
          <DevelopmentTalkCoach key={filterKey + (talkNavigation?.key || 'all-talks')} code={code} profiles={groupFilteredProfiles} talkModule={modules?.talks} initialTalkId={talkNavigation?.talkId || ''} initialProfileId={talkNavigation?.profileId || ''} backLabel={talkNavigation?.fromFollowup ? '← Tillbaka till Uppföljning' : undefined}
            onReturnToSwimmer={talkNavigation?.fromFollowup ? () => selectCoachView('followup') : talkNavigation ? () => { setFocusedSwimmerId(talkNavigation.profileId); setTalkNavigation(null); setView('swimmers') } : undefined} />
        ) : view === 'community' ? (
          <CoachMessages key={code} code={code} trainingGroups={groupOptions} defaultTargets={allGroupsSelected ? null : selectedGroups} request={infoPreload.read} accountId={coachProfile?.id} profiles={groupFilteredProfiles} initialRecipientId={focusedSwimmerId}
            messageTarget={messageTarget} onMessageTargetOpened={onMessageTargetOpened} onMessageGroupsChange={setCoachMessageGroups} />
        ) : view === 'workout' ? (
          <WorkoutEditor key={filterKey} code={code} aiEnabled={aiEnabled} selectedGroups={selectedGroups} availableGroups={availableGroups} />
        ) : view === 'planning' ? (
          <CoachPlanning key={filterKey} allSwimmers={allGroupsSelected} code={code} selectedGroups={selectedGroups} availableGroups={availableGroups} />
        ) : view === 'competition-calendar' ? (
          <CompetitionSubmissionBoundary><CompetitionCalendar key={filterKey} filter={filter} code={code} profiles={groupFilteredProfiles} availableGroups={availableGroups} canManageCompetitionPrograms={accountRole === 'head_coach' || accountRole === 'superadmin'} onOpenSubmissions={(competitionId) => { setSubmissionCompetitionId(competitionId); setView('competition-entries') }} /></CompetitionSubmissionBoundary>
        ) : view === 'competition-entries' ? (
          <CompetitionSubmissionBoundary><CompetitionSubmissionManager code={code} initialCompetitionId={submissionCompetitionId} /></CompetitionSubmissionBoundary>
        ) : view === 'push-settings' ? (
          <><header className="coach-module-heading"><div><CoachTitle moduleKey="push-settings" /></div></header><PushNotificationControl code={code} audience="coach" groups={selectedGroups} groupOptions={groupOptions} /></>
        ) : view === 'settings' ? (
          <CoachSettings code={code} accountRole={accountRole} linkedProfile={linkedProfile} clubSettings={clubSettings} groups={availableGroups} onAccounts={() => selectCoachView('coach-accounts')} />
        ) : view === 'groups' ? (
          <CoachGroups code={code} filter={filter} profiles={groupFilteredProfiles} onProfilesChange={() => { setGroupRevision(n => n + 1); onProfilesChange() }} />
        ) : view === 'app-feedback' ? (
          <CoachAppFeedback code={code} accountRole={accountRole} />
        ) : view === 'workout-library' ? (
          <WorkoutLibrary key={code + filterKey} code={code} filter={filter} availableGroups={availableGroups} />
        ) : view === 'swimmers' ? (
          <Swimmers key={filterKey} availableGroups={availableGroups} competitions={summaryPlanning.competitions.filter(filter.matchesActivity)} profiles={groupFilteredProfiles} pendingProfiles={visiblePending} onProfilesChange={onProfilesChange} responses={groupFilteredResponses} code={code} aiEnabled={aiEnabled} accountRole={accountRole} goalsEnabled={coachVisible('goals')} flightModule={flightModule} talkModule={modules?.talks} gameModule={modules?.games} qualificationModule={coachVisible('qualifications') && modules.qualifications} followupModule={coachVisible('followup') && modules.followup} initialProfileId={focusedSwimmerId} onOpenGoal={(profileId, goalId) => openGoalsForProfile(profileId, goalId)} onCreateGoal={(profileId) => openGoalsForProfile(profileId, '', true)} onOpenTalk={navigationSettings.coach?.talks !== false ? (profileId, talkId) => { setTalkNavigation({ profileId, talkId, key: Date.now() }); setView('talks') } : undefined} />
        ) : view === 'competition' && currentViewAllowed ? (
          <CompetitionResults key={`${code}:${filterKey}:${competitionModule.scope}:${competitionModule.groupIds.join(',')}`} code={code} accountRole={accountRole}
            qualificationModule={coachVisible('qualifications') && modules.qualifications}
            restricted={competitionModule.scope === 'groups'} profiles={groupFilteredProfiles.filter(profile => moduleAllowsGroup(competitionModule, profile.trainingGroup))} />
        ) : view === 'history' ? (
          <History responses={groupFilteredResponses} />
        ) : (
          <>{view === 'today' && <div className="day-pool-tools">
            <CoachCategorizedCard id="attendance"><AttendancePanel key={filterKey} groups={selectedOptions} code={code} profiles={groupFilteredProfiles} responses={selectedDateResponses} date={summaryDate} /></CoachCategorizedCard>
            <CoachCategorizedCard id="lane-usage"><LaneUsagePanel key={`${code}:${summaryDate}`} code={code} date={summaryDate} /></CoachCategorizedCard>
          </div>}
          <PeriodOverview dayView={view === 'today'}
            responses={selectedDateResponses}
            title={summaryDate === todayKey() ? 'Idag' : 'Vald dag'}
            profiles={groupFilteredProfiles}
            periodLabel={summaryDateLabel}
          />{view === 'today' && <CoachCategorizedCard id="activity-summary"><CoachActivitySummary key={filterKey + summaryDate} filter={filter} code={code} selectedDate={summaryDate} onDateChange={setSummaryDate} aiEnabled={aiEnabled} /></CoachCategorizedCard>}</>
        )}
        {view === 'today' && allGroupsSelected && <button className="clear-button" onClick={async () => {
          if (!confirmDestructive('Alla incheckningar och all historik kommer att raderas permanent.')) return
          try { await onClear() } catch (error) { window.alert(error.message) }
        }}>Radera alla svar</button>}
        <footer className="app-meta"><span>Simkoll v{APP_VERSION}</span><span>Uppdaterad {new Date(BUILD_TIME).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })}</span><span>Build {COMMIT_SHA}</span></footer>
      </div>
    </main>
  )
}

function TodayWorkoutSummary({ workouts: visible = [], loading, onRetry, groups, hasCompetition = false, date = todayKey(), responses = [], profiles = [], code, onOpenSwimmer }) {
  const [selected, setSelected] = useState(null)
  const [presentation, setPresentation] = useState(null)
  const focusLabel = (workout) => WORKOUT_FOCUSES.find(([value]) => value === workout.focus)?.[1] || workout.focus || 'Träningspass'
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]))
  const latestByProfile = responses.filter((item) => item.profileId && profileById.has(item.profileId)).slice().sort(compareCheckinsNewest).reduce((result, item) => {
    if (!result.has(item.profileId)) result.set(item.profileId, item)
    return result
  }, new Map())
  const participants = [...latestByProfile.entries()].map(([profileId, item]) => ({ profile: profileById.get(profileId), item }))
  const intending = participants.filter(({ item }) => item.type === 'before' && item.competition !== true)
  const completed = participants.filter(({ item }) => item.type === 'after' && item.competition !== true && (!item.activityType || item.activityType === 'swim'))
  const otherResponses = participants.filter(({ item }) => item.type !== 'sick' && !intending.some((entry) => entry.profile.id === item.profileId) && !completed.some((entry) => entry.profile.id === item.profileId))
  const answeredIds = new Set(latestByProfile.keys())
  const notReported = profiles.filter((profile) => !answeredIds.has(profile.id))
  const categories = useCoachCardCategories()
  const rows = [
    { id: 'today-planning', title: 'Ska träna', items: intending, tone: 'planned', detail: ({ item }) => item.activityType === 'strength' ? 'Planerad styrketräning' : 'Planerat simpass' },
    { id: 'today-completed', title: 'Har simtränat', items: completed, tone: 'done', detail: ({ item }) => item.lateEntry ? 'Efterregistrerat' : item.activityType === 'swim' ? 'Simträning rapporterad' : 'Träning rapporterad' },
    { id: 'today-other', title: 'Tävling, vila eller annan aktivitet', items: otherResponses, tone: 'other', detail: ({ item }) => item.competition ? (item.type === 'after' ? 'Har tävlat' : 'Ska tävla') : item.type === 'rest' ? 'Har anmält vila' : item.activityType ? `${activityLabel(item.activityType)} · räknas inte som simpass` : item.type === 'before' ? 'Ska träna · simpass ej bekräftat' : 'Aktivitet ej angiven' },
    { id: 'today-unreported', title: 'Ingen incheckning', items: notReported.map((profile) => ({ profile, item: null })), tone: 'not-reported', detail: () => 'Ej rapporterat' },
  ]
  const pain = { id: 'today-pain', title: 'Rapporterad smärta', items: dayPainReports(responses, profileById, date), tone: 'reported-pain',
      detail: ({ answers }) => answers.map(answer => <span className="day-pain-answer" key={answer.id}>
        <strong>{answer.type === 'before' ? 'Före' : 'Efter'}{answer.trainingSlot === 'strength' ? ' · styrka' : answer.trainingSlot === 'morning_swim' ? ' · morgon' : answer.trainingSlot === 'afternoon_swim' ? ' · em/kväll' : ''}</strong>
        {painSummary(answer.pain)}
      </span>) }
  const renderRow = row => <CoachCategorizedCard key={row.id} id={row.id} footerOutside>
    <DayRow title={row.title} tone={row.tone} count={row.items.length}>
      {row.items.map(entry => <article key={entry.profile.id}>
        <span aria-hidden="true">{entry.profile.emoji || '🏊'}</span>
        {onOpenSwimmer
          ? <button type="button" className="text-button" onClick={() => onOpenSwimmer(entry.profile.id)}>{entry.profile.displayName} →</button>
          : <strong>{entry.profile.displayName}</strong>}
        <small>{row.detail(entry)}</small>
      </article>)}
    </DayRow>
  </CoachCategorizedCard>
  const showHealth = ['today-pain', 'today-illness', 'today-symptoms'].some(id => cardVisible(categories, id))
  return <section className="today-workout-summary coach-card" aria-label="Pass och incheckningar">
    <div className="competition-day-groups">
      {rows.some(row => cardVisible(categories, row.id)) && <section className="day-column">
        <header><h2>Incheckningar</h2><span className="day-participation">{latestByProfile.size} av {profiles.length} har svarat</span></header>
        {rows.map(renderRow)}
      </section>}
      {showHealth && <section className="day-column">
        <header><h2>Hälsosignaler</h2></header>
        {renderRow(pain)}
        <TodayIllnessCards code={code} profiles={profiles} dayResponses={responses} date={date} asOf={todayKey()} onOpenSwimmer={onOpenSwimmer} />
        <p className="day-health-note">En simmare kan ha tränat och samtidigt rapporterat besvär.</p>
      </section>}
    </div>
    {visible.length ? <>
      <div className="today-workout-list-heading">
        <p>Planerade pass för dagen</p>
        <button type="button" className="secondary-button" aria-haspopup="dialog"
          onClick={() => setPresentation(visible)}><span aria-hidden="true">⛶ </span>Presentera pass</button>
      </div>
      <div className="today-workout-summary-list">{visible.map((workout) => <button type="button" className="today-workout-summary-item" key={workout.id} onClick={() => setSelected(workout)}><span className="today-workout-focus">{focusLabel(workout)}</span><strong>{workout.title || 'Träningspass'}</strong><small>{[workout.distanceMeters ? `${Number(workout.distanceMeters).toLocaleString('sv-SE')} m` : '', workout.durationMinutes ? `${workout.durationMinutes} min` : '', workout.timeOfDay === 'morning' ? 'Morgon' : workout.timeOfDay === 'afternoon' ? 'Eftermiddag / kväll' : 'Tid ej angiven'].filter(Boolean).join(' · ') || 'Öppna passet'}</small><b>→</b></button>)}</div></> : <div className="day-workout-empty" role="status"><DayIcon name="other" />
        {loading ? 'Hämtar pass…' : onRetry ? <>Kunde inte hämta dagens pass. <button type="button" className="text-button" onClick={onRetry}>Försök igen</button></>
          : hasCompetition ? 'Inget simpass planerat på tävlingsdagen.' : 'Inga pass planerade för dagen.'}</div>}
    {presentation && <WorkoutPresentation workouts={presentation} date={date} groups={groups} onClose={() => setPresentation(null)} />}
    {selected && <div className="workout-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="workout-preview-modal" role="dialog" aria-modal="true" aria-labelledby="today-workout-title"><button type="button" className="workout-preview-close" onClick={() => setSelected(null)} aria-label="Stäng">×</button><p className="eyebrow">{focusLabel(selected)}</p><h2 id="today-workout-title">{selected.title || 'Träningspass'}</h2><WorkoutMeta workout={selected} /><WorkoutContent content={selected.content} />{selected.note && <aside><strong>Kommentar från tränaren</strong>{selected.note}</aside>}</section></div>}
  </section>
}

function CompetitionDaySummary({ date, plans = [], responses = [], profiles = [] }) {
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]))
  const latestByProfile = [...responses].filter((item) => item.profileId && profileById.has(item.profileId)).sort(compareCheckinsNewest).reduce((result, item) => {
    if (!result.has(item.profileId)) result.set(item.profileId, item)
    return result
  }, new Map())
  const participants = [...latestByProfile.entries()].map(([profileId, item]) => ({ profile: profileById.get(profileId), item }))
  const completed = participants.filter(({ item }) => item.competition === true && item.type === 'after')
  const intending = participants.filter(({ item }) => item.competition === true && item.type !== 'after')
  const swimTraining = participants.filter(({ item }) => item.type === 'after' && item.competition !== true && item.activityType === 'swim')
  const unspecifiedTraining = participants.filter(({ item }) => item.type === 'after' && item.competition !== true && !item.activityType)
  const otherTraining = participants.filter(({ item }) => item.type === 'after' && item.competition !== true && item.activityType && item.activityType !== 'swim')
  const noTraining = participants.filter(({ item }) => ['rest', 'sick'].includes(item.type))
  const planningTraining = participants.filter(({ item }) => item.type === 'before' && item.competition !== true)
  const answeredIds = new Set(latestByProfile.keys())
  const notReported = profiles.filter((profile) => !answeredIds.has(profile.id))
  const hasCompetition = plans.length > 0 || completed.length > 0 || intending.length > 0
  if (!hasCompetition) return null
  const rows = [
    { title: 'Har tävlat idag', items: completed, icon: '🏅', tone: 'done' },
    { title: 'Ska tävla idag', items: intending, icon: '🏁', tone: 'race' },
    { title: 'Har simtränat', items: swimTraining, icon: '🏊', tone: 'swim' },
    { title: 'Har tränat · aktivitet ej angiven', items: unspecifiedTraining, icon: '✅', tone: 'other' },
    { title: 'Annan träning', items: otherTraining, icon: '🏋️', tone: 'other' },
    { title: 'Vila eller sjuk', items: noTraining, icon: '⏸️', tone: 'rest' },
    { title: 'Planerar träning', items: planningTraining, icon: '📋', tone: 'planned' },
  ]
  return <section className="competition-day-summary coach-card">
    <div className="competition-day-heading"><div><p className="eyebrow">🏆 Tävlingsdag · {new Date(`${date}T12:00:00`).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h2>{plans[0]?.title || plans[0]?.name || 'Dagens tävling'}</h2><small>{plans.length ? 'Tävlingsplanering från kalendern och dagens incheckningar' : 'Visas eftersom simmare har checkat in som tävlande idag'}</small></div><span className="competition-day-total"><strong>{completed.length + intending.length}</strong><small>tävlings-<br />incheckningar</small></span></div>
    {plans.length > 1 && <div className="competition-day-events">{plans.slice(1).map((plan, index) => <span key={`${plan.id || plan.title || plan.name}-${index}`}>📅 {plan.title || plan.name || 'Tävling'}</span>)}</div>}
    <div className="competition-day-groups">{rows.filter((row) => row.items.length).map((row) => <details className={`competition-day-group ${row.tone}`} key={row.title}><summary><span aria-hidden="true">{row.icon}</span><strong>{row.title}</strong><b>{row.items.length}</b><small>Visa namn</small></summary><div>{row.items.map(({ profile, item }) => <article key={profile.id}><span>{profile.emoji || '🏊'}</span><strong>{profile.displayName}</strong><small>{item.activityType && item.activityType !== 'swim' ? activityLabel(item.activityType) : item.type === 'after' && item.competition ? 'Tävlingsdagen rapporterad' : ''}</small></article>)}</div></details>)}
      <details className="competition-day-group not-reported"><summary><span aria-hidden="true">…</span><strong>Ingen incheckning idag</strong><b>{notReported.length}</b><small>Visa namn</small></summary><div>{notReported.map((profile) => <article key={profile.id}><span>{profile.emoji || '🏊'}</span><strong>{profile.displayName}</strong><small>Ej rapporterat</small></article>)}</div></details>
    </div>
    <small className="competition-day-note">Tävlingsplanering är inte samma sak som bekräftat deltagande. “Ska tävla” visar simmarens egen incheckning; simträning och annan aktivitet hålls isär.</small>
  </section>
}

class CompetitionSubmissionBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) { console.error('Competition submission view failed:', error) }
  render() { return this.state.error ? <section className="empty-period"><span>⚠️</span><h2>Tävlingsanmälningarna kunde inte visas</h2><p>{this.state.error.message || 'Ett oväntat fel uppstod.'}</p><small>Öppna webbläsarens konsol om felet behöver felsökas vidare.</small><button className="secondary-button" onClick={() => this.setState({ error: null })}>Försök igen</button></section> : this.props.children }
}
