import { validFace } from './legends-face.js'
import { techSuit } from './legends-tech-suits.js'
import { validSwimClub } from './legends-swim-clubs.js'
import { haircuts, hairColors, hairFinishes } from './legends-hair.js'
import { TIME_STROKES } from './swim-times.js'

import { raceCategory } from './legends-special.js'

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

export const defaultSize=2
// Absent on older avatars. The middle notch keeps the original silhouette.
export const bodyParts = { hands:'Händer', arms:'Armar', thighs:'Lår', belly:'Mage' }
export const neutralPart = 2
const notches = ['−2','−1','Original','+1','+2']
export const appearanceKeys = ['size','beard','hairFinish',...Object.keys(bodyParts)]
export function personalDetails(model) {
  const keys=[...appearanceKeys,'face','swimClub']
  if(model.face || model.eyes!==presets[model.avatar].eyes)keys.push('eyes')
  return Object.fromEntries(keys.filter(key=>Object.hasOwn(model,key)).map(key=>[key,model[key]]))
}
// Cosmetic prints are independent of a cap's training bonus. IDs in
// saved outfits, team snapshots and race replays must never be reordered.
export const goalCap = 23
export const huntCaps = [24,25,26,27]
export const goalLens = 13
export const clubCap = 14
export const capPrints = [15,16,17,18,19,20,21,22]
export const shopCapPrints = [clubCap,...capPrints]
export const options = {
  ...Object.fromEntries(Object.keys(bodyParts).map(key=>[key,notches])),
  hair:haircuts,hairFinish:hairFinishes,
  beard:['Utan','Mustasch','Stubb','Bockskägg','Kort skägg','Helskägg'],
  size:['XS','S','M','L','XL'],
  pool:['25 m inne','50 m ute'], raceSuit:raceSuits.map(suit => suit.name),
  build:['Standard','Bredare axlar','Kompakt','Lång'], suit:['Knälång','Kort','Med ärm','Lagjacka'],
  position:['I pannan','Över ögonen'], pattern:['Blixt','Vågor','Prisma','Panel','Grafit'],
  // Saved profiles and clothing slots use these indices. Append new looks only.
  goggles:['Utan','Isblå','Guld','Violett','Smaragd','Swedish Goggles',
    'Korall','Mint','Glöd','Koppar','Bärnsten','Blå opal','Rök','Solguld'],
  cap:['Utan', 'Blå', 'Marinblå', 'Sverige', 'Vit', 'Eldlejon', 'Guldvarg', 'Svartguld', 'Dino', 'Blågult', 'Tyskland', 'Norge', 'Solnedgång', 'Simkoll Finland', 'Sundsvall 1871',
    'Rödskalle', 'Fiesta', 'Mumien', 'Pumpan', 'Virvel', 'SWE Guld', 'Månresa', 'Retro', 'Stjärnfall',
    'Eldvinge','Norrsken','Korallrev','Havsbris'],
  paddles:['Utan','Paddlar'], resistance:['Utan','Fallskärm','Gummiband'],
  boardColor:['Svart','Röd','Blå'], buoyColor:['Svart','Blåvit'], finColor:['Vit','Svart'],
  board:['Utan','Med platta'], buoy:['Utan','Med dolme'],
  style:['Allround','Sprint','Distans','Tekniker'], avatar:['Nova','Jon','Lisa','Max','Dave'],
  watch:['Utan','Med klocka'], fins:['Utan','Med fenor'],
  skin:['Ljus','Persika','Gyllene','Brun','Mörk'], hairColor:hairColors,
  eyes:['Blå','Grön','Brun','Gråviolett'], color:['Havsblå','Korall','Violett','Mint','Guld','Stål','Svart'],
}

export const presets = [
  { avatar:0, build:2, hair:0, hairColor:2, skin:3, eyes:2, suit:0, pattern:3, color:0, goggles:1 },
  { avatar:1, build:1, hair:2, hairColor:3, skin:0, eyes:1, suit:2, pattern:0, color:0, goggles:0 },
  { avatar:2, build:0, hair:3, hairColor:1, skin:2, eyes:2, suit:0, pattern:3, color:1, goggles:2 },
  { avatar:3, build:3, hair:1, hairColor:2, skin:1, eyes:2, suit:3, pattern:4, color:6, goggles:2 },
  { avatar:4, build:1, hair:1, hairColor:2, skin:3, eyes:2, suit:0, pattern:3, color:6, cap:clubCap, goggles:4, position:1 },
]

// Display order is independent of persistent IDs and the four relay legs.
export const avatarOrder = [0,3,2,1,4]
// Game categories follow the original character ID, never the player's
// personal data or editable features such as hair, clothing and face.
const categories=['Dam','Herr','Dam','Herr','Herr']
export const avatarCategory=avatar=>categories[avatar]
export const playerCategory=model=>raceCategory(model.raceClass)??avatarCategory(model.avatar)

