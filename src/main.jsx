import { swimmerThemeFor } from './swimmer-themes.js'
import { nearestCard, watchCarouselEnd } from './swimmer-carousel.js'
import SeasonalBanner from './seasonal-banner.jsx'
import { useLegendsPreview, LegendsBeta, LegendsVote, LegendsInviteCard } from './swim-legends.jsx'
import { LegendsCheckin } from './legends-checkin.jsx'
import ArcadeShortcut from './arcade-shortcut.jsx'
import { infoImageCache } from './info-image-cache.js'
import Assistant from './assistant.jsx'
import { PainCheck } from './pain-check.jsx'
import React, { useState, useRef, useEffect, useCallback, useMemo, useLayoutEffect } from 'react'
import CoachPasswordReset, { CoachTerms, coachResetRoute } from './coach-password-reset.jsx'
import RewardLevelCard from './reward-level-card.jsx'
import FeedbackInbox, { useFeedbackCount, FeedbackBadge, FeedbackSection } from './app-feedback-dialog.jsx'
import { useFlightRecordAccess, FlightRecordHomeCard, FlightRecordProfileSetting } from './flight-record-access.jsx'
import { createRoot } from 'react-dom/client'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { redactSpeedInsightsUrl } from '../shared/speed-insights.js'
import { apiRequest } from './api-request.js'
import { relayPushTarget } from '../shared/relay-changes.js'
import { PrivacyNotice } from './privacy-notice.jsx'
import { lazyPanel, deferredPanel, deferredExport } from './deferred-panel.jsx'
import { createVisibleRefresh, startVisiblePolling } from './visible-refresh.js'
import { checkinFollowUp, clubCheckinStatuses, latestCheckinForDay, checkinStatus } from './checkin-status.js'
import { personalActivityStreak, stockholmActivityDay } from '../shared/activity-streak.js'
import { GAME_CATALOG } from '../shared/game-catalog.js'
import SwimmerHighlights, { isSwimmerHighlight } from './swimmer-highlights.jsx'
import { activityLabel, clubSlotLabel } from '../shared/checkin-activity.js'
import { personalCheckinDetails } from '../shared/personal-training.js'
import PersonalTrainingPlanner, { usePersonalTraining, PersonalPassPicker } from './personal-training.jsx'
import { checkinClubChoices, resolveScheduleCheckin, workoutReference } from '../shared/swim-workout-options.js'
import { moduleAllowsGroup } from '../shared/club-modules.js'
import { isQuizId, quizNotificationId, quizTargetFromPushScreen } from '../shared/quiz.js'
import { useClubSettings } from './use-club-settings.js'
import { activeProfileGoals } from '../shared/swimmer-profile-setup.js'
import { strengthPasses, strengthExercises } from '../shared/strength-program.js'
import { programKind } from '../shared/program-kind.js'
import WorkoutCard from './workout-card.jsx'
import { SwimmerExerciseImage } from './strength-exercise-images.jsx'
import SwimmerWeekPlanner from './swimmer-week-planner.jsx'
import { createWeeklyTrainingSync, pendingWeeklySessions } from './weekly-training-sync.js'
import WeeklyTrainingVolume from './weekly-training-volume.jsx'
import SwimmerHeader from './swimmer-header.jsx'
import WinterHeroDecor, { WinterTrainingBuddy } from './winter-theme.jsx'
import ChristmasHeroDecor from './christmas-theme.jsx'
import { planningMonday, planningAddDays } from '../shared/weekly-planning.js'
import { SleepQuestion } from './daily-sleep.jsx'
import { IllnessQuestion } from './daily-illness.jsx'
import Scale from './checkin-scale.jsx'
import { CHECKIN_FEELINGS as FEELINGS, checkinScaleIcons } from '../shared/checkin-scale-icons.js'
import { SavedCompetitionLogo } from './competition-logo.jsx'
import { showCompetitionLogoThisWeek } from '../shared/competition-logo-presets.js'
import { isMessageScreen, SwimmerMessages, useSwimmerInbox, SwimmerInbox, ImportantShortcut, MessageShortcut } from './swimmer-community.jsx'
import { TALK_STEPS } from '../shared/development-talk-form.js'
import { rememberSeenNotifications, readSeenNotifications } from './swimmer-notification-state.js'
import { usePushSession, stopDevicePush, PushNotificationControl } from './push-notifications.jsx'
import { todayKey, dateKey, responseDate, weekStart } from './local-dates.js'
import { Aljakten, SprintGame, LongJumpGame, HurdlesGame, DinoRunner, RallyGame, BalanceGame, BottleFlipGame, PinballGame, SnowRiderGame, SkiJumpGame, DownhillGame, BobsledGame, BetaGamePanel, Swimgames, Vandningsmastaren, Simpaus, PreppeBreakout, BikeRun, Twenty48 } from './game-panels.jsx'
import { DAY_TYPES } from './checkin-options.js'
import { Faq, LegalPurpose, LegalPage } from './app-help.jsx'
import { APP_VERSION, COMMIT_SHA, BUILD_TIME, Logo, ClubBrand } from './app-brand.jsx'
import { currentStarState, currentWeekSwims } from './training-week.js'
import { AppFeedbackCard } from './app-feedback-card.jsx'
import EvaluationInvite from './evaluation-invite.jsx'
import './message-confirmations.css'
import './swim-workout-options.css'
import './planning-calendar.css'
import './competition-entries.css'
import './styles.css'
import './swimmer-community.css'
import './swimmer-planning.css'
import './planning-editor.css'
import './interface.css'
import './coach-heading.css'

const Coach = deferredPanel(() => import('./coach-view.jsx'), 'Öppnar tränarvyn…')
const SwimmerPlanning = deferredPanel(() => import('./swimmer-planning.jsx'), 'Öppnar planeringen…')
const SwimmerCompetitionEntries = deferredPanel(() => import('./swimmer-competition-entries.jsx'), 'Öppnar tävlingsanmälan…')
const MyGoals = deferredPanel(() => import('./swimmer-goals.jsx'), 'Öppnar mina mål…')
const DrylandProgramPage = deferredPanel(() => import('./dryland-program.jsx'), 'Öppnar landprogrammet…')
const MyProfile = deferredPanel(() => import('./swimmer-profile.jsx'), 'Öppnar min profil…')
const AnalysisDashboard = deferredExport(() => import('./analysis-dashboard.jsx'), 'AnalysisDashboard')

const TrainingDiary = lazyPanel(() => import('./training-diary.jsx'))
const CheckinHistory = deferredPanel(() => import('./checkin-history.jsx'), 'Öppnar tidigare incheckningar…')
const CheckinSwimTime = deferredExport(() => import('./swim-times.jsx'), 'CheckinSwimTime', 'Öppnar tidsfrågan…')
const QualificationHome = lazyPanel(() => import('./qualification-cards.jsx').then(m=>({default:m.QualificationHome})))
const SwimMeetCard = lazyPanel(() => import('./swim-meet-card.jsx'))
const SwimmerQuiz = deferredPanel(() => import('./swimmer-quiz.jsx'), 'Öppnar quizet…')
const QuizHomeCard = lazyPanel(() => import('./swimmer-quiz.jsx').then(module => ({ default: module.QuizHomeCard })))
const SwimmerTalkHistory = deferredPanel(() => import('./swimmer-talk-history.jsx'))

const competitionIsToday = (item, today = todayKey()) => Boolean(item?.startDate && item.startDate <= today && (item.endDate || item.startDate) >= today)

const latestActiveDevelopmentTalk = (talks = []) => talks
  .filter((talk) => talk.enabled !== false && talk.status !== 'completed')
  .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.meetingDate || '').localeCompare(String(a.meetingDate || '')))[0] || null

const latestPendingDevelopmentTalk = (talks = []) => talks
  .filter((talk) => talk.enabled !== false && talk.status === 'draft')
  .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.meetingDate || '').localeCompare(String(a.meetingDate || '')))[0] || null

const Arcade = deferredPanel(() => import('./arcade.jsx'), 'Öppnar Simkoll Arkad…')

const gameScreens = new Set(['arcade', ...GAME_CATALOG.map(game => game.route), 'bikerun', 'twenty48', 'beta-game', 'alltime-games'])

