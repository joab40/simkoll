import { shortDate } from '../shared/legends-tour-season.js'

export const seconds=n=>(Math.abs(n)/100).toFixed(2).replace('.',',')+' s'
export const medals=['','Guld','Silver','Brons']
export const kind={tour:'Sverigetouren',km:'KM',relay:'Lagkapp'}
export function headline({line,place,improvement},mine=false){
  if(line?.gap<0)return improvement&&line.gap+improvement<0?(mine?'sänkte ditt pers igen!':'sänkte sitt pers igen!'):'slog klubbrekordet!'
  if(line)return line.gap===0?'tangerade klubbrekordet!':'är nära klubbrekordet'
  if(improvement)return 'satte nytt pers!'
  if(place)return 'tog '+medals[place].toLowerCase()+'!'
  return 'visar fin form'
}

export function eventStatus(item){
  if(item.kind==='relay')return 'Till söndag 23.59'
  return item.closes?'Öppet till '+shortDate(item.closes):item.status
}
