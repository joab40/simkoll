import { options, presets } from '../../../shared/legends-player.js'
import { browColors, extras, limit, offsets } from '../../../shared/legends-face.js'

export { browColors, limit }
export const subjects = [1, 4, 0, 2, 3]
export const groups = [
  {
    id:'face', label:'Ansikte', title:'Ansiktsform',
    controls:{width:'Bredd', length:'Längd', cheeks:'Kinder', jaw:'Käkbredd', chin:'Hakans längd', chinWidth:'Hakans bredd'},
    styles:{
      Oval:{length:2, cheeks:1, jaw:-2, chinWidth:1},
      Rund:{width:3, length:-3, cheeks:4, jaw:2, chin:-2, chinWidth:2},
      Avlång:{width:-3, length:4, cheeks:-2, chin:2},
      Kantig:{width:2, cheeks:-1, jaw:5, chinWidth:5},
      Hjärta:{width:3, cheeks:2, jaw:-4, chinWidth:-3, chin:1},
    },
  },
  {
    id:'eyes', label:'Ögon', title:'Ögonform', color:'iris',
    controls:{size:'Storlek', space:'Avstånd', slant:'Lutning', opening:'Öppning'},
    styles:{
      Runda:{size:2, opening:4, slant:-1},
      Mandel:{size:1, opening:-3, slant:1},
      Lyfta:{slant:4, opening:-1},
    },
  },
  {
    id:'brows', label:'Bryn', title:'Ögonbryn', color:'browColor',
    controls:{thickness:'Tjocklek', height:'Höjd', arch:'Båge', angle:'Vinkel'},
    styles:{
      Raka:{arch:-4, angle:-1, thickness:1},
      Välvda:{arch:4, height:1, thickness:-1},
      Markerade:{thickness:4, angle:3, height:-1},
    },
  },
  {
    id:'nose', label:'Näsa', title:'Näsform',
    controls:{noseWidth:'Bredd', noseLength:'Längd', tip:'Nässpets'},
    styles:{
      Kort:{noseLength:-4, noseWidth:-1, tip:1},
      Rund:{noseWidth:4, noseLength:-1, tip:-1},
      Smal:{noseWidth:-4, noseLength:2},
      Uppåt:{noseLength:-1, tip:4},
    },
  },
  {
    id:'mouth', label:'Mun', title:'Munform',
    controls:{mouthWidth:'Bredd', fullness:'Fyllighet', smile:'Mungipor', mouthHeight:'Höjd'},
    styles:{
      Mjuk:{fullness:3, mouthWidth:-2, smile:1},
      Bred:{mouthWidth:4, fullness:-1},
      Leende:{mouthWidth:2, smile:5},
    },
  },
  {
    id:'details', label:'Detaljer', title:'Detaljer',
    controls:{ears:'Öronstorlek', earHeight:'Öronhöjd'},
    extras:{freckles:'Extra fräknar', mole:'Födelsemärke', dimple:'Smilgrop'},
  },
]

export function playerFace(model){
  return faceValues(model.avatar,{...model.face,iris:model.eyes})
}

// Only the appearance fields cross the boundary from the editor to the game.
export function applyFace(model,input){
  const values=faceValues(model.avatar,input)
  const next={...model,eyes:values.iris}
  const face={v:1}
  for(const key of [...offsets,...extras,'browColor'])if(values[key])face[key]=values[key]
  if(Object.keys(face).length>1)next.face=face
  else delete next.face
  return next
}

export function faceValues(avatar, input) {
  const values = {}
  for(const key of offsets){
    const value = input?.[key]
    values[key] = Number.isInteger(value) ? Math.min(limit, Math.max(-limit,value)) : 0
  }
  for(const key of extras)values[key] = input?.[key]===true
  const valid = (value, colors)=>Number.isInteger(value) && value>=0 && value<colors.length
  values.iris = valid(input?.iris, options.eyes) ? input.iris : presets[avatar].eyes
  values.browColor = valid(input?.browColor, browColors) ? input.browColor : 0
  return values
}

export function sameFace(a,b){
  return Object.keys(a).every(key=>a[key]===b[key])
}

export function applyStyle(values,group,style={}){
  const next = {...values}
  for(const key of Object.keys(group.controls))next[key] = style[key] ?? 0
  return next
}

export function randomFace(avatar,random=Math.random){
  const values = faceValues(avatar)
  const pick = arr=>arr[Math.floor(random()*arr.length)]
  for(const group of groups){
    const style = pick(Object.values(group.styles || {}))
    for(const key of Object.keys(group.controls)){
      values[key] = (style?.[key] ?? 0) + Math.round((random()-0.5)*5)
    }
  }
  values.iris = pick([0,1,2,3])
  values.browColor = pick([0,0,2,3,4])
  for(const key of extras)values[key] = random()<.25
  return faceValues(avatar,values)
}

// Consecutive changes from one pointer gesture count as a single undo.
export function beginDraft(avatar, saved) {
  const current = faceValues(avatar,saved)
  return {current, saved:current, past:[], future:[], gesture:null}
}
export function editDraft(draft, action, values, gesture=null){
  const {current, past, future} = draft
  if(action==='save')return {...draft,saved:current,gesture:null}
  if(action==='undo')return !past.length ? draft : {
    ...draft, current:past.at(-1), past:past.slice(0,-1), future:[current,...future], gesture:null,
  }
  if(action==='redo')return !future.length ? draft : {
    ...draft, current:future[0], past:[...past,current], future:future.slice(1), gesture:null,
  }
  if(sameFace(current,values))return draft
  const merge = gesture!==null && gesture===draft.gesture
  return {
    ...draft, current:values, gesture, future:[],
    past:merge ? past : [...past.slice(-59),current],
  }
}