function App() {
  const [relayTarget, setRelayTarget] = useState(null)
  const [legendsTarget, setLegendsTarget] = useState(null)
  const [resetRoute] = useState(() => coachResetRoute(window.location.hash))
  const [auth, setAuth] = useState(null)
  const [coachReturnAuth, setCoachReturnAuth] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [profile, setProfile] = useState(null)
  const imageOwner = auth?.role === 'swimmer' ? profile?.id : auth?.code
  const previousImageOwner = useRef(null)
  useEffect(() => {
    if (previousImageOwner.current && imageOwner !== previousImageOwner.current) void infoImageCache.clear()
    previousImageOwner.current = imageOwner
  }, [imageOwner])
  useEffect(() => {
    void infoImageCache.cleanup()
    const timer = setInterval(infoImageCache.cleanup, 60 * 60 * 1000)
    return () => clearInterval(timer)
  }, [])
  const clubSettings = useClubSettings(auth?.role === 'swimmer' && !profile?.id ? undefined : auth?.code)
  const [responses, setResponses] = useState([])
  const [responsesLoaded, setResponsesLoaded] = useState(false)
  const [profiles, setProfiles] = useState([])
  const [pendingProfiles, setPendingProfiles] = useState([])
  const [workout, setWorkout] = useState(null)
  const [workoutLocked, setWorkoutLocked] = useState(false)
  const [workoutFollowUpDate, setWorkoutFollowUpDate] = useState(null)
  const workoutRequest = useRef(0)
  const updateDailyWorkout = useCallback(data => {
    setWorkout(data.workouts?.length ? data.workouts : data.workout)
    setWorkoutLocked(data.locked)
    setWorkoutFollowUpDate(data.followUpDate ?? null)
  }, [])
  const refreshDailyWorkout = useCallback(async () => {
    const current = ++workoutRequest.current
    const data = await apiRequest('/api/workouts', auth.code)
    if (current === workoutRequest.current) updateDailyWorkout(data)
  }, [auth, updateDailyWorkout])
  const fromWorkoutFollowUp = useRef(false)
  const [coachActiveIds, setCoachActiveIds] = useState([])
  const [activeProfilesToday, setActiveProfilesToday] = useState(0)
  const [activityDates, setActivityDates] = useState(null)
  const [points, setPoints] = useState(null)
  const [notificationInbox, setNotificationInbox] = useState(null)
  const dismissedNotifications = useRef(new Map())
  const dismissNotifications = useCallback(ids => {
    const profileId = profile?.id
    if (!profileId || !ids.length) return
    const previous = dismissedNotifications.current.get(profileId) || new Set()
    for (const id of ids) previous.add(id)
    dismissedNotifications.current.set(profileId, previous)
    rememberSeenNotifications(profileId, ids)
    setNotificationInbox(current => current?.profileId === profileId && current.items.some(item => previous.has(item.id))
      ? { profileId, items: current.items.filter(item => !previous.has(item.id)) } : current)
  }, [profile?.id])
  const viewTrainerMessages = useCallback(messages => dismissNotifications(
    messages.filter(item => item.senderRole === 'coach').map(item => `message-${item.id}`),
  ), [dismissNotifications])
  const [newDevelopmentGoals, setNewDevelopmentGoals] = useState([])
  const [training, setTraining] = useState(null)
  const weeklyTrainingSync=useMemo(()=>createWeeklyTrainingSync({request:apiRequest,code:auth?.code,profileId:profile?.id,onChange:setTraining}),[auth?.code,profile?.id])
  useEffect(()=>{weeklyTrainingSync.activate();return()=>weeklyTrainingSync.dispose()},[weeklyTrainingSync])
  const [identified, setIdentified] = useState(false)
  const [checkinActivityDate, setCheckinActivityDate] = useState(todayKey())
  const [scheduleStart, setScheduleStart] = useState(null)
  const [savedCheckin, setSavedCheckin] = useState(null)
  const [historicalCheckin, setHistoricalCheckin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [screen, setScreen] = useState('home')
  const [selectedQuizId, setSelectedQuizId] = useState(null)
  const [coachInfoThread, setCoachInfoThread] = useState(null)
  const [digestTarget, setDigestTarget] = useState(null)
  const [messageTarget, setMessageTarget] = useState(null)
  const messageTargetOpened = useCallback(opened => setMessageTarget(current => current === opened ? null : current), [])
  useEffect(() => { setMessageTarget(null) }, [auth?.code, profile?.id])
  const openCoachInfo = thread => { setCoachInfoThread(thread ?? null); setScreen('coach-info') }
  const [diaryShortcut, setDiaryShortcut] = useState(null)
  useEffect(() => { if (screen !== 'training-diary') setDiaryShortcut(null) }, [screen])
  const [feedbackJumpRequest, setFeedbackJumpRequest] = useState(0)
  useEffect(() => { if (screen !== 'home') setFeedbackJumpRequest(0) }, [screen])
  const [selectedDevelopmentTalkId, setSelectedDevelopmentTalkId] = useState(null)
  const [developmentTalks, setDevelopmentTalks] = useState([])
  const { settings: webapp, modules } = clubSettings
  const swimmerSettings = webapp.swimmer ?? {}
  const talksEnabled = moduleAllowsGroup(modules?.talks, profile?.trainingGroup)
  const flightEnabled = moduleAllowsGroup(modules?.['flight-record'], profile?.trainingGroup)
  const gamesEnabled = Boolean(profile) && moduleAllowsGroup(modules?.games, profile.trainingGroup)
  const legendsEnabled = Boolean(profile?.termsAccepted && !profile.isTestProfile && moduleAllowsGroup(modules?.legends, profile.trainingGroup))
  const meetsEnabled = Boolean(profile?.termsAccepted && !profile.isTestProfile) && moduleAllowsGroup(modules?.meets, profile.trainingGroup)
  const quizEnabled = Boolean(profile?.termsAccepted) && moduleAllowsGroup(modules?.quiz, profile.trainingGroup)
  const competitionResultsEnabled = Boolean(profile) && moduleAllowsGroup(modules?.competition, profile.trainingGroup)
  const notifications = notificationInbox && notificationInbox.profileId === profile?.id
    ? notificationInbox.items.filter(item => (gamesEnabled || item.type !== 'game-release')
      && (quizEnabled || item.type !== 'quiz')
      && (competitionResultsEnabled || item.type !== 'personal-best'))
    : []
  const planningEnabled = swimmerSettings.planning === true
  const starsEnabled = swimmerSettings.stars !== false
  const appFeedbackEnabled = swimmerSettings.appFeedback !== false
  const customPepEnabled = swimmerSettings.customPep !== false
  const aiEnabled = webapp.aiEnabled !== false
  const swimmerEffects = webapp.swimmerEffects !== false
  const swimmerThemesEnabled = (webapp.swimmerThemesEnabled ?? swimmerSettings.themesEnabled) !== false
  const swimmerTheme = swimmerThemeFor(webapp)
  const [competitions, setCompetitions] = useState([])
  const [competitionsLoaded, setCompetitionsLoaded] = useState(false)
  const flight = useFlightRecordAccess(auth?.role === 'swimmer' && profile?.termsAccepted && flightEnabled ? profile.id : null, auth?.code, apiRequest)
  const [betaGameKey, setBetaGameKey] = useState('')
  const arcadeOrigin = useRef(null)
  const [arcadeSort, setArcadeSort] = useState('plays')
  const openArcade = () => {
    setArcadeSort('plays')
    arcadeOrigin.current = { profileId: profile.id, scroll: 0 }
    setScreen('arcade')
  }
  const playFromArcade = route => {
    arcadeOrigin.current = { profileId: profile.id, scroll: window.scrollY, route }
    setScreen(route)
    window.scrollTo(0, 0)
  }
  const backFromGame = () => setScreen(arcadeOrigin.current?.profileId === profile?.id ? 'arcade' : 'home')
  useEffect(() => {
    if (!gamesEnabled || !gameScreens.has(screen)) arcadeOrigin.current = null
    if (!gamesEnabled && gameScreens.has(screen)) setScreen('home')
  }, [gamesEnabled, screen])
  useEffect(() => {
    if (screen === 'quiz' && !quizEnabled && (modules || clubSettings.error)) setScreen('home')
    if (screen !== 'quiz') setSelectedQuizId(null)
  }, [screen, quizEnabled, modules, clubSettings.error])
  useEffect(() => {
    if (screen !== 'home' || legendsTarget?.profileId !== profile?.id) setLegendsTarget(null)
    if (screen !== 'home' || relayTarget?.profileId !== profile?.id) setRelayTarget(null)
  }, [screen, profile?.id, relayTarget, legendsTarget])
  const openQuiz = (value, reminderId) => {
    if (!isQuizId(value) || !profile?.termsAccepted || (modules && !quizEnabled)) return
    const id = value.toLowerCase()
    dismissNotifications(isQuizId(reminderId) ? [quizNotificationId(id), quizNotificationId(id, reminderId)] : [quizNotificationId(id)])
    setSelectedQuizId(id)
    setScreen('quiz')
  }
  usePushSession(auth, profile, (target) => {
    if (target.screen === 'coach-briefing' && auth?.role !== 'swimmer') {
      setDigestTarget({ code: auth.code, groups: target.briefingGroups })
      return
    }
    const duel = /^legends\/duels\/([0-9a-f-]{36})$/.exec(target.screen)
    if (duel && auth?.role === 'swimmer' && profile?.termsAccepted) {
      setLegendsTarget({ duel:duel[1], profileId:profile.id })
      setScreen('home')
      return
    }
    const invite = /^legends\/(\d+)$/.exec(target.screen)
    if (invite && auth?.role === 'swimmer' && profile?.termsAccepted) {
      setLegendsTarget({ revision:Number(invite[1]), profileId:profile.id })
      setScreen('home')
      return
    }
    const relay = relayPushTarget(target.screen)
    if (relay && auth?.role === 'swimmer' && profile?.termsAccepted) {
      setRelayTarget({ ...relay, profileId: profile.id, key: Date.now() })
      setScreen('home')
      return
    }
    const quizTarget = quizTargetFromPushScreen(target.screen)
    if (quizTarget) {
      if (auth?.role === 'swimmer') openQuiz(quizTarget.id, quizTarget.reminderId)
      return
    }
    if (target.screen === 'group-chat' && target.groupId) {
      setMessageTarget({ channel: 'groups', id: target.groupId })
      if (auth?.role === 'swimmer') setScreen('group-chat')
    }
    else if (auth?.role !== 'swimmer') window.dispatchEvent(new Event(target.screen === 'goals' ? 'simkoll-coach-open-goals' : 'simkoll-coach-open-messages'))
    else if (target.screen === 'talks') { setSelectedDevelopmentTalkId(target.talkId || null); setScreen('talks') }
    else if (target.screen === 'coach-info') openCoachInfo()
    else setScreen(target.screen === 'goals' ? 'goals' : target.screen === 'private' ? 'private-messages' : target.screen === 'community' ? 'community' : target.screen === 'competition-entries' ? 'competition-entries' : target.screen === 'planning' ? 'planning' : 'home')
  })

  useEffect(() => {
    if (resetRoute.active) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setCheckingSession(false)
      return
    }
    fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'restore', includeProfile: true }) })
      .then((result) => result.json())
      .then((data) => {
        if (!data.role) return
        if (data.role === 'swimmer' && data.profile) {
          setProfile(data.profile)
          setScreen(data.profile.termsAccepted ? 'home' : 'swimmer-terms')
        }
        setAuth({ role: data.role, accountRole: data.accountRole, code: data.code || '', displayName: data.displayName })
      })
      .catch(() => {})
      .finally(() => setCheckingSession(false))
  }, [])

  useEffect(() => {
    if (!auth || auth.role !== 'swimmer' || profile || screen !== 'home') return
    setScreen('restoring-profile')
    apiRequest('/api/profiles', auth.code).then((data) => { setProfile(data.profile); setScreen(data.profile?.termsAccepted ? 'home' : 'swimmer-terms') }).catch(() => setScreen('profile-login'))
  }, [auth, profile, screen])

  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    const { signal } = controller
    const load = url => apiRequest(url, auth.code, { signal })
    const showError = error => { if (!signal.aborted) window.alert(error.message) }
    setResponsesLoaded(false)
    setLoading(true)
    // Svaren kan visas direkt, oberoende av tränarens gruppdata.
    load('/api/responses')
      .then(data => { if (!signal.aborted) setResponses(data.responses) })
      .catch(showError)
      .finally(() => { if (!signal.aborted) setResponsesLoaded(true) })
    Promise.all([
      auth.role === 'coach' ? load('/api/profiles') : { profiles: [] },
      auth.role === 'coach' ? load('/api/activity?roster=true') : {},
    ])
      .then(([profileData, activity]) => {
        if (signal.aborted) return
        setProfiles(profileData.profiles)
        setPendingProfiles(profileData.pendingProfiles || [])
        setCoachActiveIds(activity.activeIds || [])
        setActiveProfilesToday(activity.activeProfilesToday || 0)
      })
      .catch(showError)
      .finally(() => { if (!signal.aborted) setLoading(false) })

    return () => controller.abort()
  }, [auth])

  useEffect(() => {
    if (!auth || !profile) { updateDailyWorkout({ workout: null, locked: false }); return }
    let active = true
    setTraining(null); setPoints(null); setWorkout(null); setActivityDates(null)
    setCompetitions([])
    setCompetitionsLoaded(false)
    // Each card can render as soon as its own request completes.
    const load = (url, apply) => apiRequest(url, auth.code).then((data) => { if (active) apply(data) })
    const visibleRefresh = (task, freshFor) => createVisibleRefresh(task, { minInterval: 15000, freshFor })
    let pointsRequest = 0
    const readPoints = () => {
      const current = ++pointsRequest
      return load('/api/points', data => { if (current === pointsRequest) setPoints(data) })
    }
    const weeklyRefresh = visibleRefresh(weeklyTrainingSync.refresh)
    const refreshers = [
      weeklyRefresh,
      visibleRefresh(refreshDailyWorkout),
      visibleRefresh(() => load('/api/activity?streak=true', (data) => {
        setActiveProfilesToday(data.activeProfilesToday)
        setActivityDates(data.activityDates || [])
        if (data.streakAwarded) {
          window.dispatchEvent(new Event('simkoll-achievements-changed'))
          refreshPoints()
        }
      })),
      visibleRefresh(() => load('/api/workouts?calendar=true', data => setCompetitions(data.competitions || []))
        .finally(() => { if (active) setCompetitionsLoaded(true) }), 120000),
      visibleRefresh(readPoints),
    ]
    const refreshOnFocus = () => {
      for (const loader of refreshers) void loader.refresh().catch(() => {})
    }
    const refreshOnHome = () => { void weeklyRefresh.refresh().catch(() => {}) }
    const refreshTraining = () => { void weeklyTrainingSync.refresh().catch(() => {}) }
    const refreshPoints = () => { void readPoints().catch(() => {}) }
    refreshOnFocus()
    window.addEventListener('focus', refreshOnFocus)
    window.addEventListener('simkoll-home-open', refreshOnHome)
    window.addEventListener('simkoll-personal-training-changed', refreshTraining)
    window.addEventListener('simkoll-points-changed', refreshPoints)
    document.addEventListener('visibilitychange', refreshOnFocus)
    return () => {
      active = false
      workoutRequest.current++
      for (const loader of refreshers) loader.dispose()
      window.removeEventListener('focus', refreshOnFocus)
      window.removeEventListener('simkoll-home-open', refreshOnHome)
      window.removeEventListener('simkoll-personal-training-changed', refreshTraining)
      window.removeEventListener('simkoll-points-changed', refreshPoints)
      document.removeEventListener('visibilitychange', refreshOnFocus)
    }
  }, [auth, profile?.id, weeklyTrainingSync, updateDailyWorkout, refreshDailyWorkout])

  // The first swimmer response fetch is intentionally anonymized for the
  // group view. Once a profile is restored, merge the profile's detailed
  // responses so the status card can show the selected day type as well.
  useEffect(() => {
    if (!auth || !profile) return
    let active = true
    apiRequest('/api/responses?mine=true', auth.code).then((data) => {
      if (!active) return
      setResponses((current) => {
        const own = new Map((data.responses || []).map((item) => [item.id, item]))
        const merged = current.map((item) => own.get(item.id) || item)
        const existing = new Set(merged.map((item) => item.id))
        return [...merged, ...(data.responses || []).filter((item) => !existing.has(item.id))]
      })
    }).catch(() => {})
    return () => { active = false }
  }, [auth, profile?.id])

  useEffect(() => {
    if (screen === 'home') window.dispatchEvent(new Event('simkoll-home-open'))
  }, [screen])

  useEffect(() => {
    if (!auth || !profile) return undefined
    let active = true
    const profileId = profile.id
    let requestId = 0
    const refresh = async () => {
      const current = ++requestId
      const data = await apiRequest('/api/notifications', auth.code, { retry: false })
      if (!active || current !== requestId) return
      const seen = readSeenNotifications(profileId)
      const dismissed = dismissedNotifications.current.get(profileId)
      const items = [...(data.notifications || []), ...(data.highlights || [])]
      setNotificationInbox({ profileId, items: items.filter(item => !seen.has(item.id) && !dismissed?.has(item.id)) })
    }
    const refreshAchievements = () => { if (!document.hidden) void refresh().catch(() => {}) }
    const stop = startVisiblePolling(refresh, 60000)
    window.addEventListener('simkoll-achievements-changed', refreshAchievements)
    return () => {
      active = false
      stop()
      window.removeEventListener('simkoll-achievements-changed', refreshAchievements)
    }
  }, [auth, profile?.id])

  useEffect(() => {
    if (!auth || !profile) { setNewDevelopmentGoals([]); return undefined }
    let active = true
    const refresh = () => apiRequest('/api/goals?home=true', auth.code, { retry: false }).then((data) => { if (active) setNewDevelopmentGoals(data.goals || []) })
    const stop = startVisiblePolling(refresh, 300000)
    return () => { active = false; stop() }
  }, [auth, profile?.id])

  useEffect(() => {
    if (auth?.role !== 'swimmer' || !profile?.id || !talksEnabled) { setDevelopmentTalks([]); return }
    let active = true
    const refreshTalks = () => apiRequest('/api/goals?talks=true&pending=true', auth.code, { retry: false }).then((data) => {
      if (!active) return
      setDevelopmentTalks(data.globalEnabled === false ? [] : (data.talks || []).filter((talk) => talk.enabled !== false))
    })
    const stop = startVisiblePolling(refreshTalks, 600000)
    return () => { active = false; stop() }
  }, [auth, profile?.id, talksEnabled])

  if (resetRoute.active) return <CoachPasswordReset token={resetRoute.token} invite={resetRoute.invite} />
  if (checkingSession) return null
  if (!auth) return <Login onLogin={async (nextAuth) => {
    setAuth(nextAuth)
    if (nextAuth.role !== 'swimmer') { setScreen('home'); return }
    setScreen('restoring-profile')
    try {
      const data = await apiRequest('/api/profiles', nextAuth.code)
      setProfile(data.profile)
      setScreen(data.profile?.termsAccepted ? 'home' : 'swimmer-terms')
    } catch {
      setProfile(null)
      setScreen('profile-login')
    }
  }} />

  const logout = async () => {
    await stopDevicePush(auth.code).catch(() => {})
    fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {})
    setAuth(null)
    setCoachReturnAuth(null)
    setProfile(null)
    setResponses([])
    setProfiles([])
    setPendingProfiles([])
    setCoachActiveIds([])
    setWorkout(null)
    setWorkoutLocked(false)
    setWorkoutFollowUpDate(null)
    setActiveProfilesToday(0)
    setPoints(null)
    setNotificationInbox(null)
    dismissedNotifications.current.clear()
    setNewDevelopmentGoals([])
    setTraining(null)
    setScreen('home')
  }

  if ((auth.role === 'coach' || auth.role === 'superadmin') && !coachReturnAuth) {
    return <Coach digestTarget={digestTarget?.code === auth.code ? digestTarget : null} onDigestOpened={setDigestTarget} accountRole={auth.accountRole || 'coach'} clubSettings={clubSettings} messageTarget={messageTarget} onMessageTargetChange={setMessageTarget} onMessageTargetOpened={messageTargetOpened} responses={responses} profiles={profiles} pendingProfiles={pendingProfiles} onProfilesChange={async () => { const data = await apiRequest('/api/profiles', auth.code); setProfiles(data.profiles); setPendingProfiles(data.pendingProfiles || []) }} coachActiveIds={coachActiveIds} code={auth.code} loading={loading} onLogout={logout} onSwitchToSwimmer={async () => {
      const data = await apiRequest('/api/auth', auth.code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-enter-own-swimmer' }) })
      setCoachReturnAuth(auth)
      setProfile(data.profile)
      setAuth({ role: 'swimmer', code: data.code, displayName: data.profile?.displayName })
      setScreen('home')
    }} onClear={async () => {
      await apiRequest('/api/responses', auth.code, { method: 'DELETE' })
      setResponses([])
    }} />
  }

  // Do not briefly render the swimmer dashboard while a remembered profile
  // is being restored. This prevents a visible flash of the wrong state on
  // automatic session login.
  if (!profile && screen === 'home') {
    return <main className="app-shell"><section className="profile-restore-placeholder" aria-label="Återställer session" /></main>
  }

  return (
    <Shell theme={swimmerThemesEnabled ? swimmerTheme : 'none'} key={JSON.stringify([auth.code,profile?.id,profile?.trainingGroup])} screen={screen} messageNotices={notifications.filter(item => item.type === 'message')} messagesOpen={isMessageScreen(screen)} code={auth.code} role="swimmer" profile={profile} onFeedback={() => { setScreen('home'); setFeedbackJumpRequest(value => value + 1) }} coachMode={Boolean(coachReturnAuth)} onSwitchToCoach={async () => { if (!coachReturnAuth) return; try { await apiRequest('/api/auth', coachReturnAuth.code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-exit-own-swimmer' }) }) } catch (error) { window.alert(`${error.message} Du loggas ut för att skydda profilen och kan sedan logga in igen.`); await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }).catch(() => {}); setAuth(null); setCoachReturnAuth(null); setProfile(null); return } setAuth(coachReturnAuth); setCoachReturnAuth(null); setProfile(null); setScreen('home') }} assistantEnabled={aiEnabled && profile?.assistantEnabled !== false} talksEnabled={talksEnabled} planningEnabled={planningEnabled} onPlanning={() => setScreen('planning')} onStrengthProgram={() => setScreen('strength-program')} onDrylandProgram={() => setScreen('dryland-program')} onDiary={() => setScreen('training-diary')} onCompetitions={() => setScreen('competition-entries')} onCommunity={() => openCoachInfo()} onGoals={() => setScreen('goals')} onTalk={() => setScreen('talks')} onHelp={() => setScreen('faq')} onLegal={() => setScreen('legal')} onProfile={() => setScreen('profile')} onLogout={logout}>
      {screen === 'training-diary' && profile && <React.Suspense fallback={<p className="empty" role="status">Öppnar träningsdagboken…</p>}><TrainingDiary theme={swimmerThemesEnabled ? swimmerTheme : 'none'} code={auth.code} request={apiRequest} meetHistory={meetsEnabled && <React.Suspense fallback={null}><SwimMeetCard code={auth.code} historyOnly /></React.Suspense>} initialShortcut={diaryShortcut} onBack={() => setScreen('home')} onGoals={() => setScreen('goals')} /></React.Suspense>}
      {screen === 'quiz' && quizEnabled && selectedQuizId && <SwimmerQuiz key={`${profile.id}:${selectedQuizId}`}
        code={auth.code} quizId={selectedQuizId} onBack={() => setScreen('home')} />}
      {screen === 'quiz' && selectedQuizId && !modules && <p className="empty" role="status">Öppnar quizet…</p>}
      {gamesEnabled && <>
        {(screen === 'arcade' || screen === 'alltime-games') && <Arcade
          key={screen} code={auth.code} request={apiRequest} common={screen === 'alltime-games'}
          origin={arcadeOrigin.current} sort={arcadeSort} onSort={setArcadeSort} onOpen={playFromArcade}
          onBetaGame={key => { setBetaGameKey(key); playFromArcade('beta-game') }}
          onBack={() => setScreen(screen === 'alltime-games' ? 'arcade' : 'home')} />}
        {screen === 'game' && <Simpaus code={auth.code} onBack={backFromGame} />}
        {screen === 'vanda' && <Vandningsmastaren code={auth.code} onBack={backFromGame} />}
        {screen === 'swimgames' && <Swimgames code={auth.code} onBack={backFromGame} />}
        {screen === 'aljakten' && <Aljakten code={auth.code} onBack={backFromGame} />}
        {screen === 'breakout' && <PreppeBreakout code={auth.code} onBack={backFromGame} />}
        {screen === 'sprint100' && <SprintGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'longjump' && <LongJumpGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'hurdles100' && <HurdlesGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'dino' && <DinoRunner code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'rally' && <RallyGame key={profile?.id || 'guest'} profileId={profile?.id} code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'balance' && <BalanceGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'bottleflip' && <BottleFlipGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'norrland' && profile && <PinballGame key={profile.id} code={auth.code} onBack={backFromGame} preview={profile.isTestProfile === true} request={apiRequest} />}
        {screen === 'snowrider' && <SnowRiderGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'skijump' && <SkiJumpGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'downhill' && <DownhillGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'bobsled' && <BobsledGame code={auth.code} onBack={backFromGame} request={apiRequest} />}
        {screen === 'bikerun' && <BikeRun code={auth.code} onBack={backFromGame} />}
        {screen === 'twenty48' && <Twenty48 code={auth.code} onBack={backFromGame} />}
        {screen === 'beta-game' && profile && <BetaGamePanel key={`${profile.id}:${betaGameKey}`} game={GAME_CATALOG.find(game => game.key === betaGameKey)} code={auth.code} onBack={backFromGame} />}
      </>}
      {screen === 'talks' && <DevelopmentTalkSwimmer key={profile?.id} code={auth.code} talkId={selectedDevelopmentTalkId} moduleEnabled={talksEnabled} onBack={() => { setSelectedDevelopmentTalkId(null); setScreen('home') }} />}
      {screen === 'planning' && <SwimmerPlanning code={auth.code} theme={swimmerThemesEnabled ? swimmerTheme : 'none'} onBack={() => setScreen('home')}
        previousCheckins={profile ? responses.filter(item => item.profileId === profile.id) : []}
        onCheckin={profile && (target => {
          fromWorkoutFollowUp.current = false
          setCheckinActivityDate(target.date)
          setScheduleStart(target)
          setHistoricalCheckin(false)
          setScreen('privacy-choice')
        })} />}
      {screen === 'competition-entries' && <SwimmerCompetitionEntries code={auth.code} onBack={() => setScreen('home')} />}
      {screen === 'restoring-profile' && <section className="profile-restore-placeholder" aria-hidden="true" />}
      {screen === 'account' && <AccountChoice
        onLogin={() => setScreen('profile-login')}
        onCreate={() => setScreen('profile-create')}
      />}
      {(screen === 'profile-login' || screen === 'profile-create' || screen === 'profile-reset') && (
        <ProfileAccess
          mode={screen.replace('profile-', '')}
          code={auth.code}
          onBack={() => setScreen('account')}
          onMode={(mode) => setScreen(`profile-${mode}`)}
          onSuccess={async (nextProfile) => {
            if (nextProfile) setProfile(nextProfile)
            setScreen(nextProfile ? (nextProfile.termsAccepted ? 'home' : 'swimmer-terms') : 'profile-login')
          }}
        />
      )}
      {screen === 'swimmer-terms' && profile && <SwimmerTerms code={auth.code} profile={profile} onAccepted={(nextProfile) => { setProfile(nextProfile); setScreen('home') }} onLogout={logout} />}
      {profile?.termsAccepted && isMessageScreen(screen) &&
        <SwimmerMessages key={auth.code + ':' + profile.id + ':' + profile.trainingGroup} profile={profile} code={auth.code} screen={screen}
          customPepEnabled={customPepEnabled}
          thread={['coach-info','trainer-inbox'].includes(screen) ? coachInfoThread : null} onThread={setCoachInfoThread}
          onPrivateMessagesViewed={viewTrainerMessages} groupId={screen === 'group-chat' ? messageTarget?.id : null}
          navigate={(next,groupId) => {
            setCoachInfoThread(null)
            setMessageTarget(groupId ? {channel:'groups',id:groupId} : null)
            setScreen(next)
          }} />}
      {screen === 'home' && (
        <Home key={profile?.id || 'guest'} code={auth.code} gamesEnabled={gamesEnabled} onOpenDiary={shortcut => { setDiaryShortcut(shortcut); setScreen('training-diary') }}
          onOpenQuiz={openQuiz}
          legendsTarget={legendsTarget?.profileId === profile?.id ? legendsTarget : null}
          legendsEnabled={legendsEnabled}
          qualificationCard={profile?.termsAccepted && !profile.isTestProfile && moduleAllowsGroup(modules?.qualifications,profile.trainingGroup) &&
            <React.Suspense fallback={null}><QualificationHome code={auth.code} key={profile.id}/></React.Suspense>}
          meetCard={meetsEnabled && <React.Suspense fallback={null}><SwimMeetCard code={auth.code} key={profile.id + '-' + (relayTarget?.key || '')}
            target={relayTarget?.profileId === profile.id ? relayTarget : null} /></React.Suspense>}
          evaluationEnabled={Boolean(profile) && moduleAllowsGroup(modules?.evaluation, profile.trainingGroup)}
          quizzes={quizEnabled && <React.Suspense fallback={null}><QuizHomeCard code={auth.code} onOpen={openQuiz} /></React.Suspense>}
          onPlanning={planningEnabled ? () => setScreen('planning') : undefined} flightRecord={<FlightRecordHomeCard flight={flight} code={auth.code} request={apiRequest} competitions={competitions} />} feedbackJumpRequest={feedbackJumpRequest} responses={responses} responsesLoaded={responsesLoaded} profile={profile} points={points} onPointsChange={setPoints} onNotificationsRead={dismissNotifications} notifications={notifications} newDevelopmentGoals={newDevelopmentGoals} training={training} workout={workout} competitions={competitions} developmentTalks={talksEnabled ? developmentTalks.filter(talk => talk.swimmerId === profile?.id) : []} onArcade={openArcade} appFeedbackEnabled={appFeedbackEnabled} starsEnabled={starsEnabled} swimmerEffects={swimmerEffects || profile?.isTestProfile} swimmerThemesEnabled={swimmerThemesEnabled || profile?.isTestProfile} swimmerTheme={swimmerTheme} workoutLocked={workoutLocked} workoutFollowUpDate={workoutFollowUpDate} onWorkoutFollowUp={date => {
            fromWorkoutFollowUp.current = true
            setScheduleStart(null)
            setCheckinActivityDate(date); setHistoricalCheckin(true); setIdentified(true); setScreen('checkin')
          }} activeProfilesToday={activeProfilesToday} activityDates={activityDates} onCommunity={() => setScreen('community')} onCommunityChat={openCoachInfo} onGoals={() => setScreen('goals')} onTalk={(talkId) => { setSelectedDevelopmentTalkId(talkId || null); setScreen('talks') }} onStrengthProgram={() => setScreen('strength-program')} onDrylandProgram={() => setScreen('dryland-program')} onCompetitions={() => setScreen('competition-entries')} onGame={(game = 'game') => setScreen(game)} onToggleSession={weeklyTrainingSync.saveSession} onTogglePlan={async (date, slot, planned) => apiRequest('/api/training', auth.code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'toggle-plan', date, slot, planned }) })} onStart={() => {
          setHistoricalCheckin(false)
          setCheckinActivityDate(todayKey())
          setScheduleStart(null)
          if (profile) setScreen('privacy-choice')
          else { setIdentified(false); setScreen('checkin') }
        }} onOpenCheckinHistory={() => { setHistoricalCheckin(false); setScreen('checkin-history') }} />
      )}
      {screen === 'privacy-choice' && <PrivacyChoice profile={profile} scheduleStart={scheduleStart} lateEntry={checkinActivityDate !== todayKey()} onBack={() => setScreen(scheduleStart ? 'planning' : 'home')} onChoose={(value) => { setIdentified(value); setScreen('checkin') }} />}
      {screen === 'checkin-history' && profile && <CheckinHistory code={auth.code} request={apiRequest}
        initialDate={historicalCheckin ? checkinActivityDate : null}
        onStart={date => { setScheduleStart(null); setCheckinActivityDate(date); setHistoricalCheckin(true); setIdentified(true); setScreen('checkin') }}
        onBack={() => setScreen('home')}
        onUpdated={updated => setResponses(current => current.map(item => item.id === updated.id ? updated : item))} />}
      {screen === 'checkin' && (
        <CheckIn
          code={auth.code}
          activityDate={checkinActivityDate}
          identified={identified}
          historical={historicalCheckin}
          hasProfile={Boolean(profile)}
          lateEntry={historicalCheckin || checkinActivityDate !== todayKey()}
          followUp={checkinFollowUp(responses.filter((item) => item.profileId === profile?.id), checkinActivityDate).followUp}
          raceFollowUp={checkinFollowUp(responses.filter((item) => item.profileId === profile?.id), checkinActivityDate).raceFollowUp}
          competitionToday={Boolean(profile && competitions.some((item) => competitionIsToday(item, checkinActivityDate)))}
          competitionStatusLoaded={competitionsLoaded}
          plannedWorkouts={!historicalCheckin && checkinActivityDate === todayKey() ? workout : []}
          previousCheckins={identified && profile ? responses.filter(item => item.profileId === profile.id) : []}
          scheduleStart={scheduleStart}
          onBack={() => {
            setScreen(scheduleStart ? 'planning' : historicalCheckin && !fromWorkoutFollowUp.current ? 'checkin-history' : 'home')
            fromWorkoutFollowUp.current = false
          }}
          onSubmit={async (response) => {
            const result = await apiRequest('/api/responses', auth.code, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...response, identified, activityDate: checkinActivityDate, ...(historicalCheckin ? { historical: true } : {}) }),
            })
            // Anonymous responses intentionally come back without details
            // from the API. Keep the selected type in this session so the
            // swimmer still gets useful confirmation in the status card.
            setResponses((current) => [...current.filter(item => item.id !== result.response.id), { ...response, ...result.response, activityDate: checkinActivityDate, lateEntry: historicalCheckin || checkinActivityDate !== todayKey() }])
            // Show confirmation as soon as the response is persisted. The
            // surrounding dashboard data can refresh without blocking the UI.
            setSavedCheckin(result.checkin?.date >= planningMonday(stockholmActivityDay())
              ? { profileId: profile?.id, checkin: result.checkin } : null)
            setScreen('thanks')
            if (historicalCheckin) {
              void weeklyTrainingSync.refresh().catch(() => {})
              if (checkinActivityDate === workoutFollowUpDate) {
                void refreshDailyWorkout().catch(() => {})
              }
            } else if (profile && checkinActivityDate === todayKey()) {
              void (async () => {
                void refreshDailyWorkout().catch(() => {})
                const [trainingData, activityData, pointsData] = await Promise.all([apiRequest('/api/training?summary=true', auth.code), apiRequest('/api/activity', auth.code), apiRequest('/api/points', auth.code)])
                setActiveProfilesToday(activityData.activeProfilesToday)
                setPoints(pointsData)
                setTraining(trainingData)
              })().catch(() => {})
            }
          }}
        />
      )}
      {screen === 'thanks' && <Thanks returnToPlanning={Boolean(scheduleStart)} code={auth.code} checkin={legendsEnabled && savedCheckin?.profileId === profile.id ? savedCheckin?.checkin : null}
        responses={responses} profile={profile} identified={identified} activityDate={checkinActivityDate} lateEntry={historicalCheckin || checkinActivityDate !== todayKey()} historical={historicalCheckin} returnToWorkout={fromWorkoutFollowUp.current} workout={workout} onDone={() => {
        setScreen(scheduleStart ? 'planning' : historicalCheckin && !fromWorkoutFollowUp.current ? 'checkin-history' : 'home')
        fromWorkoutFollowUp.current = false
      }} />}
      {screen === 'goals' && <MyGoals code={auth.code} profileId={profile?.id} theme={swimmerThemesEnabled ? swimmerTheme : 'none'}
        StrengthRunner={StrengthProgramRunner} onTrainingChange={setTraining} setNewGoals={setNewDevelopmentGoals} onBack={() => setScreen('home')} />}
      {screen === 'strength-program' && <StrengthProgramPage code={auth.code} onTrainingChange={setTraining} onBack={() => setScreen('home')} />}
      {screen === 'dryland-program' && <DrylandProgramPage code={auth.code} onTrainingChange={setTraining} onBack={() => setScreen('home')} />}
      {screen === 'profile' && profile && <MyProfile key={profile.id}
        theme={swimmerThemesEnabled ? swimmerTheme : 'none'} meetsEnabled={meetsEnabled} legendsEnabled={legendsEnabled}
        competitionResultsEnabled={competitionResultsEnabled} talksEnabled={talksEnabled}
        emojis={PROFILE_EMOJIS} dayTypes={DAY_TYPES} TalkHistory={SwimmerTalkHistory}
        statistics={<AnalysisDashboard code={auth.code} profile={profile} selfView />}
        seasonGoal={activeProfileGoals(training, profile.id, todayKey()).swimGoal}
        profile={profile} points={points} code={auth.code} onProfileChange={setProfile}
        flightRecord={<FlightRecordProfileSetting flight={flight} />}
        onGoals={() => setScreen('goals')} onBack={() => setScreen('home')} onDiary={() => setScreen('training-diary')}
        onOpenTalk={talkId => { setSelectedDevelopmentTalkId(talkId); setScreen('talks') }}
        onProfileLogout={async () => {
          await stopDevicePush(auth.code).catch(() => {})
          await apiRequest('/api/profiles', auth.code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
          setProfile(null)
          setPoints(null)
          setTraining(null)
          setScreen('account')
        }} />}
      {screen === 'faq' && <Faq role="swimmer" onBack={() => setScreen('home')} />}
      {screen === 'legal' && <><LegalPurpose /><LegalPage onBack={() => setScreen('home')} /></>}
      {!isMessageScreen(screen) && screen !== 'restoring-profile' && <footer className="app-meta swimmer-app-meta"><span>Simkoll v{APP_VERSION}</span><span>Build {COMMIT_SHA}</span><span>Uppdaterad {new Date(BUILD_TIME).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })}</span></footer>}
    </Shell>
  )
}

