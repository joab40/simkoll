// Angles below the horizontal at first fingertip contact. These are
// coaching targets in the game, shared by the drill and the race rig.
const block=[
  ['blockEntry','Höft till fingertoppar',36.5,31,42,.5,'°'],
  ['blockWindow','Grön zon ±',1.5,1,4,.5,'°'],
]
const wall=[
  ['backEntry','Höft till axlar',32.5,27,38,.5,'°'],
  ['backArm','Underarm',50,45,55,.5,'°'],
  ['backWindow','Grön zon ±',2.5,1,4,.5,'°'],
]
export const entryFields=back=>back?wall:block
export const flightFields=[
  ['legSweep','Bakre benets extra lyft',22,0,27,1,'°'],
  ['legGather','Tidigare bensamling',35,0,65,5,'ms'],
  ['sweepPeak','Startnivå för fullt svep',100,50,100,5,'p'],
]
export const backFlightFields=[
  ['backLift','Extra höftlyft vid frånskjut',11,0,13,1,'cm'],
  ['backArch','Extra båge i luften',16,0,18,1,'°'],
  ['backFollow','Tätare ingång från hand till fot',26,0,28,1,'cm'],
  ['backPeak','Startnivå för full ryggstart',100,50,100,5,'p'],
]

// Store only the movement level on the race clock. It never feeds back
// into the race time, training rewards or the target entry angle.
export function startLevel(skills,fallback=0){
  const score=id=>Math.min(100,Math.max(0,Number.isFinite(skills?.[id])?skills[id]:fallback))
  return Math.round((65*score('start')+20*score('power')+15*score('technique'))/100)
}
export const progressStartLevel=progress=>startLevel(Object.fromEntries(
  (progress?.scores??[]).map(({id,value})=>[id,value])))

// Labels describe the continuous motion, never a jump in pose or speed.
export const sweepProgress=(level,settings)=>Math.min(1,Math.max(0,level||0)/(settings?.sweepPeak??100))
export const backProgress=(level,settings)=>Math.min(1,Math.max(0,level||0)/(settings?.backPeak??100))
export function backCue(level,settings){
  if(settings?.backLift===0&&settings.backArch===0&&settings.backFollow===0)return 'Ryggstartens progression är avstängd i Balansstudion.'
  const u=backProgress(level,settings)
  if(u<=.25)return 'Frånskjut · Följ höften när fötterna lämnar väggen.'
  if(u<=.5)return 'Höftlyft · Se hur höften leder rörelsen upp ur vattnet.'
  if(u<=.75)return 'Båge · Följ höften när armarna sträcks bakåt över huvudet.'
  if(u<=.9)return 'Ingång · Händerna bryter ytan först. Följ sedan hälarna.'
  return 'Samlad ingång · Jämför var händerna och fötterna bryter vattenytan.'
}
export function sweepCue(level,settings){
  if(settings?.legSweep===0)return 'Bensvepet är avstängt i Balansstudion.'
  const u=sweepProgress(level,settings)
  if(u<=.25)return 'Grundstart · Se hur bakre foten lämnar kilen först.'
  if(u<=.5)return 'Tydligare bensvep · Följ bakre foten när främre benet trycker ifrån.'
  if(u<=.75)return 'Högre bensvep · Bakre benet lyfter medan armarna går fram.'
  if(u<=.9)return 'Bensamling · Följ hur fötterna närmar sig varandra i luften.'
  return 'Elitstart · Se hur benen samlas och kroppen sträcks ut före ingången.'
}

// Old results lack levels and retain their original motion.
export function motionSnapshot(row){
  const levels={}
  for(const key of ['startLevel','turnLevel']){
    if(Number.isInteger(row?.[key])&&row[key]>=0&&row[key]<=100)levels[key]=row[key]
  }
  if(row?.underLevels){
    const saved={}
    for(const stroke of ['freestyle','backstroke','breaststroke','butterfly']){
      const value=row.underLevels[stroke]
      if(Number.isInteger(value)&&value>=0&&value<=100)saved[stroke]=value
    }
    if(Object.keys(saved).length)levels.underLevels=saved
  }
  return levels
}

export function angleScale(back,settings){
  const fields=entryFields(back)
  const read=([key,,initial])=>settings?.[key]??initial
  const target=read(fields[0]),zone=read(fields.at(-1))
  const range=back?8:10
  return {min:target-range,target,max:target+range,zone,arm:back?read(wall[1]):target}
}

// Validate a half-degree tap against the widest possible published start
// profile, including starts completed while a new target was published.
export function entryAngleAllowed(angle,back){
  const [id,,,min,max]=entryFields(back)[0]
  return Number.isFinite(angle)&&Number.isInteger(2*angle)&&
    angle>=angleScale(back,{[id]:min}).min&&angle<=angleScale(back,{[id]:max}).max
}

// Keep the forearms steeper than the trunk as the back arches. At the
// default settings 30–35° at the trunk corresponds to 45–55° at the arms.
export function forearmAngle(scale,angle){
  return Math.min(67,angle+28,Math.max(angle+6,scale.arm+2*(angle-scale.target)))
}
export const degrees=value=>String(value).replace('.',',')+'°'
export const entryRange=({target,zone})=>degrees(target-zone).slice(0,-1)+'–'+degrees(target+zone)
