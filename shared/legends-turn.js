// One in-game turn. Positive angles point down from the horizontal.
export const exitTarget=6
export const exitMs=780
export const earliestTap=140
export const flipTurn=stroke=>stroke==='freestyle'||stroke==='backstroke'
export const turnRecord=(stroke,tier,calm)=>'turn3d-'+stroke+'-'+tier+(calm?'-calm':'')

// Keep the existing race skill as the single source of the visual level.
export function turnLevel(technique=0,practice=0){
  const trained=100*(1-Math.exp(-Math.max(0,practice)/5000))
  return Math.round(.5*Math.max(0,Math.min(100,technique))+.5*trained)
}
export const progressTurnLevel=progress=>turnLevel(
  progress?.scores?.find(s=>s.id==='technique')?.value,progress?.played?.turn)

export const turnFields=flip=>[
  ['turnSpeed','Vändningstempo',100,80,120,5,'%'],
  ['tuck','Knäuppdragning',85,20,100,5,'%'],
  ...(!flip?[['pivot','Rotation vid vändning',100,75,125,5,'%']]:[]),
  ['turnContact','Fotkontakt vid grundnivå',260,220,300,10,'ms'],
  ['turnDrive','Extra fart vid full nivå',90,0,120,5,'cm/s'],
  ['push','Vinkeljustering uppåt',0,-8,8,1,'°'],
  ['turnError','Vinkelavvikelse vid grundnivå',4,0,6,1,'°'],
  ['turnPeak','Full vändning vid nivå',100,50,100,5,'p'],
]

// 'push' was published as a signed pitch adjustment. Keep that convention
// in stored revisions while showing the absolute target in the balance lab.
export const turnTarget=settings=>exitTarget-(settings?.push??0)
export function turnProfile(flip,level,settings){
  const u=Math.min(1,Math.max(0,level||0)/(settings?.turnPeak??100))
  const speed=Math.max(.78,Math.min(1.3,(settings?.turnSpeed??100)/100+.3*(u-.5)))
  const rotation=(flip?.74:.625)/speed
  const plant=flip?0:rotation
  const contact=((settings?.turnContact??260)-80*u)/1000
  const target=turnTarget(settings)
  const angle=target+(settings?.turnError??4)*(1-u)
  const velocity=3+u*(settings?.turnDrive??90)/100
  const tuck=Math.min(100,(settings?.tuck??85)*(.82+.36*u))
  return {flip,u,rotation,speed,plant,contact,release:plant+contact,target,angle,velocity,tuck}
}

export function turnRules(base,stroke,calm){
  const flip=flipTurn(stroke)
  const step=(ms,target)=>({
    period:Math.round(ms*(calm?1.55:1)/base.speed),target,window:base.window,
  })
  const steps=[step(1770,.7),step(flip?1390:1480,.62),step(1580,.5)]
  return {...base,flip,steps,count:steps.length}
}

export function validTurn({steps},moves,elapsed){
  if(!Array.isArray(moves)||moves.length!==steps.length)return false
  let minimum=exitMs-120
  for(const [i,{period}] of steps.entries()){
    const ms=moves[i]
    if(!Number.isInteger(ms)||ms<earliestTap||ms>period)return false
    minimum+=ms
  }
  return elapsed>=minimum&&elapsed<7200000
}

// A centred tap can hit the target at every level. More control reduces
// angular error, without changing the scoring clock or green zone.
export const turnAngle=(fraction,turn)=> (turn?.target??exitTarget)+Math.round((28-6*(turn?.u??0))*(fraction-.5))