function Login({ onLogin }) {
  const [mode, setMode] = useState('group')
  const [code, setCode] = useState('')
  const [email, setEmail] = useState(() => typeof window !== 'undefined' ? window.localStorage.getItem('simkoll_coach_email') || '' : '')
  const [password, setPassword] = useState('')
  const [rememberCoachEmail, setRememberCoachEmail] = useState(true)
  const [rememberCoachSession, setRememberCoachSession] = useState(false)
  const [rememberGroupCode, setRememberGroupCode] = useState(true)
  const [activation, setActivation] = useState(null)
  const [acceptedCoachTerms, setAcceptedCoachTerms] = useState(false)
  const [bootstrapToken, setBootstrapToken] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [coachMode, setCoachMode] = useState('login')
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false)
  useEffect(() => { if (mode !== 'coach') return; fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-bootstrap-status' }) }).then((result) => result.json()).then((data) => setBootstrapAvailable(data.available === true)).catch(() => setBootstrapAvailable(false)) }, [mode])
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError(''); setInfo('')
    try {
      if (mode === 'coach') {
        if (coachMode === 'forgot') {
          const result = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'coach-forgot-password', email }) })
          const data = await result.json()
          if (!result.ok) throw new Error(data.error || 'Kunde inte begära återställning.')
          setInfo(data.message); return
        }
        if ((coachMode === 'bootstrap' || coachMode === 'register') && !acceptedCoachTerms) { setError('Läs och godkänn tränarvillkoren först.'); setLoading(false); return }
        if (rememberCoachEmail) window.localStorage.setItem('simkoll_coach_email', email.trim().toLowerCase())
        else window.localStorage.removeItem('simkoll_coach_email')
        const body = coachMode === 'bootstrap' ? { action: 'coach-bootstrap', email, displayName, password, bootstrapToken, acceptedTerms: acceptedCoachTerms } : coachMode === 'register' ? { action: 'coach-register', email, displayName, password, acceptedTerms: acceptedCoachTerms } : { action: 'coach-login', email, password, remember: rememberCoachSession }
        const result = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        const data = await result.json()
        if (!result.ok) throw new Error(data.error)
        if (coachMode === 'register') { setInfo('Ansökan är skickad. En superadmin behöver godkänna kontot innan du kan logga in.'); setCoachMode('login'); return }
        if (data.activationRequired) {
          setActivation({ email, temporaryPassword: password })
          setPassword('')
          return
        }
        await onLogin({ role: data.role, accountRole: data.accountRole, code: data.code, displayName: data.displayName })
        return
      }
      const result = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, remember: rememberGroupCode }),
      })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error)
      await onLogin({ role: data.role, code })
    } catch (loginError) {
      setError(loginError.message || 'Kunde inte logga in.')
    } finally {
      setLoading(false)
    }
  }

  if (activation) return <CoachPasswordReset invite {...activation} />
  return (
    <main className="login-page">
      <div className="watermark">SIMKOLL</div>
      <section className="login-card">
        <Logo />
        <div className="login-copy">
          <p className="eyebrow">Välkommen</p>
          <h1>Hur känns<br />träningen idag?</h1>
          <p>Logga in med din profil för att checka in och följa din utveckling.</p>
        </div>
        <div className="login-mode-switch"><button type="button" className={mode === 'group' ? 'active' : ''} onClick={() => { setMode('group'); setError('') }}>Gruppkod</button><button type="button" className={mode === 'coach' ? 'active' : ''} onClick={() => { setMode('coach'); setError('') }}>Tränare</button></div>
        <form onSubmit={submit} className="code-form">
          {mode === 'coach' ? <>
            <label htmlFor="coach-email">E-post</label><input id="coach-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="namn@klubb.se" />
            {coachMode !== 'forgot' && <><label htmlFor="coach-password">Lösenord</label><input id="coach-password" type="password" autoComplete="current-password" required minLength="10" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minst 10 tecken" /></>}
            {coachMode === 'login' && <><label className="remember-login"><input type="checkbox" checked={rememberCoachEmail} onChange={(event) => setRememberCoachEmail(event.target.checked)} /> Kom ihåg e-post på den här enheten</label><label className="remember-login"><input type="checkbox" checked={rememberCoachSession} onChange={(event) => setRememberCoachSession(event.target.checked)} /> Håll mig inloggad på den här enheten</label></>}
            {(coachMode === 'bootstrap' || coachMode === 'register') && <><label htmlFor="coach-name">Namn</label><input id="coach-name" required value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="För- och efternamn" />{coachMode === 'bootstrap' && <><label htmlFor="bootstrap-token">Bootstrap-token</label><input id="bootstrap-token" type="password" required value={bootstrapToken} onChange={(event) => setBootstrapToken(event.target.value)} placeholder="Från Vercel" /></>}<CoachTerms acceptedCoachTerms={acceptedCoachTerms} setAcceptedCoachTerms={setAcceptedCoachTerms} /></>}
            <button className="primary-button login-submit" type="submit" disabled={loading}>{loading ? 'Arbetar…' : coachMode === 'bootstrap' ? 'Skapa superadmin' : coachMode === 'register' ? 'Skicka ansökan' : coachMode === 'forgot' ? 'Skicka återställningslänk' : 'Logga in som tränare'}</button>
            {coachMode === 'login' && <button type="button" className="text-button" onClick={() => { setCoachMode('forgot'); setPassword(''); setError(''); setInfo('') }}>Glömt lösenord?</button>}
            <button type="button" className="text-button" onClick={() => { setCoachMode((value) => value === 'login' ? 'register' : value === 'register' ? (bootstrapAvailable ? 'bootstrap' : 'login') : 'login'); setError(''); setInfo('') }}>{coachMode === 'login' ? 'Ansök om tränarkonto' : coachMode === 'register' && bootstrapAvailable ? 'Skapa första superadmin' : 'Tillbaka till tränarinloggning'}</button>
            {coachMode === 'login' && bootstrapAvailable && <button type="button" className="text-button" onClick={() => { setCoachMode('bootstrap'); setError(''); setInfo('') }}>Skapa första superadmin</button>}
          </> : <>
          <label htmlFor="code">Gruppkod</label>
          <div className={`code-field ${error ? 'has-error' : ''}`}>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength="4"
              placeholder="••••"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, ''))
                setError('')
              }}
              autoFocus
            />
            <button aria-label="Logga in" type="submit" disabled={loading}>{loading ? '…' : '→'}</button>
          </div>
          <label className="remember-login"><input type="checkbox" checked={rememberGroupCode} onChange={(event) => setRememberGroupCode(event.target.checked)} /> Kom ihåg gruppkoden på den här enheten</label>
          <p className="settings-note login-group-code-note">Du loggar fortfarande in separat med din personliga användare och PIN.</p>
          </>}
          {error && <span className="error-text">{error}</span>}
          {info && <span className="settings-saved">{info}</span>}
        </form>
        <p className="privacy-note"><span>●</span> Din profil och dina svar skyddas av klubbens rutiner</p>
      </section>
    </main>
  )
}

