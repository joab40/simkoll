// Version 1 stores only non-default adjustments. Iris colour already lives
// in model.eyes. A missing face is the original artwork, including old saves.
export const limit=5
export const browColors=['Original','Sand','Koppar','Brun','Svart']
export const offsets=[
  'width','length','cheeks','jaw','chin','chinWidth',
  'size','space','slant','opening','thickness','height','arch','angle',
  'noseWidth','noseLength','tip','mouthWidth','fullness','smile','mouthHeight',
  'ears','earHeight',
]
export const extras=['freckles','mole','dimple']

export function validFace(face){
  if(!face || typeof face!=='object' || Array.isArray(face) || face.v!==1)return false
  return Object.entries(face).every(([key,value])=>{
    if(key==='v')return true
    if(extras.includes(key))return typeof value==='boolean'
    if(!Number.isInteger(value))return false
    if(key==='browColor')return value>=0 && value<browColors.length
    return offsets.includes(key) && Math.abs(value)<=limit
  })
}
