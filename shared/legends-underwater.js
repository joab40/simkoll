import { skillCurve } from './legends-special.js'

// Use the same stroke credits and development curve as swimBenefit.
// Only the two general skills transfer between strokes.
export function underwaterLevel(skills,stroke,fallback=0){
  const points=skills?.special?.[stroke]
  const specific=id=>skillCurve(points?.[id]||0,skills?.strokeCurve?.pace)
  const score=id=>Math.min(100,Math.max(0,skills?.[id]??fallback))
  return Math.round(30*specific('under')+25*specific('kick')+10*specific('timing')+
    .2*score('technique')+.15*score('line'))
}

export function progressUnderwaterLevel(progress,stroke){
  const scores=Object.fromEntries((progress?.scores||[]).map(s=>[s.id,s.value]))
  return underwaterLevel({...scores,special:progress?.special,strokeCurve:progress?.strokeCurve},stroke)
}

export const underwaterFields=[
  ['underDrive','Extra fart från kickarna',37,0,55,1,'cm/s'],
  ['underLoss','Farttapp vid grundnivå',22,4,32,1,'%'],
  ['underAngle','Uppgångsvinkel vid full nivå',8,5,12,1,'°'],
  ['underPeak','Full undervattensteknik vid nivå',100,50,100,5,'p'],
]
const defaults=Object.fromEntries(underwaterFields.map(([key,,value])=>[key,value]))

export function underwaterProfile(level,settings){
  const u=Math.max(0,Math.min(1,level/(settings?.underPeak??defaults.underPeak)))
  const loss=settings?.underLoss??defaults.underLoss
  const angle=settings?.underAngle??defaults.underAngle
  const maxDrive=(settings?.underDrive??defaults.underDrive)/100
  return {u,maxDrive,drive:u*maxDrive,loss:(loss+(4-loss)*u)/100,
    angle:angle+5*(1-u),bend:1.24-.46*u,wave:.78+.32*u}
}
