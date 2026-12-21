import { TIME_STROKES } from './swim-times.js'

// The favorite is optional on saves made before the stroke picker.
export const favoriteStrokes = ['breaststroke', 'butterfly', 'backstroke', 'freestyle', 'medley']
export const strokeName = id => TIME_STROKES[id]

// Choice indices are persisted on swimmer accounts and in older browser teams. Append new choices at the end.
export const raceSuits = [
  { name:'Allround', material:'Stretchväv med kolfiberband', compression:3, flex:4, detail:'Balanserat stöd för medeldistans och flera simsätt.' },
  { name:'Sprint', material:'Tät kolfiberväv med dubbla stödband', compression:5, flex:2, detail:'Fast känsla över låren för korta lopp med explosiv benspark.' },
  { name:'Flex', material:'Elastisk TPU-väv med flexibla höftpaneler', compression:4, flex:5, detail:'Plats för bröstsimsparken och byten av simsätt i medley.' },
  { name:'Distans', material:'Lätt stretchväv med få sömmar', compression:2, flex:5, detail:'Mjukare tryck över benen för långa frisimslopp.' },
]

export const options = {
  pool:['25 m inne','50 m ute'], raceSuit:raceSuits.map(suit => suit.name),
  build:['Standard','Bredare axlar','Kompakt','Lång'], hair:['Knut','Kort','Lockigt','Långt'], suit:['Knälång','Kort','Med ärm','Lagjacka'],
  position:['I pannan','Över ögonen'], pattern:['Blixt','Vågor','Prisma','Panel','Grafit'], goggles:['Utan','Isblå','Guld','Violett','Smaragd'], cap:['Utan', 'Blå', 'Marinblå', 'Sverige', 'Vit', 'Eldlejon', 'Guldvarg', 'Svartguld', 'Dino', 'Blågult', 'Tyskland', 'Norge', 'Solnedgång'],
  paddles:['Utan','Paddlar'], resistance:['Utan','Fallskärm','Gummiband'],
  boardColor:['Svart','Röd','Blå'], buoyColor:['Svart','Blåvit'], finColor:['Vit','Svart'],
  board:['Utan','Med platta'], buoy:['Utan','Med dolme'],
  style:['Allround','Sprint','Distans','Tekniker'], avatar:['Nova','Leo','Lia','Ren'],
  watch:['Utan','Med klocka'], fins:['Utan','Med fenor'],
  skin:['Ljus','Persika','Gyllene','Brun','Mörk'], hairColor:['Blond','Brun','Svart','Röd','Lila','Silver'],
  eyes:['Blå','Grön','Brun','Gråviolett'], color:['Havsblå','Korall','Violett','Mint','Guld','Stål','Svart'],
}

export const presets = [
  { avatar:0, build:2, hair:0, hairColor:2, skin:3, eyes:2, suit:0, pattern:3, color:0, goggles:1 },
  { avatar:1, build:1, hair:2, hairColor:3, skin:0, eyes:1, suit:2, pattern:0, color:0, goggles:0 },
  { avatar:2, build:0, hair:3, hairColor:1, skin:2, eyes:2, suit:0, pattern:3, color:1, goggles:2 },
  { avatar:3, build:3, hair:1, hairColor:2, skin:1, eyes:2, suit:3, pattern:4, color:6, goggles:2 },
]
export const initial = { ...presets[0], raceSuit:0, cap:0, watch:0, fins:0, board:0, buoy:0, style:0, position:0, paddles:0, resistance:0, boardColor:0, buoyColor:0, finColor:0 }

export function nicknameForPlayer(input) {
  const name = typeof input === 'string' ? input.trim().normalize('NFC') : ''
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{0,15}$/u.test(name) ? name : null
}

// Only accept complete, renderable presets. Never accept scores or other extra fields.
const fields = Object.keys(initial)
export function validPlayerModel(model) {
  if (model == null || typeof model !== 'object' || Array.isArray(model)) return false
  const hasFavorite = Object.hasOwn(model,'favoriteStroke')
  if (hasFavorite && !favoriteStrokes.includes(model.favoriteStroke)) return false
  return Object.keys(model).length === fields.length + Number(hasFavorite) && fields.every(field =>
      Object.hasOwn(model,field) && Number.isInteger(model[field]) && model[field] >= 0 && model[field] < options[field].length)
}