export function relayTeam(members,player) {
  const others = avatarOrder.filter(id=>id!==player.avatar).slice(0,3)
  return [player,...others.map(id=>members[id])]
}
export const initial = { ...presets[0], raceSuit:0, cap:0, watch:0, fins:0, board:0, buoy:0, style:0, position:0, paddles:0, resistance:0, boardColor:0, buoyColor:0, finColor:0 }

export function nicknameForPlayer(input) {
  const name = typeof input === 'string' ? input.trim().normalize('NFC') : ''
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]{0,15}$/u.test(name) ? name : null
}

// Outfits contain only clothing, never identity, training bonuses or shop ownership.
// Compact tuples keep all three slots well inside the model's 2048 byte limit.
export const outfitSlots = ['Träning','Tävling','Klubb']
export const prints = ['plain','wave','bolt','pixel','prism','graphite']
const clothing = ['suit','raceSuit','pattern','color','cap','goggles','position','watch','fins','finColor',
  'paddles','resistance','board','boardColor','buoy','buoyColor']
const color = value => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value)
export const clubTops = {zip:'Halvzip',tee:'T-shirt',hood:'Huvtröja'}
export const clubBottoms = {shorts:'Korta tights',loose:'Shorts'}
const kitColors = ['shirt','shorts','trim','strap','cuff']
const designKeys = [...kitColors,'print','dial','band','clubTop','clubBottom']
export function validDesign(design) {
  return design && typeof design==='object' && !Array.isArray(design) &&
    Object.keys(design).every(key=>designKeys.includes(key)) &&
    (!Object.hasOwn(design,'clubTop') || design.clubTop==='legend' || (typeof design.clubTop==='string' && Object.hasOwn(clubTops,design.clubTop))) &&
    (!Object.hasOwn(design,'clubBottom') || (typeof design.clubBottom==='string' && Object.hasOwn(clubBottoms,design.clubBottom))) &&
    kitColors.every(key=>color(design[key])) &&
    (prints.includes(design.print)||design.print==='aurora'||!!techSuit(design.print)) && [1,2].includes(design.dial) && [0,1,2].includes(design.band)
}
const choice = (field,value) => Number.isInteger(value) && value>=0 && value<options[field].length
function validOutfit(item) {
  return item===null || (Array.isArray(item) && item.length===clothing.length+1 &&
    clothing.every((key,i)=>choice(key,item[i])) && (item.at(-1)===null || validDesign(item.at(-1))))
}
export function saveOutfit(model,index) {
  const outfits = model.outfits?.slice() ?? outfitSlots.map(()=>null)
  outfits[index] = [...clothing.map(key=>model[key]), model.design ?? null]
  return {...model,outfits}
}
export function wearOutfit(model,index) {
  const saved = model.outfits?.[index]
  if (!saved) return model
  const result = {...model}
  clothing.forEach((key,i)=>{result[key]=saved[i]})
  if (saved.at(-1)) result.design=saved.at(-1)
  else delete result.design
  return result
}

export function canWearHuntCaps(model,unlocked=[]){
  const allowed=look=>!huntCaps.includes(look.cap)||unlocked.includes(look.cap)
  return allowed(model)&&outfitSlots.every((_,i)=>allowed(wearOutfit(model,i)))
}
export function canWearTechSuits(model,owned=[]){
  const allowed=look=>!techSuit(look.design?.print)||owned.includes(look.design.print)
  return allowed(model)&&outfitSlots.every((_,i)=>allowed(wearOutfit(model,i)))
}

// Only accept complete, renderable presets. Never accept scores or other extra fields.
const fields = Object.keys(initial)
export function validPlayerModel(model) {
  if (model == null || typeof model !== 'object' || Array.isArray(model)) return false
  if (appearanceKeys.some(key=>Object.hasOwn(model,key) && !choice(key,model[key]))) return false
  if (Object.hasOwn(model,'face') && !validFace(model.face)) return false
  if (Object.hasOwn(model,'swimClub') && !validSwimClub(model.swimClub)) return false
  if (Object.hasOwn(model,'raceClass') && !raceCategory(model.raceClass)) return false
  if (Object.hasOwn(model,'favoriteStroke') && !favoriteStrokes.includes(model.favoriteStroke)) return false
  if (Object.hasOwn(model,'design') && !validDesign(model.design)) return false
  if (Object.hasOwn(model,'outfits') && !(Array.isArray(model.outfits) && model.outfits.length===outfitSlots.length &&
      outfitSlots.every((_,i)=>validOutfit(model.outfits[i])))) return false
  return Object.keys(model).every(key=>fields.includes(key)||appearanceKeys.includes(key)||['raceClass','favoriteStroke','design','outfits','face','swimClub'].includes(key)) &&
    fields.every(field=>Object.hasOwn(model,field) && choice(field,model[field]))
}
