// Permanent IDs are shared by accounts, team snapshots and replay models.
export const haircuts=[
  'Knut','Kort','Lockigt','Långt','Snagg','Sidbena','Afro','Hästsvans','Mohikan','Två knutar',
  'Low fade','Kort sidbena','Sportkort','Rak lugg','Luftig lugg','Uppkammat',
  'Mittbena','Flow','Hockeyfrilla','Bakåtkammat','Page',
  'Långt rakt','Självfall','Uppklippt','Långa lockar',
  'Lösa lockar','Curly fade','Twists','Lös knut','Hög knut','Låg svans','Halvuppsatt',
  'Fiskben','Två flätor','Box braids','Cornrows',
  'Low taper','Wolf cut','Gardinlugg','Fransk bob',
]
export const nordicCuts=[11,14,16,17,20,21,22,30]
export const modernCuts=[36,13,25,26,37,38,39,28]
export const hairGroups={
  Kort:[1,4,10,11,12,13,14,15,36],
  Mellan:[5,8,16,17,18,19,20,39],
  Långt:[21,22,23,24,37,38],
  Lockar:[2,6,25,26,27],
  Uppsatt:[0,7,9,28,29,30,31],
  Flätor:[3,32,33,34,35],
}
export const hairGroup=id=>Object.keys(hairGroups).find(key=>hairGroups[key].includes(id))
export const hairShape=id=>({
  close:[4,10,11,12,13,14,15,19,26,35,36].includes(id),
  curls:[2,6,24,25,26,27,28].includes(id),
  buns:[9,33].includes(id)?2:[0,28,29,31].includes(id)?1:0,
  length:([3,7,21,22,23,24,30,31,32,33,34,37,38].includes(id)?2:[17,18,20,27,35,39].includes(id)?1:0),
})
export const hairColors=['Blond','Brun','Svart','Röd','Lila','Silver','Sandblond','Kastanj','Espresso','Koppar','Askblond','Honung']
export const hairFinishes=['Naturligt','Slingor','Mörk botten','Solblekt']