function Shell({ children, theme, screen, messageNotices, messagesOpen, code, role, profile, onFeedback, coachMode = false, onSwitchToCoach, assistantEnabled = true, talksEnabled, planningEnabled, onPlanning, onDiary, onStrengthProgram, onDrylandProgram, onCompetitions, onCommunity, onGoals, onTalk, onHelp, onLegal, onProfile, onLogout }) {
  const [assistantOpen, setAssistantOpen] = useState(false)
  const inbox = useSwimmerInbox({code,profile,screen,notices:messageNotices})
  const feedbackCount = useFeedbackCount(code, role === 'swimmer' && Boolean(profile), apiRequest, profile?.id)
  return (
    <main className={messagesOpen ? 'app-shell messages-open' : 'app-shell'}>
      {!messagesOpen && <SwimmerHeader inbox={inbox} brand={<ClubBrand assistantEnabled={assistantEnabled} onAssistant={assistantEnabled ? () => setAssistantOpen(true) : undefined} />} profile={profile} planningEnabled={planningEnabled} feedbackNotice={profile && <FeedbackBadge state={feedbackCount} />} actions={{ feedback: onFeedback, planning: onPlanning, diary: onDiary, strength: onStrengthProgram, dryland: onDrylandProgram, competitions: onCompetitions, community: onCommunity, goals: onGoals, help: onHelp, legal: onLegal }} onProfile={onProfile} onLogout={onLogout} />}
      {!messagesOpen && coachMode && <aside className="coach-swimmer-mode-banner"><span>Du använder din egen simmarvy{profile?.displayName ? ` · ${profile.displayName}` : ''}</span><button type="button" onClick={onSwitchToCoach}>Tillbaka till tränarvyn</button></aside>}
      {!messagesOpen && assistantOpen && <Assistant theme={theme} code={code} role={role} profile={profile} onClose={() => setAssistantOpen(false)} />}
      <SwimmerInbox.Provider value={inbox}>{children}</SwimmerInbox.Provider>
    </main>
  )
}

function StarProgress({ stars }) {
  const items = [['weeklyPlan', 'Veckan planerad'], ['crossGoals', 'Styrka och landträning'], ['swimGoal', 'Simmål satt'], ['monthlySwim', 'Månadens simmål']]
  return <div className="star-progress" aria-label="Dina stjärnor">{items.map(([key, label]) => <span key={key} className={stars[key] ? 'earned' : ''} title={`${label}: ${stars[key] ? 'klar' : 'inte klar ännu'}`}>{stars[key] ? '★' : '☆'}</span>)}</div>
}

