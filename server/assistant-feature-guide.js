import { COACH_MENU_SECTIONS, COACH_NAV_ITEMS, accountNavigation, hasAttendanceReport, requiresCoachAccount } from '../shared/coach-navigation.js'
import { CLUB_MODULES, moduleActive } from '../shared/club-modules.js'
import { COACH_ATTENDANCE_PATHS } from '../shared/module-help.js'

const coachRoleName = (role) => role === 'superadmin' ? 'Superadmin' : role === 'head_coach' ? 'Huvudtränare' : 'Tränare'
const settingEnabled = (settings, key) => settings ? settings[key] !== false : null

export function buildCoachAssistantFeatureSnapshot({ accountRole = 'coach', webappSettings, navigationAssignment, personalSettingsEnabled = false, personalSettings = {}, developmentTalksEnabled = true, modules, pushSettings, openChatSettings, personalAccount = true } = {}) {
  const assigned = accountRole === 'coach' && navigationAssignment !== undefined
  const usesPersonalSettings = (assigned || accountRole !== 'coach') && personalSettingsEnabled
  const effective = assigned || usesPersonalSettings ? accountNavigation({
    role: accountRole, navigation_assignment: navigationAssignment,
    personal_settings_enabled: usesPersonalSettings, personal_settings: personalSettings,
  }, webappSettings) : webappSettings
  const attendanceReport = hasAttendanceReport(accountRole, navigationAssignment, modules?.reports)
  const nav = COACH_NAV_ITEMS.map(({ key, label }) => {
    const section = COACH_MENU_SECTIONS.find(([,keys]) => keys.includes(key))?.[0]
    const disabledByModule = modules && Object.hasOwn(CLUB_MODULES, key) && !moduleActive(modules[key])
    const needsAccount = !personalAccount && requiresCoachAccount(key)
    const inMenu = disabledByModule || needsAccount ? false : key === 'today' ? true : settingEnabled(effective ? (effective.coach || {}) : null, key)
    const overviewSetting = key === 'community' ? false : key === 'today' ? true : settingEnabled(effective ? (effective.overview || {}) : null, key)
    return {
      key, label, section, inMenu,
      ...(disabledByModule ? { disabledByModule: true } : {}),
      ...(key === 'reports' ? { attendanceReport: inMenu && attendanceReport } : {}),
      ...(key === 'community' ? { headerShortcut: inMenu } : {}),
      overviewShortcut: inMenu === false || overviewSetting === false ? false : inMenu === null || overviewSetting === null ? null : true,
    }
  })
  const swimmerSettings = effective?.swimmer || webappSettings?.swimmer || {}
  const featureSettings = [
    { feature: CLUB_MODULES.evaluation, enabled: modules ? moduleActive(modules.evaluation) : null },
    { feature: 'AI-stöd', enabled: settingEnabled(effective, 'aiEnabled') },
    { feature: 'Veckoplanering i simmarvyn', enabled: settingEnabled(swimmerSettings, 'planning') },
    { feature: 'Dagens pass i simmarvyn', enabled: settingEnabled(swimmerSettings, 'workout') },
    { feature: 'Tävlingsresultat i simmarvyn', enabled: modules ? moduleActive(modules.competition) : settingEnabled(swimmerSettings, 'competition') },
    { feature: 'Utvecklingssamtal i simmarvyn', enabled: modules ? moduleActive(modules.talks) : developmentTalksEnabled },
    { feature: 'Veckans spel i simmarvyn', enabled: modules ? moduleActive(modules.games) : settingEnabled(swimmerSettings, 'games') },
    { feature: 'Pepp och meddelanden i simmarvyn', enabled: settingEnabled(swimmerSettings, 'community') },
    { feature: 'Träningsstjärnor i simmarvyn', enabled: settingEnabled(swimmerSettings, 'stars') },
    { feature: 'Appfeedback för simmare', enabled: settingEnabled(swimmerSettings, 'appFeedback') },
    { feature: 'Simmarens egna peppmeddelanden', enabled: settingEnabled(swimmerSettings, 'customPep') },
    { feature: 'Visuella effekter i simmarvyn', enabled: settingEnabled(effective, 'swimmerEffects') },
    { feature: 'Säsongsteman i simmarvyn', enabled: settingEnabled(effective, 'swimmerThemesEnabled') },
    { feature: 'Info från tränarna', enabled: openChatSettings ? openChatSettings.enabled === true : null, coachOnly: openChatSettings ? openChatSettings.coachOnly === true : null },
    ...(pushSettings ? [{ feature: 'Pushnotiser för klubben', enabled: pushSettings.enabled === true, categories: { coachMessages: pushSettings.coachMessages !== false, privateMessages: pushSettings.privateMessages !== false, developmentTalks: pushSettings.developmentTalks !== false, competitionEntries: pushSettings.competitionEntries !== false, publishedWorkouts: pushSettings.publishedWorkouts !== false }, trainingReminders: { ...pushSettings.checkinReminders } }] : []),
  ]
  return {
    role: coachRoleName(accountRole),
    personalAccount,
    globalNavigationOrPersonalOverride: usesPersonalSettings ? 'personliga menyval för detta konto' : assigned ? 'tilldelade menyval för detta konto' : 'klubbens globala menyval',
    personalSettingsEnabled: usesPersonalSettings,
    menuAndSettingsAreReadOnlyToAssistant: true,
    navigation: nav,
    featureSettings,
  }
}

