import { limit } from '../../shared/legends-face.js'

const accents={
  focus:{angle:2,height:-1,opening:-1,smile:-3,fullness:-1},
  win:{smile:4,mouthWidth:1,opening:-1,height:1},
  rest:{opening:-3,angle:-1,height:-1,smile:-4,fullness:-3},
}

// Relative offsets keep expressions local to the pose, including when a
// swimmer has already personalised the eyes, mouth or eyebrows.
export function expressiveModel(model,mood){
  if(!Object.hasOwn(accents,mood))return model
  const face={v:1,...model.face}
  for(const [key,delta] of Object.entries(accents[mood])){
    face[key]=Math.max(-limit,Math.min(limit,(face[key]??0)+delta))
  }
  return {...model,face}
}