function Home({ evaluationEnabled, legendsEnabled, legendsTarget, qualificationCard, meetCard, flightRecord, quizzes, onOpenQuiz, gamesEnabled, onOpenDiary, onPlanning, code, feedbackJumpRequest = 0, responses, responsesLoaded = false, profile, points, onPointsChange, notifications, onNotificationsRead, newDevelopmentGoals = [], training, workout, competitions, developmentTalks = [], onArcade, appFeedbackEnabled, starsEnabled, swimmerEffects, swimmerThemesEnabled, swimmerTheme, workoutLocked, workoutFollowUpDate, onWorkoutFollowUp, activeProfilesToday, activityDates, onCommunity, onCommunityChat, onGoals, onTalk, onStrengthProgram, onDrylandProgram, onCompetitions, onGame, onToggleSession, onTogglePlan, onStart, onOpenCheckinHistory }) {
  const bonusScope = useRef(null)
  useEffect(() => {
    bonusScope.current = {}
    return () => { bonusScope.current = null }
  }, [code, profile?.id])
  const tapEmblem = async requestId => {
    const scope = bonusScope.current
    if (!scope) throw new Error('Profilen har ändrats. Öppna nivåkortet igen.')
    const result = await apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'tap-emblem', requestId }) })
    if (bonusScope.current === scope) onPointsChange(current => current ? { ...current, ...result } : current)
    return result
  }
  const highlights = notifications.filter(isSwimmerHighlight)
  const openTrainerNotice = item => {
    if (!item.thread) onNotificationsRead([item.id])
    onCommunityChat(item.thread)
  }
  const [poll, refreshLegends, beta, invite] = useLegendsPreview(code, legendsEnabled, profile?.id, legendsTarget, onNotificationsRead)
  const avatarReader = useRef(null)
  const [duelOpen,openDuels] = useState(null)
  useEffect(()=>{
    if(legendsTarget?.duel)openDuels(legendsTarget)
  },[legendsTarget])
  const inbox = notifications.filter(item => !isSwimmerHighlight(item))
  if (invite.notice) inbox.unshift(invite.notice)
  const legends = Boolean(poll || beta)
  const [hero, setHero] = useState('today')
  const heroNavigation = useRef(null)
  const levelCard = profile && points?.current && <RewardCard key={`level-${profile.id}`} points={points} onCommunity={onCommunity}
    onEmblemTap={!profile.isTestProfile ? tapEmblem : undefined} featured />
  const backToGroup = <button type="button" className="hero-return" onClick={() => heroNavigation.current('today')}>Idag i gruppen</button>
  const pendingDevelopmentTalk = latestPendingDevelopmentTalk(developmentTalks)
  const todayResponses = responses.filter((response) => dateKey(responseDate(response)) === todayKey())
  const checkedIn = profile && todayResponses.some(item => item.profileId === profile.id)
  const todayResponseIds = todayResponses.map((response) => response.id).join('|')
  const knownMoodResponseIds = useRef(null)
  const [animatedMoodIds, setAnimatedMoodIds] = useState([])
  useEffect(() => {
    if (!responsesLoaded) return undefined
    const currentIds = todayResponseIds ? todayResponseIds.split('|') : []
    if (knownMoodResponseIds.current === null) {
      knownMoodResponseIds.current = new Set(currentIds)
      return undefined
    }
    const knownIds = knownMoodResponseIds.current
    const newIds = currentIds.filter((id) => !knownIds.has(id))
    knownMoodResponseIds.current = new Set(currentIds)
    if (!newIds.length) return undefined
    setAnimatedMoodIds(newIds)
    const timer = window.setTimeout(() => setAnimatedMoodIds([]), 700)
    return () => window.clearTimeout(timer)
  }, [responsesLoaded, todayResponseIds])
  const { followUp, raceFollowUp } = checkinFollowUp(profile ? todayResponses.filter((item) => item.profileId === profile.id) : [], todayKey())
  // Daily activity is stored as a Stockholm calendar date on the server.
  // Use it as the source of truth for streaks, while merging in responses
  // already present in the UI so a just-submitted check-in is shown instantly.
  const streak = activityDates == null ? 0 : personalActivityStreak(activityDates, responses, profile?.id, stockholmActivityDay())
  const groupFeeling = todayResponses.length ? todayResponses.reduce((sum, response) => sum + response.feeling, 0) / todayResponses.length : 0
  const energized = todayResponses.length >= 3 && groupFeeling >= 4
  const today = todayKey()
  const nextCompetition = (competitions || []).filter((item) => (item.endDate || item.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const daysToCompetition = nextCompetition ? Math.max(0, Math.ceil((new Date(`${nextCompetition.startDate}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000)) : null
  const contextClass = swimmerEffects && daysToCompetition != null ? (daysToCompetition === 0 ? 'race-day' : daysToCompetition <= 3 ? 'race-near' : 'race-coming') : swimmerEffects && (Array.isArray(workout) ? workout[0] : workout)?.focus === 'fart' ? 'speed-focus' : ''
  const themeClass = swimmerThemesEnabled && swimmerTheme !== 'none' ? ` theme-${swimmerTheme}` : ''
  const winterActive = swimmerThemesEnabled && swimmerTheme === 'snow'
  const christmasActive = swimmerThemesEnabled && swimmerTheme === 'christmas'
  const nextCompetitionLogo = profile && showCompetitionLogoThisWeek(nextCompetition, today)
  const raceDayActive = swimmerEffects && daysToCompetition === 0
  const raceBadge = profile && raceDayActive && <div className="race-day-badge"><span className="race-flag race-flag-left" aria-hidden="true">🏁</span> RACE DAY <span className="race-flag race-flag-right" aria-hidden="true">🏁</span></div>
  const stars = currentStarState(training)
  useEffect(() => { if (profile) apiRequest('/api/points', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sync-stars', stars, weekStart: stars.weekStart, goalKey: stars.goalKey, month: stars.month }) }).catch(() => {}) }, [code, profile?.id, stars.weeklyPlan, stars.crossGoals, stars.swimGoal, stars.monthlySwim, stars.weekStart, stars.goalKey, stars.month])
  return (
    <div className={`page-content home${raceDayActive ? ' race-day-page' : ''}${themeClass}`}>
      <ImportantShortcut onOpen={onCommunityChat} />
      {evaluationEnabled && <EvaluationInvite key={profile.id} code={code} />}
      <SwimmerHeroCarousel navigation={heroNavigation} onSelect={setHero} labels={heroTitles}
        regionLabel="Gruppen och din profil" className="home-hero-carousel">
      {legends && <section key="legends" className="hero-side hero-side-legends">
        {beta ? <LegendsBeta key={profile.id} profileId={profile.id} code={code} refresh={refreshLegends} active={hero==='legends'}
          avatarReader={avatarReader} duelCount={invite.duelCount} duelOpen={duelOpen?.profileId===profile.id?duelOpen:null} /> :
          <header><strong>Swim Legends</strong>{backToGroup}</header>}
        {poll && <LegendsVote compact={beta} invite={invite} key={poll.revision} preview={poll} code={code} refresh={refreshLegends} active={hero === 'legends'} />}
      </section>}
      <section key="today" className={`mood-hero ${energized ? 'energized' : ''} ${contextClass}${themeClass}`}>
        {swimmerThemesEnabled && swimmerTheme === 'halloween' && <div className="halloween-decor" aria-hidden="true"><span className="halloween-web">🕸️</span><span className="halloween-spider">🕷️</span><span className="halloween-pumpkin pumpkin-left">🎃</span><span className="halloween-pumpkin pumpkin-right">🎃</span></div>}
        {winterActive && <WinterHeroDecor animate={swimmerEffects} />}
        <div className={`mood-hero-heading${nextCompetitionLogo ? ' has-competition-logo' : ''}`}>
          <div>
            <p className="eyebrow light">Idag i gruppen</p>
            <h1>Så här känns det</h1>
            {profile && <div className="mood-context-slot" aria-hidden={!nextCompetition || undefined}>
              {nextCompetition && <p className="mood-context">Nästa tävling: {nextCompetition.title} · {daysToCompetition === 0 ? 'idag' : `${daysToCompetition} ${daysToCompetition === 1 ? 'dag' : 'dagar'} kvar`}</p>}
            </div>}
          </div>
          {nextCompetitionLogo && <div className="mood-competition-side">
            <SavedCompetitionLogo key={profile.id} competition={nextCompetition} code={code} request={apiRequest} decorative />
            {raceBadge}
          </div>}
        </div>
        {!nextCompetitionLogo && raceBadge}
        <div className="emoji-cloud" aria-label={`${todayResponses.length} svar idag`} tabIndex={todayResponses.length > 14 ? 0 : undefined}>
          {todayResponses.length ? todayResponses.map((response, index) => (
            <span className={`${response.feeling === 5 ? 'top-mood' : response.feeling === 4 ? 'good-mood' : ''}${animatedMoodIds.includes(response.id) ? ' new-response' : ''}`} key={response.id} style={{ '--delay': `${index * 40}ms` }}>
              {FEELINGS.find((item) => item.value === response.feeling)?.emoji}
            </span>
          )) : <p>Inga svar ännu – bli först!</p>}
        </div>
        <div className="response-count"><span><strong>{todayResponses.length}</strong> svar idag</span>{profile && <span className="active-count"><strong>{activeProfilesToday}</strong> {activeProfilesToday===1 ? 'profil' : 'profiler'} inne idag</span>}</div>
        {profile && <div className="mood-footer">
          {starsEnabled && <StarProgress stars={stars} />}
          {streak > 0 && <div className={`streak-chip streak-cycle-${Math.floor((streak - 1) / 10) % 3} ${streak % 10 === 1 ? 'streak-static' : ''}`} style={{ '--streak-size': `${Math.min(1.8, 1 + ((streak - 1) % 10) * 0.07)}rem` }} title="Dagar i rad med registrerad aktivitet på din egen simmarprofil"><span className="streak-flame" aria-hidden="true">🔥</span><strong>{streak}</strong> {streak === 1 ? 'dag' : 'dagar'} i rad</div>}
        </div>}
        {christmasActive && <ChristmasHeroDecor animate={swimmerEffects} />}
        {swimmerThemesEnabled && <SeasonalBanner theme={swimmerTheme} animate={swimmerEffects} />}
      </section>
      {levelCard && <section key="level" className="hero-side hero-side-level">
        {backToGroup}
        {levelCard}
      </section>}
      </SwimmerHeroCarousel>
      <MessageShortcut onOpen={onCommunityChat} />
      {profile && <SwimmerHeroCarousel shortLabels={{ previous:'Historik', today:'Idag', times:'Mina tider' }}
        labels={{ previous:'Tidigare dagar', today:'Idag', times:'Registrera en tid' }} regionLabel="Incheckning och tider" className="home-actions-carousel">
        <section key="previous" className="start-card">
          <div><p className="eyebrow">Incheckning</p><h2>Tidigare dagar</h2><p>Välj en dag för att korrigera eller komplettera en äldre incheckning.</p></div>
          <div className="start-card-actions">
            <button type="button" className="primary-button" onClick={onOpenCheckinHistory}>Visa tidigare dagar →</button>
          </div>
        </section>
        <StartCard key="today" profile={profile} onStart={onStart} followUp={followUp} raceFollowUp={raceFollowUp} />
        <section key="times" className="start-card">
          <div><p className="eyebrow">Mina tider</p><h2>Registrera en tid</h2><p>Spara en träningstid, ett testlopp eller ett tävlingsresultat.</p></div>
          <div className="start-card-actions">
            <button type="button" className="primary-button" onClick={() => onOpenDiary('training')}>Registrera tid →</button>
          </div>
        </section>
      </SwimmerHeroCarousel>}
      {beta && invite.duelCount>0 && <button type="button" className="legends-duel-notice" onClick={()=>openDuels({profileId:profile.id,duel:true})}>
        <b>{invite.duelCount}</b><span><small>Swim Legends</small>Kompisdueller · {invite.duelCount===1?'Ny händelse':'Nya händelser'}</span><strong>Öppna →</strong>
      </button>}
      {invite.invited && <LegendsInviteCard onOpen={invite.show} answered={Boolean(poll.choice)} />}
      {invite.thanked && <p className="legends-thanks" role="status">Tack för din röst om Swim Legends!
        <button type="button" className="text-button" onClick={invite.show}>Visa mitt svar</button>
      </p>}
      {checkedIn && <DailyProgressCard responses={responses.filter(item => item.profileId === profile.id)} />}
      {profile && <SwimmerHighlights items={highlights} onDismiss={onNotificationsRead} onGame={onGame} />}
      {profile && points?.recentRewards?.length > 0 && <RewardCelebration rewards={points.recentRewards} />}

      {profile && pendingDevelopmentTalk && <DevelopmentTalkCard talk={pendingDevelopmentTalk} onOpen={onTalk} />}
      {quizzes}
      {meetCard}
      {qualificationCard}
      {profile && <WorkoutCard workout={workout} locked={workoutLocked} followUpDate={workoutFollowUpDate} onFollowUp={onWorkoutFollowUp} />}
      {flightRecord}
      {profile && newDevelopmentGoals.length > 0 && <NewDevelopmentGoalCard goals={newDevelopmentGoals} onOpen={onGoals} />}
      {profile && <CompetitionSignupCard competitions={competitions} onOpen={onCompetitions} />}
      {profile && training?.assignments?.some((assignment) => assignment.program?.type === 'strength') && <StrengthProgramCard training={training} onOpen={onStrengthProgram || onGoals} />}
      {profile && training?.assignments?.some((assignment) => assignment.program?.type === 'dryland') && <StrengthProgramCard programType="dryland" training={training} onOpen={onDrylandProgram || onGoals} />}
      {profile && <NotificationCard notifications={inbox} onRead={invite.read} onLegends={invite.show} onOpenTrainer={openTrainerNotice} onOpenQuiz={onOpenQuiz} onCommunity={onCommunity} onGoals={onGoals} />}
      {profile && <PushNotificationControl code={code} compact />}
      {profile && <WeeklySwimCard key={profile.id} code={code} training={training} showStars={starsEnabled} halloween={swimmerThemesEnabled && swimmerTheme === 'halloween'} winter={winterActive} onOpen={onGoals} onPlanning={onPlanning} onToggle={onToggleSession} onPlan={onTogglePlan} avatarReader={avatarReader} />}
      {gamesEnabled && <ArcadeShortcut onOpen={onArcade} />}
      {profile && <FeedbackSection jumpRequest={feedbackJumpRequest}>
        {appFeedbackEnabled && <AppFeedbackCard code={code} />}
        <FeedbackInbox key={profile.id} code={code} />
      </FeedbackSection>}
      {!profile && <StartCard profile={profile} onStart={onStart} followUp={followUp} raceFollowUp={raceFollowUp} />}
    </div>
  )
}

function StrengthProgramCard({ training, onOpen, programType = 'strength' }) {
  const kind = programKind(programType)
  const assignment = training?.assignments?.find((item) => item.program?.type === programType)
  if (!assignment) return null
  return <section className="strength-program-card swimmer-program-shortcut"><span className="swimmer-program-shortcut-icon" aria-hidden="true">{kind.icon}</span><div><p className="swimmer-program-shortcut-type">{kind.title}</p><h3>{assignment.program.title}</h3></div><button type="button" className="primary-button" aria-label={`Öppna ${kind.name}: ${assignment.program.title}`} onClick={onOpen}>Öppna →</button></section>
}

// Keep the selected card by name when a preview arrives after the first render.
const heroTitles = { legends:'Swim Legends', today:'Idag i gruppen', level:'Din nivå' }

// Both home carousels use native pan and scroll snap. Preserve selection by key during polls.
function SwimmerHeroCarousel({ children, labels, regionLabel, className, shortLabels, navigation, onSelect }) {
  const track = useRef(null)
  const drag = useRef(null)
  const [active, setActive] = useState('today')
  const activeKey = useRef('today')
  const step = useRef(0)
  const slides = []
  React.Children.forEach(children, slide => { if (slide) slides.push(slide) })
  const keys = slides.map(slide => slide.key)
  const enabled = keys.length > 1

  function select(index) {
    const key = keys[index]
    if (key && key !== activeKey.current) {
      activeKey.current = key
      setActive(key)
      onSelect?.(key)
    }
  }

  function goTo(index, smooth = true) {
    const element = track.current
    const slide = element?.children[index]
    if (!slide) return
    const left = slide.offsetLeft
    const animate = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (Math.abs(element.scrollLeft - left) <= 1) return select(index)
    element.scrollTo({ left, behavior: animate ? 'smooth' : 'instant' })
    // During a smooth scroll, let onScroll update the selection as the cards pass.
    if (!animate) select(index)
  }

  React.useImperativeHandle(navigation, () => key => goTo(keys.indexOf(key)))

  useLayoutEffect(() => {
    const element = track.current
    let width
    function align() {
      if (width === element.clientWidth) return
      width = element.clientWidth
      step.current = element.children[1]?.offsetLeft ?? 0
      const index = keys.indexOf(activeKey.current)
      goTo(index < 0 ? keys.indexOf('today') : index, false)
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(element)
    const stop = enabled && watchCarouselEnd(element, () => {
      if (step.current && !drag.current?.moving) {
        goTo(nearestCard(element.scrollLeft, step.current, keys.length), false)
      }
    })
    return () => {
      observer.disconnect()
      if (stop) stop()
    }
  }, [JSON.stringify(keys)])

  function onScroll(event) {
    if (!step.current || drag.current?.moving) return
    select(nearestCard(event.currentTarget.scrollLeft, step.current, keys.length))
  }

  // Touch and trackpad gestures are native. Only a mouse needs drag handling.
  function startDrag(event) {
    const element = event.currentTarget
    if (!enabled || event.pointerType !== 'mouse' || event.button !== 0 || !element.contains(event.target) ||
        event.target.closest('dialog, input, textarea, select, [contenteditable]')) return
    drag.current = { id:event.pointerId, x:event.clientX, y:event.clientY, left:element.scrollLeft, index:keys.indexOf(activeKey.current) }
  }
  function moveDrag(event) {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const element = event.currentTarget
    if (!start.moving) {
      if (!(event.buttons & 1) || Math.abs(event.clientY - start.y) > 8) { drag.current = null; return }
      if (Math.abs(dx) < 6) return
      element.setPointerCapture(event.pointerId)
      element.dataset.dragging = 'true'
      start.moving = true
    }
    element.scrollLeft = start.left - dx
  }
  function endDrag(event) {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    drag.current = null
    if (!start.moving) return
    delete event.currentTarget.dataset.dragging
    const dx = start.x - event.clientX
    const direction = event.type === 'pointerup' && Math.abs(dx) >= 40 ? Math.sign(dx) : 0
    goTo(Math.max(0, Math.min(slides.length - 1, start.index + direction)))
  }

  return <div className={'swimmer-hero-carousel ' + className} role="region" aria-label={regionLabel} aria-roledescription="karusell">
    <div className="swimmer-hero-track" ref={track} tabIndex={enabled ? 0 : -1}
      aria-keyshortcuts={enabled ? 'ArrowLeft ArrowRight' : undefined}
      onScroll={onScroll} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
      onKeyDown={event => {
        if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
        event.preventDefault()
        goTo(keys.indexOf(activeKey.current) + (event.key === 'ArrowRight' ? 1 : -1))
      }}>
      {keys.map((key, index) => <div key={key} className="swimmer-hero-slide" role="group"
        aria-roledescription="kort" aria-label={`${index + 1} av ${slides.length}: ${labels[key]}`} inert={active !== key}>
        {slides[index]}
      </div>)}
    </div>
    {shortLabels && enabled && <div className="slide-choices">
      {keys.map((key, index) => <button type="button" key={key} aria-pressed={active === key} onClick={() => goTo(index)}>
        {shortLabels[key] || labels[key]}
      </button>)}
    </div>}
    <span className="sr-only" aria-live="polite">{labels[active]}</span>
  </div>
}

function CompetitionSignupCard({ competitions = [], onOpen }) {
  const open = competitions.filter((item) => item.entriesOpen && (item.endDate || item.startDate) >= todayKey()).sort((a, b) => a.startDate.localeCompare(b.startDate))
  if (!open.length) return null
  return <section className="competition-signup-card"><div><p className="eyebrow">Ny tävlingsplanering</p><h2>Välj dina grenar 🏊</h2><p>{open.length === 1 ? open[0].title : `${open.length} tävlingar`} är öppna för anmälan.</p></div><button type="button" className="primary-button" onClick={onOpen}>Öppna anmälan →</button></section>
}

function NewDevelopmentGoalCard({ goals, onOpen }) {
  const latest = goals[0]
  return <section className="competition-signup-card new-development-goal-card">
    <div><p className="eyebrow">Nytt från tränarna</p><h2>{goals.length === 1 ? 'Ett nytt utvecklingsmål 🎯' : `${goals.length} nya utvecklingsmål 🎯`}</h2><p>{goals.length === 1 ? latest.title : 'Tränarna har lagt till mål för dig.'} Läs målet och svara gärna med dina tankar.</p></div>
    <button type="button" className="primary-button" onClick={onOpen}>Visa mina mål →</button>
  </section>
}

function DevelopmentTalkCard({ talk, onOpen }) {
  const meetingDate = talk.meetingDate
    ? new Date(`${talk.meetingDate}T12:00:00`).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })
    : null
  const prepared = talk.status === 'prepared'
  return <section className="competition-signup-card development-talk-home-card">
    <div><p className="eyebrow">Från tränarna</p><h2>Utvecklingssamtal 🤝</h2><p>{prepared ? 'Dina svar är redo inför samtalet.' : 'Förbered dig inför ett samtal med tränaren.'}{meetingDate && <> <span className="development-talk-date">{meetingDate}</span></>}</p></div>
    <button type="button" className="primary-button" onClick={() => onOpen(talk.id)}>{prepared ? 'Visa mina svar' : 'Förbered samtalet'} →</button>
  </section>
}

function DailyProgressCard({ responses }) {
  const todayResponse = latestCheckinForDay(responses, todayKey())
  const todayDone = Boolean(todayResponse)
  const status = checkinStatus(todayResponse)
  return <section className="daily-progress-card"><div><p className="eyebrow">Din status idag</p><h2>{todayDone ? 'Du är incheckad ✓' : 'Hur är läget?'}</h2><small>{todayDone ? `Senaste status: ${status || 'svar registrerat'}` : 'En snabb check-in hjälper dig och tränaren.'}</small></div></section>
}

function NotificationCard({ notifications: unread, onRead, onLegends, onOpenTrainer, onOpenQuiz, onCommunity, onGoals }) {
  if (!unread.length) return null
  const open = item => {
    if (item.type === 'message') { onOpenTrainer(item); return }
    if (item.type === 'legends') { onLegends(); return }
    if (item.type === 'quiz') { onOpenQuiz(item.quizId, item.reminderId); return }
    onRead([item.id])
    if (item.type === 'goal') onGoals()
    else if (item.type !== 'artifact') onCommunity()
  }
  return <section className="notification-card"><div className="notification-heading"><div><p className="eyebrow">Nytt för dig</p><h2>Du har fått något</h2></div><span>{unread.length}</span></div><div className="notification-list">{unread.slice(0, 4).map((item) => <article key={item.id}><span className="notification-icon">{item.icon}</span><button className="notification-content" onClick={() => open(item)}><strong>{item.title}</strong><p>{item.text}</p><small>{formatFeedDate(item.createdAt)} · {item.type === 'quiz' ? 'Öppna quiz' : 'Visa'} →</small></button><button className="notification-dismiss" aria-label="Markera som läst" onClick={() => onRead([item.id])}>×</button></article>)}</div>{unread.length > 4 && <button className="notification-more" onClick={() => onRead(unread.map(item => item.id))}>Markera alla som lästa</button>}</section>
}

function StartCard({ profile, onStart, followUp = false, raceFollowUp = false }) {
  const followUpTitle = raceFollowUp ? 'Hur gick simtävlingen?' : 'Hur gick träningen?'
  return <section className="start-card"><div className="start-card-copy"><p className="eyebrow">{profile ? `${profile.emoji} ${profile.displayName}` : 'Din tur'}</p><h2>{followUp || raceFollowUp ? followUpTitle : 'Hur är läget?'}</h2><p>{raceFollowUp ? 'Berätta kort hur tävlingen gick.' : followUp ? 'Berätta kort hur passet kändes efteråt.' : 'Det tar mindre än 20 sekunder.'}</p></div><div className="start-card-actions"><button type="button" className="primary-button" onClick={onStart}>{followUp || raceFollowUp ? 'Svara efteråt' : 'Checka in'} <span>→</span></button></div></section>
}

function DevelopmentTalkSwimmer({ code, talkId = null, moduleEnabled, onBack }) {
  const [talks, setTalks] = useState([]); const [talk, setTalk] = useState(null); const [step, setStep] = useState(0); const [saving, setSaving] = useState(false); const [status, setStatus] = useState(''); const [answersDirty, setAnswersDirty] = useState(false)
  const savingRef = useRef(false)
  const [access, setAccess] = useState(null)
  useEffect(() => {
    const request = new AbortController()
    setAccess(null)
    setStatus('')
    apiRequest('/api/goals?talks=true', code, { signal: request.signal }).then(data => {
      if (request.signal.aborted) return
      const nextTalks = data.talks ?? []
      const nextTalk = talkId ? nextTalks.find(item => item.id === talkId)
        : latestActiveDevelopmentTalk(nextTalks) ?? nextTalks[0]
      setTalks(nextTalks)
      setTalk(nextTalk ?? null)
      setAccess(data.globalEnabled !== false)
      const savedStep = Number(nextTalk?.swimmerAnswers?.__step || 0)
      setStep(Math.max(0, Math.min(TALK_STEPS.length - 1, savedStep)))
      if (talkId && !nextTalk) setStatus('Samtalet finns inte i din profil.')
    }).catch(error => { if (!request.signal.aborted) setStatus(error.message) })
    return () => request.abort()
  }, [code, talkId])
  const canEdit = moduleEnabled && access === true && (!talkId || talk) && talk?.enabled !== false && talk?.status !== 'completed'
  const unseenTalk = canEdit && talk?.enabled && !talk.swimmerSeenAt ? talk.id : null
  useEffect(() => {
    if (!unseenTalk) return
    apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark-talk-viewed', id: unseenTalk }) }).catch(() => {})
  }, [code, unseenTalk])
  if (!canEdit) return <div className="talk-page">
    <button className="back-button" onClick={onBack}>← Tillbaka</button>
    <section className="talk-content">
      {status && <p role="status">{status}</p>}
      {access === null ? !status && <p role="status">Hämtar utvecklingssamtalet…</p>
        : <SwimmerTalkHistory talks={talks} initialTalkId={talk?.id} readOnly />}
    </section>
  </div>
  const answers = Object.fromEntries(Object.entries(talk?.swimmerAnswers || {}).filter(([key]) => key !== '__step'))
  const preparedSent = talk?.status === 'prepared' && !answersDirty
  const update = (key, value) => { setAnswersDirty(true); setStatus(''); setTalk((current) => ({ ...(current || { swimmerAnswers: {} }), swimmerAnswers: { ...(current?.swimmerAnswers || {}), [key]: value } })) }
  const save = async (nextStatus = 'draft', leaveAfter = false, stepToSave = step) => { if (savingRef.current) return; savingRef.current = true; setSaving(true); setStatus(''); try { const data = await apiRequest('/api/goals', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save-talk', id: talk?.id, expectedUpdatedAt: talk?.updatedAt, swimmerAnswers: { ...answers, __step: stepToSave }, status: nextStatus }) }); setTalk(data.talk); setTalks((current) => [data.talk, ...current.filter((item) => item.id !== data.talk.id)]); setAnswersDirty(false); setStatus(nextStatus === 'prepared' || leaveAfter ? '' : 'Sparat – du kan fortsätta senare.'); if (leaveAfter) onBack(); else if (nextStatus === 'prepared') window.setTimeout(onBack, 900) } catch (error) { setStatus(error.message) } finally { savingRef.current = false; setSaving(false) } }
  const current = TALK_STEPS[step]
  return <div className="talk-page"><button className="back-button" onClick={onBack}>← Tillbaka</button><section className="talk-content"><p className="eyebrow">Din utveckling</p><h1>Utvecklingssamtal</h1><p className="talk-intro">En kort förberedelse inför vårt samtal. Det finns inget rätt eller fel svar.</p><div className="talk-progress"><span>{step + 1} av {TALK_STEPS.length} delar</span><i><b style={{ width: `${((step + 1) / TALK_STEPS.length) * 100}%` }} /></i></div><section className="talk-card"><h2>{current[0]} {current[1]}</h2>{current[2].map(([key, label]) => <label key={key}>{label}<textarea value={answers[key] || ''} maxLength={1000} placeholder="Skriv några rader…" onChange={(event) => update(key, event.target.value)} /></label>)}<div className="talk-actions"><button className="secondary-button" disabled={!step || saving} onClick={() => setStep((value) => value - 1)}>← Föregående</button>{step < TALK_STEPS.length - 1 ? <button className="primary-button" onClick={() => { setStep((value) => value + 1); save('draft', false, step + 1) }} disabled={saving}>{saving ? 'Sparar…' : 'Nästa →'}</button> : <button className={`primary-button talk-submit-button${preparedSent ? ' is-confirmed' : ''}`} onClick={() => save('prepared')} disabled={saving || preparedSent}>{saving ? <><span className="talk-button-spinner" aria-hidden="true" /> Skickar till tränarna…</> : preparedSent ? '✓ Redo för samtalet – skickat' : 'Redo för samtalet 🙌'}</button>}</div><button className="talk-pause-button" type="button" disabled={saving} onClick={() => save('draft', true)}>{saving ? 'Sparar utkast…' : 'Spara och fortsätt senare'}</button>{preparedSent && <div className="talk-ready-confirmation" role="status" aria-live="polite"><span className="talk-ready-check" aria-hidden="true">✓</span><span><strong>Klart – tränarna har fått dina svar</strong><small>Dina förberedelser är sparade inför samtalet.</small></span></div>}{status && <small className="talk-status" role="status">{status}</small>}</section><details className="talk-history"><summary>Tidigare samtal ({talks.length})</summary>{talks.map((item) => <p key={item.id}>{item.meetingDate} · {item.status === 'completed' ? 'Genomfört' : 'Förbereds'}</p>)}</details></section></div>
}

function currentSeasonGoal(training) {
  const today = todayKey()
  return training?.seasonGoals?.find((goal) => goal.active && goal.startDate <= today && goal.endDate >= today) || training?.seasonGoals?.find((goal) => goal.active)
}

function WeekEnergy({ notice }) {
  const {pending,checked,duplicate,receipt,balance,failed}=notice
  if(pending)return <div className="week-energy">Uppdaterar energin i Swim Legends…</div>
  if(failed)return <div className="week-energy">Kunde inte hämta energin från Swim Legends.</div>
  const reason=duplicate?'Passet var redan registrerat.':receipt?.rest?'Det är vilovecka.':
    !receipt?.target?'Du har inget veckomål för den här aktiviteten.':
    receipt.done>receipt.target?'Du har redan nått veckomålet.':''
  return <div className="week-energy">
    {checked && (receipt || duplicate) && <b><span aria-hidden="true">⚡</span> {receipt?.energy>0?'+'+receipt.energy+' energi':'Ingen ny energi'}</b>}
    <span>{balance==null?'Saldot är tillfälligt otillgängligt.':`Swim Legends · ${balance} energi nu`}</span>
    {checked && !receipt && !duplicate ? <span>Passets energi kunde inte hämtas.</span>
      : checked && !receipt?.energy && reason && <span>{reason}</span>}
  </div>
}

function WeeklySwimCard({ code, training, showStars, halloween, winter, onOpen, onPlanning, onToggle, onPlan, avatarReader }) {
  const [saving, setSaving] = useState(() => new Set())
  const savingRef = useRef(new Set())
  const planDesiredRef = useRef(new Map())
  const planWorkersRef = useRef(new Set())
  const [cheer, setCheer] = useState('')
  const [energyNotice,setEnergyNotice] = useState(null)
  const dismiss = () => { setCheer(''); setEnergyNotice(null) }
  const [planWeek, setPlanWeek] = useState(0)
  const [sessionEdits,setSessionEdits]=useState(()=>new Map())
  const localSessions=pendingWeeklySessions(training?.sessions,sessionEdits)
  const [localPlans, setLocalPlans] = useState(() => training?.plannedSessions || [])
  useEffect(() => { setLocalPlans(training?.plannedSessions || []) }, [training?.plannedSessions])
  const goal = currentSeasonGoal(training)
  const completed = currentWeekSwims({ sessions: localSessions })
  const today = todayKey(), start = planningMonday(today)
  const personalStart = planningAddDays(start, planWeek * 7)
  const weeklySessions = localSessions.filter(item => item.date >= start && item.date <= today)
  const crossGoal = training?.crossGoals?.find((item) => item.startDate <= today && (!item.endDate || item.endDate >= today))
  const typeProgress = {
    strength: { completed: weeklySessions.filter((item) => item.type === 'strength').length, target: crossGoal?.strengthTarget || 0 },
    dryland: { completed: weeklySessions.filter((item) => item.type === 'dryland').length, target: crossGoal?.drylandTarget || 0 },
  }
  const stars = currentStarState(training)
  const setSavingKey = (key, active) => {
    if (active) savingRef.current.add(key)
    else savingRef.current.delete(key)
    setSaving((current) => { const next = new Set(current); active ? next.add(key) : next.delete(key); return next })
  }
  const toggle = async (date, slot, checked) => {
    const key = `${date}-${slot}`
    if (savingRef.current.has(key)) return
    dismiss()
    setSessionEdits(current=>new Map(current).set(key,{date,slot,completed:checked}))
    setSavingKey(key, true)
    try {
      const result = await onToggle(date, slot, checked, async saved => {
        setCheer(checked ? 'Passet är registrerat! ✓' : 'Passet är avmarkerat.')
        const reader=avatarReader.current
        if(!reader)return
        const pending={key,pending:true}
        setEnergyNotice(pending)
        const update=await reader.afterSession(saved.addedSessionId).catch(()=>({failed:true}))
        // A later click or a dismissed receipt wins over a slow read.
        setEnergyNotice(current=>current!==pending?current:update?{
          ...update,key,checked,duplicate:checked&&saved.addedSessionId===null,
        }:null)
      })
      if(result?.message)setCheer(result.message)
    } catch (error) {
      window.alert(error.message)
    } finally { setSessionEdits(current=>{const next=new Map(current);next.delete(key);return next});setSavingKey(key, false) }
  }
  const togglePlan = async (date, slot) => {
    dismiss()
    const key = `plan-${date}-${slot}`
    const matches = item => item.date === date && item.slot === slot
    const previousItem = localPlans.find(matches)
    const planned = planDesiredRef.current.has(key) ? planDesiredRef.current.get(key) : Boolean(previousItem)
    const nextValue = !planned
    planDesiredRef.current.set(key, nextValue)
    setLocalPlans(current => {
      const remaining = current.filter(item => !matches(item))
      return nextValue ? [...remaining, { date, slot, weekStart: planningMonday(date) }] : remaining
    })
    if (planWorkersRef.current.has(key)) return
    planWorkersRef.current.add(key)
    setSavingKey(key, true)
    let lastResult = null
    let lastError = null
    let finalValue = nextValue
    try {
      while (planDesiredRef.current.has(key)) {
        const desired = planDesiredRef.current.get(key)
        planDesiredRef.current.delete(key)
        finalValue = desired
        try {
          lastResult = await onPlan(date, slot, desired)
          lastError = null
        } catch (error) {
          lastError = error
          if (!planDesiredRef.current.has(key)) break
        }
      }
      if (lastError) {
        setLocalPlans(current => {
          const remaining = current.filter(item => !matches(item))
          return previousItem ? [...remaining, previousItem] : remaining
        })
        window.alert(lastError.message)
      } else {
        setCheer(lastResult?.message || (finalValue ? 'Passet är planerat! 🗓️' : 'Planeringen är uppdaterad.'))
      }
    } finally {
      planWorkersRef.current.delete(key)
      setSavingKey(key, false)
    }
  }
  const savingPlan = [...saving].some((key) => key.startsWith('plan-'))
  const savingTraining = [...saving].some((key) => !key.startsWith('plan-'))
  return <section className="weekly-training-card training-overview" aria-label="Min träning den här veckan">
    <header className="schedule-heading">
      <div>
        <p className="eyebrow">Den här veckan</p>
        <h2>Min träning</h2>
      </div>
      {winter && <WinterTrainingBuddy />}
      {halloween && <span className="weekly-halloween-spider" aria-hidden="true">🕷️</span>}
      <button className="training-link" type="button" onClick={onOpen}>Mina mål →</button>
    </header>
    <div className="training-progress">
      <div className="training-goals">
        <MiniGoal label="Simning" completed={completed} target={goal?.target} onOpen={onOpen} />
        {typeProgress.strength.target > 0 && <MiniGoal label="Styrka" {...typeProgress.strength} />}
        {typeProgress.dryland.target > 0 && <MiniGoal label="Landträning" {...typeProgress.dryland} />}
      </div>
      <WeeklyTrainingVolume sessions={weeklySessions} />
      {showStars && <TrainingStars stars={stars} />}
    </div>
    <SwimmerWeekPlanner today={today} sessions={localSessions} plans={localPlans} saving={saving}
      onToggle={toggle} onPlan={togglePlan} onPlanning={onPlanning} energyNotice={energyNotice}
      onWeekChange={offset => { setPlanWeek(offset); dismiss() }} />
    <div className="week-save-status" role="status" aria-live="polite" aria-atomic="true">
      {!energyNotice && (savingPlan || savingTraining) ? <>{savingPlan && savingTraining ? 'Sparar planering och genomförd träning…' : savingPlan ? 'Sparar din planering…' : 'Sparar genomförd träning…'}</>
        : cheer ? <><div><strong>{cheer}</strong>{energyNotice && <WeekEnergy notice={energyNotice} />}</div><button type="button" aria-label="Dölj bekräftelsen" onClick={dismiss}>×</button></> : null}
    </div>
    <PersonalTrainingPlanner weeklyView code={code} start={personalStart} end={planningAddDays(personalStart, 6)} />
  </section>
}

function MiniGoal({ label, completed, target, onOpen }) {
  const percentage = target ? Math.round((completed / target) * 100) : 0
  return <div className="training-goal">
    <div><strong>{label}</strong><b>{completed} {target ? `av ${target}` : 'simpass'}</b></div>
    {target ? <>
      <div className="training-track" aria-hidden="true"><i style={{ width: `${Math.min(100, percentage)}%` }} /></div>
      <small>{completed >= target ? '✓ Målet nått' : `${target - completed} pass kvar`} · {percentage} %</small>
    </> : <button className="training-link" type="button" onClick={onOpen}>Sätt ett simmål →</button>}
  </div>
}

function TrainingStars({ stars }) {
  const habits = [
    [stars.weeklyPlan, 'Planera träning på minst tre dagar den här veckan.'],
    [stars.crossGoals, 'Ha mål för både styrka och landträning.'],
    [stars.swimGoal, 'Sätt ett mål för antal simpass per vecka.'],
    [stars.monthlySwim, 'Nå ditt sammanlagda simmål för de fyra senaste avslutade veckorna.'],
  ]
  return <details className="training-stars">
    <summary>
      <StarProgress stars={stars} />
      <span>Vad ger stjärnorna?</span>
      {stars.fourWeeksExpected > 0 && <small>Simmål senaste 4 veckorna · {stars.fourWeeksCompleted} av {stars.fourWeeksExpected} · {stars.fourWeeksPercentage} %</small>}
      <span className="training-chevron" aria-hidden="true" />
    </summary>
    <ul>{habits.map(([earned, title]) => <li key={title}>
      <span aria-hidden="true" className={earned ? 'earned' : ''}>{earned ? '★' : '☆'}</span>
      <span><span className="sr-only">{earned ? 'Klar' : 'Kvar'}. </span>{title}</span>
    </li>)}</ul>
  </details>
}

function RewardCard({ points, onCommunity, featured = false, onEmblemTap }) {
  if (!points?.current) return null
  return <>{!featured && points.recentRewards?.length > 0 && <RewardCelebration rewards={points.recentRewards} />}<RewardLevelCard points={points} onCommunity={onCommunity} featured={featured} onEmblemTap={onEmblemTap} /></>
}

function RewardCelebration({ rewards }) {
  const storageKey = 'simkoll-rewards-seen'
  const [seen, setSeen] = useState(() => { try { return new Set(JSON.parse(window.localStorage.getItem(storageKey) || '[]')) } catch { return new Set() } })
  const visible = rewards.filter((item) => item.id && !seen.has(item.id))
  if (!visible.length) return null
  const dismiss = () => { const next = new Set(seen); visible.forEach((item) => next.add(item.id)); const trimmed = [...next].slice(-100); window.localStorage.setItem(storageKey, JSON.stringify(trimmed)); setSeen(new Set(trimmed)) }
  return <section className="reward-celebration"><span>🎉</span><div><strong>{visible[0].message}</strong><small>+{visible.reduce((sum, item) => sum + item.points, 0)} poäng från dina senaste aktiviteter</small></div><button onClick={dismiss}>×</button></section>
}

function AccountChoice({ onLogin, onCreate }) {
  return (
    <div className="account-page">
      <section className="account-intro">
        <p className="eyebrow">Profilåtkomst</p>
        <h1>Välkommen tillbaka</h1>
        <p>Logga in med din profil eller skapa en ny profil för godkännande.</p>
        <div className="account-options">
          <button className="account-option" onClick={onLogin}><span>👋</span><div><strong>Logga in</strong><small>Fortsätt med din profil</small></div><b>→</b></button>
          <button className="account-option" onClick={onCreate}><span>✨</span><div><strong>Skapa profil</strong><small>Välj namn och gubbe</small></div><b>→</b></button>
        </div>
      </section>
    </div>
  )
}

const PROFILE_EMOJIS = ['🏊', '🐬', '🦈', '🐙', '🐢', '🦦', '🐳', '⚡', '🌊', '🔥']

function SwimmerTerms({ code, profile, onAccepted, onLogout }) {
  const [saving, setSaving] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const accept = async () => {
    setSaving(true)
    try { const data = await apiRequest('/api/profiles', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'accept-terms' }) }); onAccepted(data.profile) } catch (error) { window.alert(error.message) } finally { setSaving(false) }
  }
  return <div className="profile-access-page"><section className="profile-form"><p className="eyebrow">Hej {profile.displayName} {profile.emoji}</p><h1>En viktig sak först</h1><p>Läs igenom hur Simkoll används och hur information hanteras. Du kan alltid hitta texten igen under <strong>Info & villkor</strong>.</p><details open><summary>Info & villkor för simmare</summary><p>Simkoll är ett stöd för träningsfeedback, planering och utveckling. Svara så ärligt du vill, men skriv inte diagnoser, personnummer eller andra privata uppgifter i fritext.</p><p>Vissa svar kan sammanställas för tränarna. AI- och språkmodellstöd används bara enligt klubbens regler och är ett stöd – inte ett automatiskt beslut om träning eller hälsa.</p><p>Du kan fråga klubben om vilka uppgifter som finns sparade och be om rättelse eller radering.</p></details><PrivacyNotice /><label className="remember-login"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /> Jag har läst informationen och godkänner användarvillkoren.</label><button className="primary-button" onClick={accept} disabled={saving || !accepted}>{saving ? 'Sparar…' : 'Fortsätt till Simkoll →'}</button><button className="form-link" onClick={onLogout}>Logga ut</button></section></div>
}

function ProfileAccess({ mode, code, onBack, onMode, onSuccess }) {
  const [form, setForm] = useState({ emoji: '🏊', remember: false, acceptedTerms: false })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState(false)
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const submit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const action = mode === 'create' ? 'create' : mode === 'reset' ? 'reset-pin' : 'login'
      if (mode === 'create' && !form.acceptedTerms) { setError('Läs och godkänn Info & villkor först.'); setLoading(false); return }
      const data = await apiRequest('/api/profiles', code, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...form }),
      })
      if (data.pending) setPending(true)
      else onSuccess(data.profile || null)
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setLoading(false)
    }
  }

  const title = mode === 'create' ? 'Skapa din profil' : mode === 'reset' ? 'Välj en ny PIN' : 'Välkommen tillbaka'
  if (pending) return <div className="profile-access-page"><button className="back-button" onClick={onBack}>← Tillbaka</button><section className="profile-form pending-profile-message"><span>⏳</span><p className="eyebrow">Profilen är skapad</p><h1>Väntar på godkännande</h1><p>En tränare behöver godkänna din profil. Om din vårdnadshavare behöver säga ja hjälper klubben er med det.</p><button className="primary-button" onClick={onBack}>Klart</button></section></div>
  return (
    <div className="profile-access-page">
      <button className="back-button" onClick={onBack}>← Tillbaka</button>
      <form className="profile-form" onSubmit={submit}>
        <p className="eyebrow">Din profil</p><h1>{title}</h1>
        {mode === 'create' && <>
          <label>Vad vill du kallas?<input required maxLength="40" placeholder="Ditt namn eller smeknamn" value={form.displayName || ''} onChange={(event) => update('displayName', event.target.value)} /></label>
          <fieldset><legend>Välj din gubbe</legend><div className="avatar-picker">{PROFILE_EMOJIS.map((emoji) => <button className={form.emoji === emoji ? 'selected' : ''} type="button" key={emoji} onClick={() => update('emoji', emoji)}>{emoji}</button>)}</div></fieldset>
        </>}
        <label>Användarnamn<input required minLength="3" maxLength="24" autoCapitalize="none" autoComplete="username" placeholder="t.ex. delfinen7" value={form.username || ''} onChange={(event) => update('username', event.target.value)} /></label>
        {mode === 'reset' && <label>Återställningskod<input required inputMode="numeric" maxLength="8" placeholder="8 siffror" value={form.resetCode || ''} onChange={(event) => update('resetCode', event.target.value.replace(/\D/g, ''))} /></label>}
        <label>{mode === 'reset' ? 'Ny fyrsiffrig PIN' : 'Fyrsiffrig PIN'}<input required inputMode="numeric" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} maxLength="4" placeholder="••••" value={(mode === 'reset' ? form.newPin : form.pin) || ''} onChange={(event) => update(mode === 'reset' ? 'newPin' : 'pin', event.target.value.replace(/\D/g, ''))} /></label>
        {mode === 'create' && <>
          <p>Simkoll hjälper dig och tränarna att följa din träning. Var respektfull och dela inga känsliga uppgifter i fritext. Läs gärna tillsammans med din vårdnadshavare.</p>
          <PrivacyNotice />
        </>}
        {mode === 'create' && <label className="remember-login"><input type="checkbox" checked={form.acceptedTerms === true} onChange={(event) => update('acceptedTerms', event.target.checked)} /> Jag har läst informationen och godkänner användarvillkoren.</label>}
        {mode === 'login' && <label className="remember-login"><input type="checkbox" checked={form.remember === true} onChange={(event) => update('remember', event.target.checked)} /> Håll mig inloggad på den här enheten</label>}
        {error && <span className="form-error">{error}</span>}
        <button className="primary-button" disabled={loading}>{loading ? 'Vänta…' : mode === 'create' ? 'Skapa profil →' : mode === 'reset' ? 'Spara ny PIN →' : 'Logga in →'}</button>
        {mode === 'login' && <><button type="button" className="form-link" onClick={() => onMode('reset')}>Glömt din PIN?</button><button type="button" className="form-link" onClick={() => onMode('create')}>Skapa ny profil</button></>}
      </form>
    </div>
  )
}

function PrivacyChoice({ profile, lateEntry = false, scheduleStart, onBack, onChoose }) {
  return (
    <div className="privacy-choice-page">
      <button className="back-button" onClick={onBack}>← Tillbaka</button>
      <section>
        <p className="eyebrow">{scheduleStart ? [scheduleStart.type === 'before' ? 'Checka in' : 'Återkoppling', scheduleStart.time, scheduleStart.title].filter(Boolean).join(' · ') : 'Din check-in'}</p><h1>Hur vill du svara?</h1>
        <p>{lateEntry ? 'Efterregistrera gårdagens svar. Du bestämmer om det kopplas till profilen.' : 'Du bestämmer för varje gång.'}</p>
        <div className="account-options">
          <button className="account-option" onClick={() => onChoose(true)}><span>{profile.emoji}</span><div><strong>Som {profile.displayName}</strong><small>Syns i din historik och för tränaren</small></div><b>→</b></button>
          <button className="account-option anonymous" onClick={() => onChoose(false)}><span>🥷</span><div><strong>Anonymt</strong><small>Svaret sparas utan namn. Poäng och pass kan ändå registreras på din profil.</small></div><b>→</b></button>
        </div>
      </section>
    </div>
  )
}

function formatFeedDate(value) {
  const date = new Date(value)
  const isToday = dateKey(date) === todayKey()
  return isToday ? `Idag ${date.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}` : date.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })
}

function strengthResultPlaceholder(name) {
  const value = String(name || '').toLowerCase()
  if (value.includes('planka') || value.includes('håll') || value.includes('rygglyft')) return 't.ex. 30 sek'
  if (value.includes('chins') || value.includes('pull') || value.includes('utfall') || value.includes('benlyft') || value.includes('rollout')) return 't.ex. 8 reps · kroppsvikt'
  return 't.ex. 40 kg · 8 reps'
}

function StrengthProgramRunner({ assignment, logs, code, onSaved }) {
  const passes = strengthPasses(assignment.program)
  const [selectedPass, setSelectedPass] = useState(null)
  const [weights, setWeights] = useState({})
  const [previousWeights, setPreviousWeights] = useState({})
  const [previousDate, setPreviousDate] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState('')
  const thisWeek = dateKey(weekStart())
  const today = todayKey()
  const completed = (passNumber) => logs.some((log) => log.assignmentId === assignment.id && log.passNumber === passNumber && log.sessionDate >= thisWeek && log.sessionDate <= today)
  const openPass = (pass) => {
    const previous = logs.find((log) => log.assignmentId === assignment.id && log.passNumber === pass.passNumber && log.sessionDate >= thisWeek && log.sessionDate <= today)
    const last = logs.filter((log) => log.assignmentId === assignment.id && log.passNumber === pass.passNumber && log.sessionDate < thisWeek).sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))[0]
    setSelectedPass(pass); setWeights(previous?.weights || {}); setPreviousWeights(last?.weights || {}); setPreviousDate(last?.sessionDate || ''); setNotes(previous?.notes || ''); setStatus('')
  }
  const save = async (event) => {
    event.preventDefault(); if (!selectedPass) return
    setStatus('Sparar passet…')
    try {
      await apiRequest('/api/training', code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'log-strength-pass', assignmentId: assignment.id, passNumber: selectedPass.passNumber, sessionDate: today, weights, notes }) })
      setStatus('Passet är registrerat ✓'); await onSaved()
    } catch (error) { setStatus(error.message) }
  }
  return <div className="strength-program-runner"><p className="strength-runner-intro">Välj veckans styrkepass. När ett pass är registrerat markeras det som klart till nästa vecka.</p><div className="strength-pass-picker">{passes.map((pass) => <button type="button" key={pass.passNumber} className={completed(pass.passNumber) ? 'completed' : selectedPass?.passNumber === pass.passNumber ? 'selected' : ''} onClick={() => openPass(pass)}>{completed(pass.passNumber) ? '✓ ' : ''}Pass {pass.passNumber}<small>{pass.title}</small></button>)}</div>{selectedPass && <form className="strength-pass-form" onSubmit={save}><div className="strength-pass-form-heading"><div><p className="eyebrow">Pass {selectedPass.passNumber}</p><h3>{selectedPass.title}</h3></div><button type="button" className="secondary-button" onClick={() => setSelectedPass(null)}>Stäng</button></div><p className="strength-weight-hint">Fyll i ditt resultat per övning. Det kan vara vikt, repetitioner, sekunder eller hjälpmedel – till exempel <em>40 kg · 8 reps</em>, <em>30 sek</em> eller <em>8 reps · gummiband</em>.</p>{previousDate && <p className="strength-previous-hint">Senast registrerat {new Date(`${previousDate}T12:00:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })} – använd som riktmärke för den här veckan.</p>}<div className="strength-exercise-list">{strengthExercises(selectedPass.content).map((exercise, exerciseIndex) => <label key={exercise.resultKey}><span><strong>{exercise.name}</strong><small>{exercise.dosage}</small><SwimmerExerciseImage name={exercise.name} image={assignment.program.exerciseImages?.find((image) => image.passNumber === selectedPass.passNumber && image.exerciseIndex === exerciseIndex && image.exerciseName === exercise.name)} />{exercise.instructions && <small className="strength-exercise-instruction">{exercise.instructions}</small>}{previousWeights[exercise.resultKey] && <em className="strength-previous-result">Senast: {previousWeights[exercise.resultKey]}</em>}</span><input aria-label={`Resultat för ${exercise.name}`} value={weights[exercise.resultKey] || ''} placeholder={strengthResultPlaceholder(exercise.name)} onChange={(event) => setWeights((current) => ({ ...current, [exercise.resultKey]: event.target.value }))} /></label>)}</div><label className="strength-notes-field">Kommentar (valfritt)<textarea maxLength="1000" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Hur kändes passet?" /></label><button className="primary-button">Spara pass och resultat ✓</button>{status && <small className="coach-note-status">{status}</small>}<details className="strength-full-content"><summary>Visa hela passet</summary><pre>{selectedPass.content}</pre></details></form>}</div>
}

function StrengthProgramPage({ code, onTrainingChange, onBack }) {
  const [training, setTraining] = useState(null)
  const [loading, setLoading] = useState(true)
  const load = () => apiRequest('/api/training', code).then((data) => { setTraining(data); onTrainingChange(data) }).finally(() => setLoading(false))
  useEffect(() => { load().catch(() => setLoading(false)) }, [code])
  const assignment = training?.assignments?.find((item) => item.program?.type === 'strength')
  return <div className="goals-page strength-program-page"><button className="back-button" onClick={onBack}>← Tillbaka</button><div className="goals-content"><p className="eyebrow">Från tränarna</p><h1>Mitt styrkeprogram 🏋️</h1>{loading ? <p className="empty">Hämtar programmet…</p> : assignment ? <section className="assigned-programs"><article><header><span>🏋️</span><div><strong>{assignment.program.title}</strong><small>Styrketräning</small></div></header><p>{assignment.program.description}</p><StrengthProgramRunner assignment={assignment} logs={training.strengthLogs || []} code={code} onSaved={load} /></article></section> : <p className="empty">Du har inget aktivt styrkeprogram just nu.</p>}</div></div>
}

function clubForm(type, slot, activityType, reference, hasProfile) {
  return {
    type, competition: false, activityType, trainingSlot: slot, workoutReference: hasProfile ? reference : null,
    registerTraining: type === 'after' && hasProfile, plannedCompletion: type === 'after' ? 'full' : null,
  }
}

export function CheckIn({ code, activityDate, identified, hasProfile, competitionToday, competitionStatusLoaded = true, lateEntry = false, historical = false, followUp = false, raceFollowUp = false, plannedWorkouts = [], previousCheckins = [], scheduleStart, onBack, onSubmit, request = apiRequest }) {
  const pendingStart = useRef(scheduleStart)
  const [step, setStep] = useState(scheduleStart ? 1 : 0)
  const [form, setForm] = useState(() => scheduleStart ? { type: scheduleStart.type } : followUp || raceFollowUp ? { type: 'after', ...(raceFollowUp ? { competition: true } : {}) } : {})
  const [competitionDecision, setCompetitionDecision] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [sleepStatus, setSleepStatus] = useState('loading')
  const [sleepError, setSleepError] = useState('')
  const [sleepRetry, setSleepRetry] = useState(0)
  const [sleepSaved, setSleepSaved] = useState(null)
  const [illnessStatus, setIllnessStatus] = useState('loading'), [illnessError, setIllnessError] = useState('')
  const [illnessSaved, setIllnessSaved] = useState(null)
  const [dailySaving, setDailySaving] = useState(false)
  const [dailyPrompts, setDailyPrompts] = useState(null)
  const [savedSwimTimes, setSavedSwimTimes] = useState({})
  const olderCheckin = historical && activityDate < planningAddDays(stockholmActivityDay(), -1)
  const historicalEyebrow = historical ? `Efterregistrering · ${activityDate}` : 'Efterregistrering'
  useEffect(() => {
    if (!identified || !hasProfile || olderCheckin) { setIllnessStatus('done'); return }
    let active = true
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000)
    request(`/api/responses?illness=true&start=${activityDate}&end=${activityDate}`, code, { signal: controller.signal }).then(data => {
      if (!active) return
      setIllnessStatus(data.available === false ? 'error' : data.records?.length ? 'done' : 'needed')
      setIllnessError(data.available === false ? data.warning : '')
    }).catch(error => { if (active) { setIllnessError(error.name === 'AbortError' ? 'Sjukdomskollen kunde inte hämtas i tid. Du kan fortsätta utan den.' : error.message); setIllnessStatus('error') } }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer); controller.abort() }
  }, [code, activityDate, identified, hasProfile, olderCheckin, request])
  const [workoutOptions, setWorkoutOptions] = useState([])
  const [calendarIncomplete, setCalendarIncomplete] = useState(false)
  const [optionsStatus, setOptionsStatus] = useState('loading')
  const [optionsRetry, setOptionsRetry] = useState(0)
  useEffect(() => {
    if (!hasProfile) { setOptionsStatus('done'); return }
    let active = true
    setOptionsStatus('loading')
    request(`/api/workouts?checkinChoices=true&date=${activityDate}`, code).then((data) => {
      if (!active) return
      setWorkoutOptions(data.options || [])
      setCalendarIncomplete(Boolean(data.incomplete))
      setOptionsStatus('done')
      const target = pendingStart.current
      pendingStart.current = null
      if (target) {
        const option = resolveScheduleCheckin(data.options || [], target)
        if (option) {
          setForm(clubForm(target.type, target.slot, option.activityType, option.workoutReference, hasProfile))
          setStep(2)
        }
      }
    }).catch(() => { if (active) { pendingStart.current = null; setOptionsStatus('error') } })
    return () => { active = false }
  }, [code, activityDate, hasProfile, optionsRetry, request])
  useEffect(() => {
    if (!identified || !hasProfile || olderCheckin) { setSleepStatus('done'); return }
    let active = true
    setSleepStatus('loading'); setSleepError('')
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000)
    request(`/api/responses?sleep=true&start=${activityDate}&end=${activityDate}`, code, { signal: controller.signal }).then((data) => { if (active) { const done = Boolean(data.records?.length); setSleepStatus(done ? 'done' : 'needed'); setSleepSaved(data.records?.[0] ?? null) } }).catch((error) => { if (active) { setSleepError(error.name === 'AbortError' ? 'Sömnkollen kunde inte hämtas i tid. Du kan fortsätta utan den.' : error.message); setSleepStatus('error') } }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer); controller.abort() }
  }, [code, activityDate, identified, hasProfile, olderCheckin, sleepRetry, request])
  const typeQuestions = form.type ? getQuestions(form.type, form.activityType, identified && hasProfile)
    .filter(question => question.key !== 'sleep')
    .flatMap(question => question.key === 'body' && identified && hasProfile && ['before', 'after'].includes(form.type)
      ? [question, { key: 'pain', kind: 'pain', title: historical || lateEntry ? 'Hade du ont någonstans då?' : 'Har du ont någonstans just nu?', hint: 'Frivilligt. Du och dina tränare kan se ditt svar.' }]
      : [question])
    .map(question => identified && hasProfile && question.key === 'comment' ? { ...question, hint: 'Frivilligt. Kommentaren sparas med incheckningen på din profil.' } : question) : []
  const raceQuestions = competitionToday && hasProfile && form.competition === true ? [{ key: 'body', title: form.type === 'after' ? 'Hur kändes kroppen under tävlingen?' : 'Hur känns kroppen inför tävlingen?', hint: '1 = väldigt tung · 5 = väldigt bra', kind: 'scale', count: 5, left: 'Tung', right: 'Bra' }, { key: 'energy', title: 'Hur känns energin?', hint: '1 = låg · 5 = hög', kind: 'scale', count: 5, left: 'Låg', right: 'Hög' }, { key: 'motivation', title: form.type === 'after' ? 'Hur kändes huvudet?' : 'Hur känns huvudet?', hint: '1 = stressat eller oroligt · 5 = lugnt och fokuserat', kind: 'scale', count: 5, left: 'Oroligt', right: 'Fokuserat' }, { key: 'speedFeeling', title: form.type === 'after' ? 'Hur var fartkänslan i tävlingen?' : 'Hur redo känns du för att tävla?', hint: '1 = låg/trög · 5 = riktigt bra', kind: 'scale', count: 5, left: 'Låg', right: 'Bra' }, { key: 'raceConcern', title: 'Behöver tränaren veta något?', hint: 'Välj bara om något behöver fångas upp idag.', kind: 'concern' }, { key: 'comment', title: 'Något du vill säga?', hint: 'Helt frivilligt – skriv en kort rad till tränaren.', kind: 'comment' }] : []
  const questions = [...(identified && hasProfile && !olderCheckin && (dailyPrompts?.illness ?? illnessStatus !== 'done') ? [{ key: 'dailyIllness', title: 'Känner du dig sjuk eller på väg att bli sjuk?', hint: 'Sjukdomskänsla är något annat än trötthet efter träningen.', kind: 'dailyIllness' }] : []), ...(identified && hasProfile && !olderCheckin && (dailyPrompts?.sleep ?? sleepStatus !== 'done') ? [{ key: 'dailySleep', title: historical ? 'Hur sov du natten före incheckningen?' : lateEntry ? 'Hur sov du inför gårdagen?' : 'Hur sov du i natt?', hint: 'Berätta ungefär hur länge och hur det kändes.', kind: 'dailySleep' }] : []), ...(form.competition === true ? raceQuestions : typeQuestions)]
  const needsActivity = form.type === 'after' && form.competition !== true
  const allowPersonal = hasProfile && identified
  const clubPlans = (hasProfile ? (optionsStatus === 'done' ? workoutOptions : []) : [plannedWorkouts].flat())
    .filter(plan => plan?.date === activityDate)
  const statuses = clubCheckinStatuses(previousCheckins, activityDate)
  const clubChoices = checkinClubChoices(clubPlans, { allowUnplanned: !allowPersonal && optionsStatus === 'done' })
    .map(choice => ({ ...choice, status: statuses.get(choice.slot)?.type }))
  const personalPlans = usePersonalTraining(code, activityDate, activityDate, allowPersonal, request)
  const needsPassChoice = form.competition !== true && form.type === 'before'
  const slotStep = 1
  const clubStrength = form.trainingSlot === 'strength'
  const needsWorkoutChoice = needsActivity && (form.activityType === 'swim' || clubStrength) && !form.personalSessionId
  const workoutStep = slotStep + 1
  const selectedClub = clubChoices.find(choice => choice.slot === form.trainingSlot && (!clubStrength || workoutReference(choice.options[0]) === form.workoutReference))
  const slotOptions = selectedClub?.options ?? []
  const selectedOption = slotOptions.find((plan) => workoutReference(plan) === form.workoutReference)
  const swimTimeKey = JSON.stringify([activityDate, form.personalSessionId ?? form.workoutReference ?? form.trainingSlot])
  const savedSwimTime = needsActivity && form.activityType === 'swim' ? savedSwimTimes[swimTimeKey] : null
  const questionOffset = (needsActivity ? 3 : 2) + (needsPassChoice ? 1 : 0) + (needsWorkoutChoice ? 1 : 0)
  const total = questionOffset + questions.length

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const next = () => setStep((current) => current + 1)
  const chooseClub = ({ slot, activityType, options }) => {
    setForm(current => clubForm(current.type, slot, activityType, options.length === 1 ? workoutReference(options[0]) : null, hasProfile))
    setStep(2)
  }
  const clubStatus = optionsStatus === 'loading' ? <p role="status">Hämtar klubbens pass…</p> : optionsStatus === 'error' || calendarIncomplete
    ? <p role="alert" className="form-error">{optionsStatus === 'error' ? 'Klubbens pass kunde inte hämtas.' : 'SportAdmin kunde inte läsas helt. Vissa pass kan saknas.'} <button type="button" className="text-button" onClick={() => setOptionsRetry(value => value + 1)}>Försök igen</button></p> : null
  const passPicker = <>{clubStatus}
    {scheduleStart && optionsStatus === 'done' && !form.trainingSlot && !form.personalSessionId && !resolveScheduleCheckin(clubPlans, scheduleStart) &&
      <p role="status">Passet från schemat kunde inte bekräftas. Kontrollera tiden och välj rätt pass i listan.</p>}
    <PersonalPassPicker form={form} clubs={clubChoices} onClub={chooseClub} onChange={patch => setForm(current => ({ ...current, ...patch }))} onContinue={next} personalPlans={personalPlans.sessions} registered={personalPlans.registered} plansLoading={personalPlans.loading} plansError={personalPlans.error} onReload={personalPlans.refresh} allowPersonal={allowPersonal}/></>
  const submit = async () => {
    if (!form.personalSessionId && (needsPassChoice || needsWorkoutChoice) && !selectedClub) { setSubmitError('Gå tillbaka och välj ett av dagens pass.'); return }
    if (needsWorkoutChoice && (optionsStatus !== 'done' || (slotOptions.length && !selectedOption))) { setSubmitError('Gå tillbaka och välj vilket upplägg du tränade.'); return }
    setSubmitting(true)
    setSubmitted(true)
    setSubmitError('')
    try {
      await onSubmit(form)
    } catch (error) {
      setSubmitError(error.message || 'Kunde inte skicka svaret. Försök igen.')
      setSubmitted(false)
      setSubmitting(false)
    }
  }

  let content
  if (step === 0) {
    if (!lateEntry && hasProfile && !competitionStatusLoaded) {
      content = <Question eyebrow="Snabbkoll" title="Hämtar dagens tävlingsinfo…" hint="Ett ögonblick, så visar vi rätt check-in för idag."><div className="loading-state" role="status">Laddar…</div></Question>
    } else {
    const showCompetitionChoice = (!lateEntry || historical) && competitionToday && hasProfile && competitionDecision === null
    content = (
      <Question eyebrow={lateEntry ? historicalEyebrow : 'Snabbkoll'} title={historical ? (showCompetitionChoice ? 'Tävlade du den här dagen?' : 'Vad gjorde du den här dagen?') : lateEntry ? 'Vad gjorde du igår?' : showCompetitionChoice ? 'Ska du tävla idag?' : raceFollowUp ? 'Hur gick simtävlingen?' : followUp ? 'Hur gick träningen?' : 'Hur ser din dag ut?'} hint={historical ? 'Välj det som stämmer för det valda datumet. Svaret sparas på din profil.' : lateEntry ? 'Välj det som bäst beskriver gårdagen.' : showCompetitionChoice ? 'Tävlingscheck-in ersätter träningsfrågan idag.' : raceFollowUp ? 'Svara kort på hur tävlingen gick.' : followUp ? 'Jag har tränat är förvalt – ändra om det inte stämmer.' : 'Välj det som stämmer bäst just nu.'}>
        <div className="choice-stack">
          {showCompetitionChoice ? <>{!lateEntry && <button className="choice-card" onClick={() => { setCompetitionDecision('before'); setForm({ competition: true, workoutReference: null, type: 'before', registerTraining: hasProfile, trainingSlot: 'afternoon_swim' }); next() }}><span className="choice-icon">🏁</span>Ja, jag ska tävla<span>›</span></button>}<button className="choice-card" onClick={() => { setCompetitionDecision('after'); setForm({ competition: true, workoutReference: null, type: 'after', registerTraining: hasProfile, trainingSlot: 'afternoon_swim' }); next() }}><span className="choice-icon">🏅</span>Jag har tävlat<span>›</span></button><button className="choice-card" onClick={() => { setCompetitionDecision('none') }}><span className="choice-icon">→</span>Nej<span>›</span></button></> : DAY_TYPES.filter((type) => !lateEntry || type.value !== 'before').map((type) => (
              <button key={type.value} className={`choice-card${(followUp || lateEntry) && type.value === 'after' ? ' selected' : ''}`} onClick={() => { const countsAsAttendance = hasProfile && type.value === 'after'; setForm({ type: type.value, competition: false, workoutReference: null, activityType: type.value === 'before' ? 'swim' : null, registerTraining: countsAsAttendance, trainingSlot: null }); next() }}>
              <span className="choice-icon">{type.icon}</span>{lateEntry ? ({ after: historical ? 'Jag tränade' : 'Jag tränade / tävlade', rest: 'Jag vilade', sick: 'Jag var sjuk' }[type.value]) : type.title}<span>›</span>
            </button>
          ))}
        </div>
      </Question>
    )
    }
  } else if (step === 1 && scheduleStart && optionsStatus === 'loading') {
    content = <Question eyebrow={scheduleStart.time} title={scheduleStart.title}><div className="loading-state" role="status">Hämtar passet från schemat…</div></Question>
  } else if (step === 1 && needsActivity) {
    content = <Question eyebrow="Din träning" title="Vad tränade du?" hint="Välj klubbens pass, NIU eller egen träning. Rapportera varje pass separat.">{passPicker}</Question>
  } else if (needsPassChoice && step === slotStep && form.type === 'before') {
    content = <Question eyebrow="Din träning" title="Vilket pass ska du träna?" hint="Välj passet du planerar. Det räknas som genomfört först när du rapporterar efteråt.">{passPicker}</Question>
  } else if (needsWorkoutChoice && step === workoutStep) {
    content = <Question eyebrow={clubStrength ? 'Ditt styrkepass' : 'Ditt simpass'} title={slotOptions.length > 1 ? 'Vilket upplägg körde du?' : 'Stämmer passuppgifterna?'} hint={clubStrength ? 'Ange hur länge du tränade om tiden skiljer sig från schemat.' : 'Bara det valda upplägget räknas. Justera mängden om du simmade något annat.'}>
      {optionsStatus === 'loading' ? <p role="status">Hämtar passalternativ…</p> : optionsStatus === 'error' ? <div><p className="form-error">Passalternativen kunde inte hämtas.</p><button type="button" className="secondary-button" onClick={() => setOptionsRetry((value) => value + 1)}>Försök igen</button></div> : <>
        <div className="choice-stack">{slotOptions.map((plan) => <button type="button" key={workoutReference(plan)} className={`choice-card choice-card-with-description${form.workoutReference === workoutReference(plan) ? ' selected' : ''}`} aria-pressed={form.workoutReference === workoutReference(plan)} onClick={() => setForm((current) => ({ ...current, workoutReference: workoutReference(plan), activityDistanceMeters: null, activityMinutes: null }))}><span>{plan.time ? `${plan.time} · ` : ''}{plan.title}<small>{[plan.location, plan.focus, plan.distanceMeters && `${Number(plan.distanceMeters).toLocaleString('sv-SE')} m`, plan.durationMinutes && `${plan.durationMinutes} min`].filter(Boolean).join(' · ')}</small></span><span>{form.workoutReference === workoutReference(plan) ? '✓' : '○'}</span></button>)}</div>
        {!slotOptions.length && <p>Inget upplagt pass hittades för den här träningen. Du kan ange mängden själv.</p>}
        <div className="checkin-completion-choice"><button type="button" className={form.plannedCompletion === 'full' ? 'active' : ''} onClick={() => update('plannedCompletion','full')}>Hela upplägget</button><button type="button" className={form.plannedCompletion === 'partial' ? 'active' : ''} onClick={() => update('plannedCompletion','partial')}>Delvis / anpassat</button></div>
        {(selectedOption || !slotOptions.length) && <div className="workout-choice-amounts">{!clubStrength && <label>Simmade meter <small>{selectedOption?.distanceMeters ? `Planerat: ${selectedOption.distanceMeters.toLocaleString('sv-SE')} m` : 'Frivilligt'}</small><input type="number" min="1" max="1000000" inputMode="numeric" value={form.activityDistanceMeters ?? ''} placeholder={form.plannedCompletion === 'full' ? String(selectedOption?.distanceMeters || '') : 'Ange om du vet'} onChange={(event) => update('activityDistanceMeters', event.target.value ? Number(event.target.value) : null)} /></label>}<label>Träningstid i minuter <small>{selectedOption?.durationMinutes ? `Planerat: ${selectedOption.durationMinutes} min` : 'Frivilligt'}</small><input type="number" min="1" max="1440" inputMode="numeric" value={form.activityMinutes ?? ''} placeholder={String(selectedOption?.durationMinutes || 'Ange om du vet')} onChange={(event) => update('activityMinutes', event.target.value ? Number(event.target.value) : null)} /></label></div>}
        {clubStrength ? <p className="settings-help">{selectedOption?.durationMinutes ? `Om du lämnar fältet tomt räknar vi med ${selectedOption.durationMinutes} minuter enligt schemat.` : 'Fyll i minuter om du vet hur länge du tränade.'}</p> :
          <p className="settings-help">{selectedOption?.durationMinutes > 0 && <><strong>{selectedOption.durationMinutes} minuter från tränarens planering räknas automatiskt.</strong> </>}Du behöver inte fylla i eller bekräfta planerad tid igen. Tiden märks som hämtad från planeringen, inte som egenrapporterad. {form.plannedCompletion === 'partial' ? 'Delvis gäller passets innehåll. Tränade du kortare eller längre tid? Ange då dina minuter. Simmade meter räknas bara om du anger dem.' : 'Ange egna minuter om tiden avviker. Planerade meter används om du lämnar distansen tom.'}</p>}
        <button type="button" className="primary-button" disabled={Boolean(slotOptions.length && !selectedOption) || [form.activityDistanceMeters, form.activityMinutes].some((value) => value != null && (!Number.isInteger(value) || value <= 0)) || form.activityDistanceMeters > 1000000 || form.activityMinutes > 1440} onClick={next}>Fortsätt →</button>
      </>}
    </Question>
  } else if (step === questionOffset - 1) {
    content = (
      <Question eyebrow={lateEntry ? historicalEyebrow : 'Snabbkoll'} title={historical ? 'Hur mådde du den här dagen?' : lateEntry ? 'Hur mådde du igår?' : 'Hur känns det idag?'} hint="Gå på magkänslan.">
        <div className="feeling-grid">
          {FEELINGS.map((feeling) => (
            <button key={feeling.value} disabled={identified && hasProfile && (sleepStatus === 'loading' || illnessStatus === 'loading')} onClick={() => { setDailyPrompts(current => current || { illness: illnessStatus !== 'done', sleep: sleepStatus !== 'done' }); update('feeling', feeling.value); next() }}>
              <span>{feeling.emoji}</span><small>{feeling.label}</small>
            </button>
          ))}
        </div>
        {identified && hasProfile && (sleepStatus === 'loading' || illnessStatus === 'loading') && <p role="status">Kontrollerar dagens frivilliga frågor…</p>}
      </Question>
    )
  } else {
    const question = questions[step - questionOffset]
    content = (
      <Question eyebrow={lateEntry ? historicalEyebrow : 'Snabbkoll'} title={lateEntry ? question.title.replaceAll('idag', historical ? 'den dagen' : 'igår').replaceAll('nu?', historical ? 'den dagen?' : 'igår?') : question.title} hint={question.kind === 'comment' && identified ? 'Helt frivilligt. Sparas till ditt svar och är synligt för tränarna.' : question.hint}>
        {question.kind === 'pain' && <PainCheck value={form.pain} onDone={pain => { update('pain', pain); next() }} />}
        {question.kind === 'dailyIllness' && (illnessStatus === 'loading' ? <p role="status">Kontrollerar dagens svar…</p> : illnessStatus === 'error' ? <div><p className="form-error" role="alert">{illnessError}</p><button type="button" className="text-button" onClick={next}>Fortsätt utan sjukdomskoll</button></div> : <IllnessQuestion date={activityDate} code={code} request={request} onBusyChange={setDailySaving} previous={illnessSaved} onContinue={answer => { setIllnessSaved(answer); next() }} />)}
        {question.kind === 'dailySleep' && (sleepStatus === 'loading' ? <p role="status">Kontrollerar om du redan svarat idag…</p> : sleepStatus === 'error' ? <div><p className="form-error" role="alert">{sleepError}</p><button type="button" className="secondary-button" onClick={() => setSleepRetry((value) => value + 1)}>Försök igen</button><button type="button" className="text-button" onClick={next}>Fortsätt utan sömnkoll</button></div> : <SleepQuestion date={activityDate} code={code} request={request} lateEntry={lateEntry} previous={sleepSaved} onBusyChange={setDailySaving} onContinue={answer => { setSleepSaved(answer); next() }} />)}
        {question.kind === 'swimTime' && <CheckinSwimTime key={swimTimeKey} activityDate={activityDate} code={code} request={request} saved={savedSwimTime}
          onContinue={next} onBusyChange={setDailySaving} onSaved={time => setSavedSwimTimes(current => ({ ...current, [swimTimeKey]: time }))} />}
        {question.kind === 'scale' && (
          <Scale
            count={question.count}
            left={question.left}
            right={question.right}
            icons={checkinScaleIcons(question.key, { competition: form.competition === true })}
            onChange={(value) => { update(question.key, value); next() }}
          />
        )}
        {question.kind === 'options' && <div className={`checkin-feedback-options${question.options.some((option) => typeof option !== 'string') ? ' strength-feel-options' : ''}`}>{question.options.map((option, index) => { const label = typeof option === 'string' ? option : option.label; return <button type="button" key={label} aria-label={label} onClick={() => { update(question.key, index + 1); next() }}>{typeof option === 'string' ? label : <><span aria-hidden="true">{option.emoji}</span><strong>{label}</strong></>}</button> })}</div>}
        {question.kind === 'rating' && (
          <div className="thumb-grid">
            {[{ value: 1, icon: '👎', label: 'Inte bra' }, { value: 3, icon: '😐', label: 'Helt okej' }, { value: 5, icon: '👍', label: 'Bra' }].map((option) => (
              <button key={option.value} onClick={() => { update(question.key, option.value); next() }}>
                <span>{option.icon}</span><small>{option.label}</small>
              </button>
            ))}
          </div>
        )}
        {question.kind === 'concern' && <div className="concern-choice"><button type="button" onClick={() => { update('raceConcern', 'sick_or_pain'); next() }}>⚠️ Jag känner mig sjuk eller har ont</button><button type="button" onClick={() => { update('raceConcern', 'none'); next() }}>Nej, inget särskilt</button></div>}
        {question.kind === 'comment' && (
          <div className="comment-box">
            {savedSwimTime && <p className="swim-times-status" role="status">Tiden är sparad i Min träningsdagbok → Mina tider.</p>}
            <textarea autoFocus maxLength="300" placeholder="Skriv här…" value={form.comment || ''} onChange={(event) => update('comment', event.target.value)} />
            {!form.personalSessionId && hasProfile && (form.type === 'after' || (competitionToday && ['before', 'after'].includes(form.type) && form.competition === true)) && <div className="training-register"><label className="training-toggle"><input type="checkbox" checked={form.registerTraining === true} disabled={competitionToday && form.competition === true} onChange={(event) => update('registerTraining', event.target.checked)} /><span><strong>{competitionToday && form.competition === true ? 'Tävlingscheck-in räknas som närvaro' : `Registrera ${activityLabel(form.activityType).toLowerCase()} i träningsloggen`}</strong><small>{competitionToday && form.competition === true ? 'Ditt tävlingsdeltagande läggs i veckans simnärvaro.' : identified && selectedClub ? 'När du registrerar passet ser tränaren din närvaro.' : 'Läggs i din personliga träningslogg. Feedbacken kan fortfarande vara anonym.'}</small></span></label></div>}
            {selectedClub && <p className="checkin-selection-note">Valt pass <strong>{[selectedClub.time, clubSlotLabel(form.trainingSlot)].filter(Boolean).join(' · ')}</strong>. Ändra via Tillbaka om det blev fel.</p>}
            {form.personalSessionId && <p className="checkin-selection-note">Valt eget pass: <strong>{personalCheckinDetails(form).title}</strong>{form.personalTimeOfDay ? ` · ${form.personalTimeOfDay === 'morning' ? 'Morgon' : 'Eftermiddag / kväll'}` : ''}{form.activityDistanceMeters ? ` · ${form.activityDistanceMeters.toLocaleString('sv-SE')} m` : ''}{form.activityMinutes ? ` · ${form.activityMinutes} min` : ''}. {form.type === 'after' ? 'Sparas i träningsloggen och dagboken, inte som närvaro på klubbens pass.' : 'Sparas som planering, inte genomförd träning.'}</p>}
            {submitError && <span className="error-text">{submitError}</span>}
            {submitted ? <div className="submit-confirmation" role="status"><span>✓</span><strong>Svaret sparas…</strong><small>Du kommer vidare strax.</small></div> : <div><button className="skip-button" disabled={submitting} onClick={submit}>Skicka utan kommentar</button><button className="primary-button small" disabled={submitting} onClick={submit}>Skicka svar →</button></div>}
          </div>
        )}
      </Question>
    )
  }

  return (
    <div className="checkin-page">
      <div className="progress"><span style={{ width: `${((step + 1) / total) * 100}%` }} /></div>
      <button className="back-button" disabled={dailySaving} onClick={step === 0 || (step === 1 && scheduleStart) ? onBack : () => setStep((current) => current - 1)}>← Tillbaka</button>
      <div className="question-wrap">{content}</div>
      <div className="step-count">{Math.min(step + 1, total)} / {total}</div>
    </div>
  )
}