export function coachAttendanceAnswer(snapshot) {
  const lines = [], destinations = [], hidden = [], disabled = []
  let missingReport = false
  for (const [key, {path, detail}] of Object.entries(COACH_ATTENDANCE_PATHS)) {
    const item = snapshot?.navigation.find(row => row.key === key)
    if (item?.inMenu === false) {
      const label = key === 'followup' ? '**Uppföljning** (Närvaro mot simmål)' : '**Rapporter**'
      if (item.disabledByModule) disabled.push(label)
      else hidden.push(label)
    } else if (item?.attendanceReport === false) {
      missingReport = true
      hidden.push('**Rapporter → Närvaro**')
    } else {
      lines.push('- **' + path + '**. ' + detail)
      if (item?.inMenu) destinations.push(key)
    }
  }
  const paragraphs = []
  if (lines.length) {
    paragraphs.push('I tränarvyn finns närvaron under **Meny → Följa upp**.', lines.join('\n'))
    if (lines.length !== destinations.length) paragraphs.push('Jag kunde inte kontrollera vilka val som syns på ditt konto.')
  }
  if (disabled.length) {
    paragraphs.push('Superadmin behöver aktivera ' + disabled.join(' och ') + ' under Inställningar → Moduler.')
  }
  if (hidden.length) {
    let next = 'Kontrollera Mitt tränarkonto eller be huvudtränaren se över tilldelningen under Tränarkonton.'
    if (!snapshot.personalAccount) next = 'Logga in med ett personligt tränarkonto.'
    else if (missingReport) next = 'Be huvudtränaren kontrollera rapporttypen och dina grupper under Tränarkonton.'
    paragraphs.push(hidden.join(' och ') + ' syns inte för ditt konto. ' + next)
  }
  return { text: paragraphs.join('\n\n'), destinations }
}

export const COACH_ASSISTANT_FEATURE_GUIDE = `Tränarfunktioner och inställningar:\n- Denna guide beskriver Simkolls användarfunktioner; ingen källkod, hemlighet, token, lösenord, PIN eller privat tränar-/simmarprofil lämnas till modellen.
- Aktuell meny och status finns i coachFeatureSettings. navigation.inMenu visar om funktionen finns i tränarmenyn/Verktyg; navigation.overviewShortcut visar om den är en genväg på översikten. “Dold” är inte samma sak som saknad behörighet: menyinställningar ändrar inte roller, serverbehörigheter eller data.
- Huvudtränare och superadmin tilldelar enskilda tränare menyer och genvägar under Tränarkonton. Under Mitt tränarkonto kan tränaren dölja, återställa och ordna sina tilldelade val. Egna val påverkar bara det egna kontot.
- Viktig notis finns vid Bild i Meddelanden → Tränarinfo och i privata tränardialoger. Kräv bekräftelse är ett separat val som är avstängt från början. Bara när det är valt ligger meddelandet överst hos simmaren i Tränarinfo tills simmaren trycker ”Jag har läst och förstått”. Via Visa bekräftelser ser tränaren vilka som återstår. Sett av eller en reaktion räcker inte. Dra inga slutsatser om bekräftelser från pushinställningar eller visningar. Du har ingen bekräftelselista i detta underlag.
- Simkoll Jump är ett spänsttest i tränarvyn under Följa upp. Superadmin aktiverar modulen. Välj simmare, filma ett upphopp på land med båda fötterna synliga och kontrollera frånskjut och landning. Prototypen räknar på telefonen. Resultaten försvinner när du lämnar vyn.
- Använd navigation.section för rubriken i Meny. När flera vyer löser samma uppgift, ge den mest relevanta först och beskriv kort när den andra passar. Markera dolda val och föreslå bara tillgängliga vägar. Förklara behörigheter om användaren frågar eller ett val saknas.
- För frågor om närvarorapporter, ta med både Uppföljning → Närvaro (Närvaro mot simmål per simmare och månad) och Rapporter → Närvaro (sammanställning, markerad frånvaro och periodjämförelse) under Följa upp. Kontrollera inMenu för båda och attendanceReport för rapporttypen. Simmarens egen planerade träning är ett annat mått än simmålet.
- Huvudtränare eller superadmin väljer rapporttyper, grupper och individvy per tränarkonto. Styrelseversionen finns under Verksamhetsrapport. Den visar totalsiffror för minst fem simmare och utelämnar namn och hälsa.
- För frågor om en funktion: använd menyns aktuella svenska namn, berätta var den finns och förklara vad reglaget styr. Ett “okänt” värde betyder att inställningen inte kunde läsas, inte att funktionen är av.
- Du får bara förklara och läsa denna sammanfattning. Du kan aldrig ändra en inställning, göra ett AI-anrop åt användaren, eller lova att ett val har sparats.`
