// Frozen VR differences from record-snapshot.json, in hundredths [25 m, 50 m].
// A club editing the record book must never change swimmers' race physics.
const gaps={
  freestyle:{50:[267,231],100:[483,528],200:[1094,1023],400:[1754,1422],800:[3124,3200],1500:[6136,5369]},
  backstroke:{50:[301,301],100:[574,553],200:[1245,1122]},
  breaststroke:{50:[342,321],100:[739,725],200:[1298,1272]},
  butterfly:{50:[234,216],100:[503,488],200:[1302,1131]},
  medley:{100:[583,null],200:[1357,1301],400:[2325,2115]},
}

export function paceGap(stroke,distance,pool,percent=100){
  const reference=gaps[stroke]?.[Math.max(50,distance)]?.[pool===50?1:0]??0
  return Math.round(reference*percent/(distance===25?200:100))
}
