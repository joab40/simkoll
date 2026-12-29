import { capOrder } from '../caps.js'
import { goalCap, goalLens, huntCaps, options } from '../../../shared/legends-player.js'

// Editing state. The saved model only receives validated choices via customize().
export const palette = {
  '#182f70':'Marinblå', '#0645d8':'Kungsblå', '#05c7bb':'Turkos', '#f13c53':'Korall',
  '#ffbb19':'Guld', '#984aff':'Violett', '#242735':'Grafit', '#ffffff':'Vit',
}
export const patterns = {plain:'Utan', wave:'Vågor', bolt:'Blixt', pixel:'Pixel', prism:'Prisma', graphite:'Grafit'}
export const watches = ['Utan', 'Digital', 'Analog']
export const bands = ['Utan', 'Smalt', 'Brett']
export const original = {
  shirt:'#182f70', shorts:'#0645d8', trim:'#ffffff',
  pattern:'plain', cap:0, goggles:0, position:0,
  watch:0, strap:'#242735', band:0, cuff:'#05c7bb',
}

export function randomKit(random = Math.random) {
  const pick = items => items[Math.floor(random()*items.length)]
  const colors = Object.keys(palette)
  const shirt = pick(colors)
  const trim = pick(colors.filter(color => color !== shirt))
  return {
    shirt, shorts:pick([shirt, '#242735', pick(colors)]), trim,
    pattern:pick(Object.keys(patterns)), cap:pick([0,...capOrder.filter(i=>i!==goalCap&&!huntCaps.includes(i))]), goggles:pick(options.goggles.map((_,i) => i).filter(i=>i!==goalLens)),
    position:pick([0,1]), watch:pick([0,1,2]), strap:trim, band:pick([0,1,2]), cuff:trim,
  }
}

export function wardrobe(history, action) {
  if (action === 'undo') return history.length > 1 ? history.slice(0,-1) : history
  const last = history.at(-1)
  if (Object.keys(action).every(key => last[key] === action[key])) return history
  return [...history.slice(-29), {...last, ...action}]
}
