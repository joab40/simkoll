import { shopCapPrints, defaultSize, personalDetails, presets } from './legends-player.js'

// One source of truth for the cover, clothing editor, shop preview and purchase.
// Old accounts keep their indexed colours and prints until the first custom edit.
export const clubColors = [
  ['#102960','#102960','#00deee'],
  ['#182f70','#0645d8','#ffffff'],
  ['#ad0031','#ad0031','#ffb9cf'],
  ['#ffffff','#242735','#eb1429'],
  ['#0645d8','#242735','#00bce9'],
]
export function starterKits(avatar) {
  return [
    ['Original', ...clubColors[avatar]],
    ['Lagun', '#064652', '#043849', '#4dfadc'],
    ['Glöd', '#292735', '#201f30', '#ff7247'],
  ].map(([name,shirt,shorts,trim])=>({name,design:{shirt,shorts,trim,pattern:'plain'}}))
}
const raceColors = ['#182f70','#0645af','#522383','#161c33']
const colors = [
  ['#182f70','#0645d8','#57ebff'],['#b10935','#861134','#ffb9cf'],['#6328ae','#984aff','#ff9df1'],
  ['#056158','#00b994','#85ffd2'],['#ad5d0d','#ffae09','#fff082'],['#36466a','#506288','#e5fbff'],['#151829','#242735','#9cacc6'],
]
const legacyPrints = ['bolt','wave','prism','plain','graphite']
export function designFor(model) {
  if(model.design) return model.design
  const preset = presets[model.avatar]
  const [shirt, shorts, trim] = model.color===preset.color ? clubColors[model.avatar] : colors[model.color]
  return {shirt,shorts,trim,print:model.pattern===preset.pattern?'plain':legacyPrints[model.pattern],
    dial:1,band:0,strap:'#242735',cuff:'#05c7bb'}
}
// The original kit shortcuts must never discard custom straps or patterns.
export function selectKit(model,changes) {
  const next={...model,...changes}
  if(!('color' in changes || 'pattern' in changes))return next
  const design={...designFor(model)}
  if('color' in changes){
    const [shirt,shorts,trim]=colors[changes.color]
    Object.assign(design,{shirt,shorts,trim})
  }
  if('pattern' in changes)design.print=legacyPrints[changes.pattern]
  return {...next,design}
}
export function kitChoice(model,field) {
  if(field==='size')return model.size??defaultSize
  if(!model.design)return model[field]
  const {shirt,shorts,trim,print}=model.design
  if(field==='pattern')return legacyPrints.indexOf(print)
  if(field==='color')return colors.findIndex(([a,b,c])=>shirt===a && shorts===b && trim===c)
  return model[field]
}

// Try a different base without losing the kit, personal bests or saved looks.
export function changeSwimmer(model,avatar) {
  if(model.avatar===avatar)return model
  const {skin,eyes,hair,hairColor,build,suit}=presets[avatar]
  return {...model,avatar,skin,eyes,hair,hairColor,build,suit,...personalDetails(model),design:designFor(model)}
}
// The resting position of the goggles follows the outermost garment.
export function collarGoggles(model) {
  return model.design?.clubTop ? model.design.clubTop==='zip' : model.suit===3
}
export function kitFor(model) {
  const {print,dial,...design}=designFor(model)
  return {...design,pattern:print,watch:model.watch?dial:0,cap:model.cap,goggles:model.goggles,position:model.position}
}
export function customize(model,patch) {
  const kit={...kitFor(model),...patch}
  const {pattern,watch,cap,goggles,position,...colors}=kit
  if(!colors.clubTop)delete colors.clubTop
  if(!colors.clubBottom)delete colors.clubBottom
  return {...model,cap,goggles,position,watch:watch?1:0,
    design:{...colors,print:pattern,dial:watch||designFor(model).dial}}
}

// These cosmetic combinations carry no powers. The training engine alone checks
// purchased products, levels and the one active bonus per exercise.
const editions = {
  swim:[12,4,6,7,8], cap:[1,9,6,5], watch:[0,1,1,2], fins:[0,1,0,1],
  suit:['plain','wave','prism','bolt'], wraps:[0,1,2,2], band:[0,1,1,2],
}
export function wearable(item) {
  return !!item && Object.hasOwn(editions,item.icon)
}
export const editionFor=item=>editions[item.icon]?.[Number(item.id.split('-')[1])]
export function wearProduct(model,item,capPrint) {
  if(!wearable(item)) return model
  const tier=Number(item.id.split('-')[1])
  const choice=editionFor(item)
  switch(item.icon) {
    case 'swim': return {...model,goggles:choice,position:tier===4?0:1}
    case 'cap': return {...model,cap:shopCapPrints.includes(capPrint)?capPrint:choice}
    case 'fins': return {...model,fins:1,finColor:choice}
    case 'suit': return customize(model,{shirt:raceColors[tier],shorts:raceColors[tier],pattern:choice,trim:item.color})
    case 'watch': return customize(model,{watch:choice,strap:item.color})
    case 'band':
    case 'wraps': return customize(model,{band:choice,cuff:item.color})
  }
}
