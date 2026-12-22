import { swimRace } from '../../shared/legends-km-engine.js'
import { presets, initial } from '../../shared/legends-player.js'

// The studio uses the KM clock, including reaction in the first split. Seeking
// and switching cameras evaluate the same two performances, never a new roll.
const event={stroke:'freestyle',distance:50,relay:false}
const entries=[
  {name:'David',avatar:4,lane:4,z:1.25,tempo:1.04,skills:{strength:88,power:94,endurance:53,start:86,turn:54,technique:62,line:57}},
  {name:'Leo',avatar:1,lane:5,z:-1.25,tempo:1.063,skills:{strength:72,power:72,endurance:82,start:68,turn:93,technique:82,line:86}},
]
export const swimmers=entries.map(p=>{
  const model={...initial,...presets[p.avatar],raceSuit:1,favoriteStroke:'freestyle'}
  const {times,reactions,total}=swimRace(event,25,[{...p,model}],()=>.5)
  return {...p,model,times,total,split:times[0]/100,finish:total/100,reaction:reactions[0]/100}
})
export const winner=swimmers.reduce((a,b)=>a.total<b.total?a:b)
export const intro=-4.4
export const finish=Math.max(...swimmers.map(p=>p.finish))
export const end=finish+3
export const turn=swimmers[0].split
export const clamp=x=>Math.min(1,Math.max(0,x))
export const mix=(a,b,t)=>a+(b-a)*t
export function ramp(x,a,b){
  const u=clamp((x-a)/(b-a))
  return u*u*(3-2*u)
}

// Cubic interpolation through timed key poses, with the tangents in seconds.
export function track(t,frames){
  if(t<=frames[0][0])return frames[0].slice(1)
  const i=frames.findIndex(f=>t<f[0])
  if(i<0)return frames.at(-1).slice(1)
  const a=frames[Math.max(i-2,0)],b=frames[i-1],c=frames[i],d=frames[Math.min(i+1,frames.length-1)]
  const dt=c[0]-b[0],u=(t-b[0])/dt
  return b.slice(1).map((v,n)=>{
    const j=n+1
    return mix(v,c[j],u*u*(3-2*u))+dt*u*(1-u)*((1-u)*(c[j]-a[j])/(c[0]-a[0])-u*(d[j]-v)/(d[0]-b[0]))
  })
}

export function phaseAt(p,t){
  if(t< -1.6)return 'Presentation'
  if(t<0)return 'På era platser'
  if(t<p.reaction)return 'Startsignal'
  if(t<p.reaction+.84)return 'Dyk'
  if(t<3.45)return 'Undervatten'
  if(t<p.split-1.1)return 'Frisim'
  if(t<p.split)return 'Voltvändning'
  if(t<p.split+.55)return 'Frånskjut'
  if(t<p.split+2.65)return 'Undervatten'
  if(t<p.finish-3)return 'Frisim'
  return t<p.finish?'Upplopp':'I mål'
}

export function motion(p,t){
  const launch=t-p.reaction,flip=t-p.split,done=t-p.finish
  const returning=flip>=0
  const set=ramp(t,-1.85,-.56)
  let x,y,pitch,roll=0,fold=0
  // Local axes point along the spine, out of the back and to the right.
  // Positions are in metres, with water at y=0 and the walls at x=0 and x=25.
  if(launch<0){
    x=mix(-.27,-.408,set)
    y=mix(1.69,1.42,set)+.006*Math.sin(5*t)*(1-set)
    pitch=mix(1.52,-.72,set)
  }else if(launch<2.8){
    ;[x,y,pitch]=track(launch,[
      [0,-.408,1.42,-.72],[.17,.08,1.47,-.28],[.31,.73,1.42,-.09],
      [.53,1.72,1.14,-.27],[.78,2.77,.33,-.46],[1.02,3.55,-.33,-.39],
      [1.46,4.7,-.83,-.06],[1.9,5.72,-.72,.17],[2.5,7.02,-.35,.17],[2.8,7.62,-.17,.095],
    ])
  }else if(flip< -1.15){
    x=mix(7.62,23.05,(launch-2.8)/(p.split-1.15-p.reaction-2.8))
    y=mix(-.17,-.135,ramp(launch,2.8,3.24))
    pitch=mix(.095,.064,ramp(launch,2.8,3.24))
  }else if(!returning){
    ;[x,y,pitch]=track(flip,[
      [-1.15,23.05,-.135,.064],[-.81,23.64,-.14,-.09],[-.59,24,-.18,-.71],
      [-.4,24.21,-.205,-1.66],[-.18,24.37,-.34,-2.76],[0,24.445,-.48,-Math.PI],
    ])
    fold=ramp(flip,-.74,-.32)
  }else if(flip<2.8){
    ;[x,y,pitch]=track(flip,[
      [0,24.445,-.48,0],[.22,24.06,-.57,.14],[.5,23.14,-.71,.15],
      [1.2,21.13,-.78,.07],[1.8,19.74,-.61,.14],[2.5,18.3,-.25,.16],[2.8,17.73,-.135,.064],
    ])
    fold=1-ramp(flip,0,.235)
    roll=-Math.PI*(1-ramp(flip,.1,1.02))
  }else if(done<-.52){
    x=mix(17.73,2.15,(flip-2.8)/(p.finish-.52-p.split-2.8))
    y=-.135
    pitch=.064
  }else{
    ;[x,y,pitch]=track(done,[[-.52,2.15,-.135,.064],[0,1.303,-.125,.065],[.2,1.075,-.255,.32],
      [.59,.67,-.455,1.05],[1,.54,-.48,1.41],[1.6,.59,-.44,1.39],[3,.57,-.46,1.38]])
  }
  const clock=(returning?flip-2.05:launch-(p.avatar===1?2.055:2.18))*p.tempo
  const swim=returning?ramp(flip,1.95,2.75)*(1-ramp(done,-.69,-.21)):
    ramp(launch,2.1,2.98)*(1-ramp(flip,-1.16,-.71))
  const breath=swim*ramp(Math.cos((clock-.596)*Math.PI),.56,.98)
  roll+=swim*.54*Math.cos((clock-.12)*2*Math.PI)
  y+=swim*(.013*Math.sin(clock*4*Math.PI)+.066*breath)
  pitch+=swim*.041+.084*breath
  const dolphin=returning?ramp(flip,.46,.91)*(1-ramp(flip,1.93,2.72)):
    ramp(launch,1.02,1.37)*(1-ramp(launch,2.15,2.96))
  const kick=Math.sin(t*12+p.lane)
  pitch+=dolphin*kick*.085
  return {x,y,z:p.z,pitch,roll,set,fold,launch,flip,done,returning,swim,breath,clock,tempo:p.tempo,dolphin}
}

export const chapters=[
  [intro,'Presentation'],[-1.55,'Start'],[.89,'Dyk'],[4.3,'Frisim'],
  [turn-1.07,'Vändning'],[turn+.28,'Frånskjut'],[finish-2.7,'Målgång'],
]
