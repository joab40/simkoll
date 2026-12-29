import { shopCapPrints, defaultSize, personalDetails, presets, wearOutfit, saveOutfit } from './legends-player.js'
import { techSuit } from './legends-tech-suits.js'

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
  if('suit' in changes && next.design?.clubTop){
    next.design={...next.design}
    delete next.design.clubTop
  }
  if(!('color' in changes || 'pattern' in changes))return next
  const design={...designFor(next)}
  if('color' in changes){
    const [shirt,shorts,trim]=colors[changes.color]
    Object.assign(design,{shirt,shorts,trim})
  }
  if('pattern' in changes)design.print=legacyPrints[changes.pattern]
  return {...next,design}
}
export function kitChoice(model,field) {
  if(field==='size')return model.size??defaultSize
  if(field==='suit' && model.design?.clubTop)return -1
  if(!model.design)return model[field]
  const {shirt,shorts,trim,print}=model.design
  if(field==='pattern')return legacyPrints.indexOf(print)
  if(field==='color')return colors.findIndex(([a,b,c])=>shirt===a && shorts===b && trim===c)
  return model[field]
}

// Try a different base without losing the kit, personal bests or saved looks.
export function changeSwimmer(model,avatar) {
  if(model.avatar===avatar)return model
  const {skin,eyes,hair,hairColor,build}=presets[avatar]
  return {...model,avatar,skin,eyes,hair,hairColor,build,...personalDetails(model),design:designFor(model)}
}
// Older looks can have both a club top and the original shirt in suit.
// Read them as a single choice. Only swimming cuts 0 and 1 belong underneath.
export function deckTop(model) {
  return model.design?.clubTop ?? (model.suit===3?'jacket':model.suit===2?'shirt':'swim')
}
export function wearTop(model,top) {
  if(top==='jacket'||top==='shirt')return selectKit(model,{suit:top==='jacket'?3:2})
  if(top==='swim')return selectKit(model,{suit:model.suit===1?1:0})
  return customize(model,{clubTop:top})
}
export function swimwearOnly(model) {
  const next=wearTop(model,'swim')
  return next.design?.clubBottom?customize(next,{clubBottom:null}):next
}
// A swimsuit replaces the bottoms. Only an explicit change of deck clothing
// (e.g. "Bara badkläder") should remove a hoodie, T-shirt or jacket.
export function wearSwimwear(model,design){
  return customize(model,{...design,clubBottom:null})
}
export function collarGoggles(model) {
  const top=deckTop(model)
  return top==='zip'||top==='jacket'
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
  const changingTop='clubTop' in patch && (patch.clubTop || model.design?.clubTop)
  return {...model,...(changingTop && model.suit>=2 && {suit:0}),cap,goggles,position,watch:watch?1:0,
    design:{...colors,print:pattern,dial:watch||designFor(model).dial}}
}

// These cosmetic combinations carry no powers. The training engine alone checks
// purchased products, levels and the one active bonus per exercise.
const editions = {
  swim:[12,4,6,7,8], cap:[1,9,6,5], watch:[0,1,1,2], fins:[0,1,0,1],
  suit:['plain','wave','prism','bolt'], wraps:[0,1,2,2], band:[0,1,1,2],
}
export function wearable(item) {
  return !!item && (item.icon==='tech'||Object.hasOwn(editions,item.icon))
}
export const editionFor=item=>editions[item.icon]?.[Number(item.id.split('-')[1])]
export const isSwimwear=item=>item?.icon==='suit'||item?.icon==='tech'
export function swimwearDesign(item){
  const tech=item.icon==='tech'
  const base=tech?item.base:raceColors[Number(item.id.split('-')[1])]
  return {shirt:base,shorts:base,pattern:tech?item.id:editionFor(item),trim:item.color}
}
export function removeTechSuit(model){
  const plain=look=>techSuit(look.design?.print)?customize(look,starterKits(look.avatar)[0].design):look
  const current=plain(model)
  if(!model.outfits?.[1])return current
  return {...current,outfits:saveOutfit(plain(wearOutfit(model,1)),1).outfits}
}
// Shop changes to race wear belong to the race slot. Leave the swimmer's
// everyday clothes and other saved styles alone.
export function shopOutfit(model,item,body){
  if(item.icon!=='tech')return wearProduct(model,item,body.capPrint)
  const race=wearOutfit(model,1)
  if(body.remove&&race.design?.print!==item.id)
    throw Object.assign(new Error('Dräkten för lopp har ändrats. Öppna Simbutiken igen.'),{status:409})
  const look={...race,outfits:undefined}
  const next=body.remove?removeTechSuit(look):wearProduct(look,item)
  const outfits=saveOutfit({...next,outfits:model.outfits},1).outfits
  return {...model,outfits}
}
export function wearProduct(model,item,capPrint) {
  if(!wearable(item)) return model
  const tier=Number(item.id.split('-')[1])
  const choice=editionFor(item)
  switch(item.icon) {
    case 'tech': {
      const fit=look=>wearSwimwear({...look,suit:look.suit===1?0:look.suit,raceSuit:item.profile},swimwearDesign(item))
      const fitted=fit(model)
      // Keep the cap, goggles and accessories of an existing race outfit.
      if(model.outfits?.[1])fitted.outfits=saveOutfit(fit(wearOutfit(model,1)),1).outfits
      return fitted
    }
    case 'swim': return {...model,goggles:choice,position:tier===4?0:1}
    case 'cap': return {...model,cap:shopCapPrints.includes(capPrint)?capPrint:choice}
    case 'fins': return {...model,fins:1,finColor:choice}
    case 'suit': return wearSwimwear(model,swimwearDesign(item))
    case 'watch': return customize(model,{watch:choice,strap:item.color})
    case 'band':
    case 'wraps': return customize(model,{band:choice,cuff:item.color})
  }
}
