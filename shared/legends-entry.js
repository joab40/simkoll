// Angles below the horizontal at first fingertip contact. These are
// coaching targets in the game, shared by the drill and the race rig.
const block=[
  ['blockEntry','Höft till fingertoppar',36.5,31,42,.5,'°'],
  ['blockWindow','Grön zon ±',1.5,1,4,.5,'°'],
]
const wall=[
  ['backEntry','Höft till axlar',32.5,27,38,.5,'°'],
  ['backArm','Underarm',50,45,55,.5,'°'],
  ['backWindow','Grön zon ±',2.5,1,4,.5,'°'],
]
export const entryFields=back=>back?wall:block
export function angleScale(back,settings){
  const fields=entryFields(back)
  const read=([key,,initial])=>settings?.[key]??initial
  const target=read(fields[0]),zone=read(fields.at(-1))
  const range=back?8:10
  return {min:target-range,target,max:target+range,zone,arm:back?read(wall[1]):target}
}

// Keep the forearms steeper than the trunk as the back arches. At the
// default settings 30–35° at the trunk corresponds to 45–55° at the arms.
export function forearmAngle(scale,angle){
  return Math.min(67,angle+28,Math.max(angle+6,scale.arm+2*(angle-scale.target)))
}
export const degrees=value=>String(value).replace('.',',')+'°'
export const entryRange=({target,zone})=>degrees(target-zone).slice(0,-1)+'–'+degrees(target+zone)
