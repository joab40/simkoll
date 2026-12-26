// Permanent IDs are shared by accounts, team snapshots and replay models.
export const haircuts=[
  'Knut','Kort','Lockigt','Långt','Snagg','Sidbena','Afro','Hästsvans','Mohikan','Två knutar',
  'Low fade','Kort sidbena','Sportkort','Rak lugg','Luftig lugg','Uppkammat',
  'Mittbena','Flow','Hockeyfrilla','Backslick','Page',
  'Långt rakt','Självfall','Uppklippt','Långa lockar',
  'Lösa lockar','Curly fade','Twists','Lös knut','Gymnastknut','Låg svans','Halvuppsatt',
  'Fiskben','Två flätor','Box braids','Cornrows',
  'Low taper','Wolf cut','Gardinlugg','Fransk bob',
]
// Keep the full catalogue above for saved players, outfits and replays.
export const salonCuts=original=>[original,19,11,16,17,14,26,22,21,29,30,32]
export const hairShape=id=>({
  close:[4,10,11,12,13,14,15,19,26,35,36].includes(id),
  curls:[2,6,24,25,26,27,28].includes(id),
  buns:[9,33].includes(id)?2:[0,28,29,31].includes(id)?1:0,
  length:([3,7,21,22,23,24,30,31,32,33,34,37,38].includes(id)?2:[17,18,20,27,35,39].includes(id)?1:0),
})
export const hairColors=['Blond','Brun','Svart','Röd','Lila','Silver','Sandblond','Kastanj','Espresso','Koppar','Askblond','Honung']
export const hairFinishes=['Naturligt','Slingor','Mörk botten','Solblekt']
