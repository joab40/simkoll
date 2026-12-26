export const feedbackLimit = 1000
export const feedbackKinds = { feedback:'Feedback', idea:'Idé', bug:'Bugg' }
export const feedbackStatuses = { new:'Ny', progress:'Pågår', done:'Klar' }
export const feedbackAreas = {
  entry:'Startsidan', home:'Simhallen', studio:'Avatar och kläder', world:'Himlabadet',
  center:'Träningscentret', gym:'Gymmet', special:'Specialträning', academy:'Startakademin',
  trial:'Testlopp och dueller', racing:'Lopp i 3D', relay:'Lagkapp', tour:'Tävlingar',
  records:'PB och rekord', club:'Klubbrummet', shop:'Simbutiken', progress:'Mål och utveckling',
  energy:'Energi och belöningar', other:'Annat',
}

export function feedbackArea(screen) {
  if (Object.hasOwn(feedbackAreas, screen)) return screen
  const sections = { splash:'entry', welcome:'entry', create:'studio', bag:'studio', team:'relay',
    calendar:'tour', goals:'progress', start:'academy' }
  return sections[screen] ?? 'other'
}