function Question({ eyebrow = 'Snabbkoll', title, hint, children }) {
  return <section className="question"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{hint}</p>{children}</section>
}

function getQuestions(type, activityType = null, canSaveSwimTime = false) {
  const comment = { key: 'comment', title: 'Något du vill säga?', hint: 'Helt frivilligt. Tränaren ser inte vem som har skrivit.', kind: 'comment' }
  if (type === 'after') {
    const activityFeel = activityType === 'strength'
      ? { key: 'body', title: 'Hur kändes kroppen på gymmet idag?', hint: 'Välj det som bäst beskriver kroppens kraft och spänst.', kind: 'options', options: [{ emoji: '😩', label: 'Kraftlös' }, { emoji: '😕', label: 'Seg' }, { emoji: '😐', label: 'Normal' }, { emoji: '💪', label: 'Stark' }, { emoji: '🔥', label: 'Explosiv' }] }
      : { key: 'speedFeeling', title: 'Hur var fartkänslan?', hint: 'Din egen känsla av fart i passet.', kind: 'scale', count: 5, left: 'Trög', right: 'Riktigt bra fart' }
    return [
      { key: 'rpe', title: 'Hur jobbigt var passet?', hint: '1 är väldigt lätt. 10 är maxjobbigt.', kind: 'scale', count: 10, left: 'Väldigt lätt', right: 'Maxjobbigt' },
      ...(activityType === 'swim' || activityType === 'strength' ? [activityFeel] : []),
      { key: 'temperature', title: 'Hur kändes temperaturen?', hint: 'Tänk på helheten i träningsmiljön, inne eller ute.', kind: 'scale', count: 5, left: 'Väldigt kallt', right: 'För varmt' },
      { key: 'pass', title: 'Hur var passet?', hint: 'Din upplevelse – det finns inget rätt svar.', kind: 'rating' },
      { key: 'setup', title: 'Funkade upplägget för dig?', hint: 'Tänk på passet som helhet.', kind: 'rating' },
      ...(activityType === 'strength' ? [] : [{ key: 'body', title: 'Hur känns kroppen nu?', hint: '1 är tung eller öm. 5 är pigg och fräsch.', kind: 'scale', count: 5, left: 'Tung', right: 'Pigg' }]),
      ...(activityType === 'swim' && canSaveSwimTime ? [{
        key: 'swimTime', kind: 'swimTime', title: 'Vill du registrera en tid från passet?',
        hint: 'Frivilligt. Spara en träningstid eller ett testlopp bland dina egna tider. Tränarna kan också se tiden.',
      }] : []),
      comment,
    ]
  }
  if (type === 'before') return [
    { key: 'energy', title: 'Hur mycket energi har du?', hint: 'Gå på känslan just nu.', kind: 'scale', count: 5, left: 'Ingen energi', right: 'Full fart' },
    { key: 'body', title: 'Hur känns kroppen?', hint: '1 är tung eller öm. 5 är pigg och fräsch.', kind: 'scale', count: 5, left: 'Tung', right: 'Pigg' },
    { key: 'motivation', title: 'Hur taggad är du?', hint: 'På dagens träning.', kind: 'scale', count: 5, left: 'Inte alls', right: 'Mycket' },
    comment,
  ]
  if (type === 'sick') return [
    { key: 'body', title: 'Hur känns kroppen?', hint: '1 är riktigt hängig. 5 känns ändå okej.', kind: 'scale', count: 5, left: 'Hängig', right: 'Okej' },
    { key: 'comment', title: 'Vill du lämna en kort rad?', hint: 'Helt frivilligt – skriv inga diagnoser eller känsliga detaljer.', kind: 'comment' },
  ]
  return [
    { key: 'energy', title: 'Hur mycket energi har du?', hint: 'Gå på känslan just nu.', kind: 'scale', count: 5, left: 'Ingen energi', right: 'Full fart' },
    { key: 'body', title: 'Hur känns kroppen?', hint: '1 är tung eller öm. 5 är pigg och fräsch.', kind: 'scale', count: 5, left: 'Tung', right: 'Pigg' },
    { key: 'sleep', title: 'Hur sov du?', hint: 'Tänk på natten som helhet.', kind: 'scale', count: 5, left: 'Dåligt', right: 'Jättebra' },
    comment,
  ]
}

