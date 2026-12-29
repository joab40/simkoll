// Both swimmers choose from the same short lines. Only indices cross the wire.
export const meetingsToLearn=3
export const hangoutRounds=[
  {question:'Vilket simsätt tar du till en öde ö?',answers:['Frisim i full fart!','Ryggsim i solen','Fjäril hela vägen!']},
  {question:'Vad vill du ha som lagmaskot?',answers:['En haj i badmössa','En bläckfisk med fenor','En anka med simglasögon']},
  {question:'Hur firar vi efter lagkappen?',answers:['Vi flexar!','Vi vinkar till publiken!','Armarna i luften!'],poses:['flex','wave','cheer']},
]
// Keep the final celebration in the same slot for every set. An active
// conversation keeps its original questions when both players count it.
const meetings=[
  hangoutRounds,
  [
    {question:'Vad bjuder du laget på efter loppet?',answers:['En hög pannkakor!','Glass i stora lass','Tacos med extra allt']},
    {question:'Vilken superkraft väljer du?',answers:['Raketfötter!','Prata med delfiner','En osynlig simmössa']},
    hangoutRounds.at(-1),
  ],
  [
    {question:'Vad packar vi till träningslägret?',answers:['Kortleken','En jättestor badanka','Högtalaren såklart!']},
    {question:'Vart går nästa lagresa?',answers:['Till ett korallrev','En pool på månen!','Världens längsta rutschkana']},
    hangoutRounds.at(-1),
  ],
]
export function questionsFor(meeting){
  return meetings[meeting%meetings.length]||hangoutRounds
}
