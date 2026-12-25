import { designFor } from '../../shared/legends-outfit.js'

// Each material has a shadow, midtone and highlight. The thumbnails reuse the same layers.
export const skin = [
  ['#c1786b','#ffcfac','#fff0d6'], ['#b25847','#f7a56c','#ffda94'],
  ['#914539','#d77c48','#ffb46f'], ['#683235','#aa5739','#e18a55'], ['#401f2b','#774131','#b36648'],
]
export const hair = [
  ['#91643e','#d6a86a','#f0d195'], ['#421d2f','#884025','#d77f3a'],
  ['#100f25','#27233c','#53567a'], ['#681c37','#d64726','#ff9860'],
  ['#493283','#9565e4','#f2acff'], ['#555781','#b3c9df','#fff9ec'],
  ['#967559','#ceb28c','#ecd8b2'], ['#421828','#783327','#de8461'],
  ['#1a111c','#422721','#a26546'], ['#6b2119','#bd572d','#ffbf67'],
  ['#766354','#aa9680','#d3c4ad'], ['#88532d','#bf8545','#e7ba75'],
]
export const eyes = ['#1484de','#329863','#9c532c','#575385']
export const fabric = [
  ['#093173','#087eea','#4deaff'], ['#790a28','#bd1136','#f84962'],
  ['#44328f','#8846f8','#fb95ff'], ['#056158','#00b994','#85ffd2'],
  ['#9a4c10','#ffae09','#fff082'], ['#20284c','#506288','#e5fbff'], ['#11131e','#252736','#626675'],
]

export function gameFabric(model,part='shirt'){
  const design=designFor(model)
  const color=design[part]
  const dark='#'+color.slice(1).match(/../g).map(hex=>
    Math.round(parseInt(hex,16)*.55).toString(16).padStart(2,'0')).join('')
  return [dark,color,design.trim]
}
export { lensColor } from './goggle-styles.js'