function Thanks({ code, checkin, responses, profile, identified, activityDate = todayKey(), lateEntry = false, historical = false, returnToWorkout = false, returnToPlanning = false, workout, onDone }) {
  const todayResponses = responses.filter((response) => dateKey(responseDate(response)) === activityDate)
  return (
    <div className="thanks-page">
      <div className="success-mark">✓</div>
      <p className="eyebrow">Klart</p>
      <h1>{historical ? 'Incheckningen är sparad' : lateEntry ? 'Tack för gårdagens check-in!' : 'Tack för din check-in!'}</h1>
      <p>{identified ? 'Svaret har sparats i din profil.' : 'Svaret har sparats utan ditt namn.'}</p>
      {checkin && <LegendsCheckin code={code} profileId={profile.id} checkin={checkin} />}
      {!lateEntry && profile && workout && <p className="unlock-message">🔓 Dagens pass är upplåst!</p>}
      <div className="mini-moods">{todayResponses.slice(-7).map((response) => <span key={response.id}>{FEELINGS[response.feeling - 1]?.emoji}</span>)}</div>
      <button className="primary-button" onClick={onDone}>{returnToPlanning ? 'Till veckoplaneringen →' : returnToWorkout ? 'Till dagens pass →' : historical ? 'Till tidigare incheckningar →' : !lateEntry && profile && workout ? 'Se dagens pass →' : 'Till dagens läge →'}</button>
    </div>
  )
}

if (document.getElementById('root')) createRoot(document.getElementById('root')).render(<><App />{import.meta.env.PROD && <SpeedInsights beforeSend={redactSpeedInsightsUrl} />}</>)
