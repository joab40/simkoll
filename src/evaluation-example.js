// Entirely synthetic distributions. Nothing from this example is submitted.
export const sampleRound = {
  from:'2026-02-01', to:'2026-04-30',opened:'2026-05-01',closed:'2026-05-10',
  swimmer:{received:31,total:34}, coach:{received:4,total:4},
}
function multiple(base,...counts) {
  return {...counts,base}
}
export const sampleReport = {
  counts:{
    swimmer:{
      1:[0,2,2,5,14,7,1],2:multiple(31,28,26,17,21,19,10,16,5,10,14,0),3:multiple(30,12,8,2,3,6,5,1,7,1,1,8),
      4:[0,0,2,9,20,0],5:[1,0,4,11,14,1],6:[0,1,3,7,20,0],7:[0,0,1,8,18,3],
      8:[0,1,3,12,15,0],9:[0,1,4,11,14,1],10:[1,1,5,13,9,2],11:[0,0,4,9,16,2],
      12:[0,1,4,11,14,1],13:[2,3,7,10,6,3],14:[1,1,5,12,11,1],15:[0,1,4,12,12,2],16:[0,2,5,13,11,0],
      17:[0,1,1,6,23,0],18:[21,5,2,2,1,0],19:[1,1,2,9,18],20:multiple(30,17,18,6,15,10,3,9,0,1,5,0),
    },
    coach:{
      1:[0,0,0,0,2,2,0],2:multiple(4,4,4,3,4,3,3,3,1,3,3,0),3:multiple(4,0,1,0,1,1,0,0,0,2,0,1),
      4:[0,0,0,2,2,0],5:[0,0,1,1,2,0],6:[0,0,1,2,1,0],7:[0,1,0,2,1,0],
      8:[0,0,1,1,2,0],9:[0,0,0,2,2,0],10:[0,0,0,3,0,1],11:[0,0,0,2,2,0],
      12:[0,0,1,1,2,0],13:[0,1,1,2,0,0],14:[0,0,1,2,1,0],15:[0,0,0,3,1,0],16:[1,1,0,2,0,0],
      17:[0,0,0,2,2,0],18:[1,2,0,1,0,0],19:[0,0,1,1,2],20:multiple(4,2,3,2,2,1,0,1,0,0,1,0),
    },
  },
  usage:{groups:2,profiles:34,active:32,first:31,last:25,reporters:29,reports:497,planners:24},
  notes:{
    benefit:'27 av 31 simmare upplever att de förstår träningen bättre. 18 av 30 prioriterar återkoppling efter passet.',
    barrier:'3 av 31 simmare anger tydlig press. Bara 16 av 28 märker att tränaren tar hänsyn till svaren. Undersök vilka återkopplingsrutiner som fungerar.',
    resources:'Två av fyra tränare tar upp dubbelarbete. Jämför tidsåtgång och kostnad för Simkoll med befintliga rutiner innan ni tar ställning.',
    followup:'Förslag i exemplet är att fortsätta en termin med färre påminnelser. Huvudtränaren följer upp press och återkoppling efter sex veckor. Upprepa enkäten efter ett halvår.',
  },
}
