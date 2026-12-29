import { limit } from '../../shared/legends-face.js'

const accents={
  breath:{opening:-1,fullness:2,smile:-2},
  inhale:{fullness:1,smile:-1},
  effort:{angle:3,height:-2,opening:-2,smile:-4},
  recover:{opening:-2,smile:-1,fullness:1},
  focus:{angle:2,height:-1,opening:-1,smile:-3,fullness:-1},
  win:{smile:4,mouthWidth:1,opening:-1,height:1},
  grumpy:{smile:-5,angle:4,opening:-2,height:-2,mouthWidth:-2},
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
