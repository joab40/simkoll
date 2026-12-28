import { backFlightFields,entryFields,flightFields } from './legends-entry.js'

// One bounded profile per stroke. Entry targets also guide practice.
const scale=(id,label,min=70,max=130)=>[id,label,100,min,max,5,'%']
const angle=(id,label,range)=>[id,label,0,-range,range,1,'°']
const delay=(id,label)=>[id,label,0,-.15,.15,.05,'s']
const entry=angle('entry','Isättningsbredd',12)
const kick=scale('legs','Benspark')
const rotation=scale('rotation','Axelrotation')
const breathing=delay('breathAt','Andning i cykeln')
const cadence=scale('cadence','Simfrekvens',80,120)
const timing=delay('kickDelay','Benspark mot armtag')
const movement={
  freestyle:[
    ['Armtag och rotation',cadence,rotation,scale('elbow','Hög armbåge'),entry,scale('reach','Draglängd',85,115),kick,timing],
    ['Andning',['side','Första andningssida',1,-1,1,2,''],['interval','Andningsrytm',3,2,4,1,'-takt'],
      ['first','Armtag före andning',2,1,5,1,'st'],['head','Huvudvridning',74,54,84,1,'°']],
  ],
  backstroke:[
    ['Armtag och rotation',cadence,rotation,scale('hipRoll','Höftrotation'),scale('straight','Rak återföring',65,100),entry],
    ['Kroppsläge',angle('chin','Huvudläge',12),['hips','Höftläge',0,-6,6,1,'cm'],kick,timing],
  ],
  breaststroke:[
    ['Armtag och glid',cadence,scale('sweep','Armtagets bredd'),scale('lift','Bröstlyft',75,120),breathing,scale('pause','Glid mellan tag',75,125)],
    ['Benspark',scale('heels','Hälarnas uppdragning'),['feet','Fotvinkel',25,5,45,1,'°'],kick,timing],
  ],
  butterfly:[
    ['Våg och armtag',cadence,scale('wave','Bröstrygg'),scale('abdomenWave','Mage'),scale('hipWave','Höft'),scale('recovery','Återföringshöjd')],
    ['Andning',['flyEvery','Andningsrytm',2,1,3,1,''],['flyFirst','Första andetaget',0,0,2,1,''],breathing],
    ['Dubbla kickar',scale('kickOne','Första kicken'),scale('kickTwo','Andra kicken'),timing],
  ],
}
export const groupsFor=stroke=>[
  ...movement[stroke],
  [stroke==='backstroke'?'Ryggstart':'Pallstart',...entryFields(stroke==='backstroke')],
  stroke==='backstroke'?['Båge och ingång',...backFlightFields]:['Bensvep från pall',...flightFields],
  ['Streamline och uppgång',
    angle('line','Streamline',6),['depth','Djup under vattnet',85,60,125,5,'cm']],
  ['Undervattensarbete',...(stroke==='breaststroke'?
    [delay('kickAt','Tidpunkt för fjärilskick'),delay('pull','Förskjut svaldrag')]:
    [['kick','Delfinkickar per sekund',1.9,1.2,2.6,.1,''],['beats','Antal kickar',0,0,8,1,'st'],
      ['breakout','Uppgång vid',10,9,14,.5,'m']]),
    ['glide','Förskjut uppgång',0,-.25,.45,.05,'s']],
  ['Vändning och frånskjut',['tuck','Knäuppdragning',85,20,100,5,'%'],
    ...(stroke==='breaststroke'||stroke==='butterfly'?[scale('pivot','Rotation vid vändning',75,125)]:[]),
    scale('turnSpeed','Vändningstempo',80,120),angle('push','Frånskjutets vinkel',8)],
]
const fields=Object.fromEntries(Object.keys(movement).map(key=>[key,groupsFor(key).flatMap(group=>group.slice(1))]))
const defaults=rows=>Object.fromEntries(rows.map(([key,,initial])=>[key,initial]))
export const standardTechnique=Object.freeze(defaults(Object.values(fields).flat()))
export const defaultTechniques=Object.fromEntries(Object.entries(fields).map(([key,rows])=>[key,defaults(rows)]))
// Read earlier revisions with neutral values for new controls. Never
// rewrite a saved replay or fill in missing fields on an incoming save.
export function techniqueDefaults(data){
  return Object.fromEntries(Object.entries(defaultTechniques).map(([stroke,base])=>{
    // The old additive pitch adjustment was relative to a different
    // animation. Start those profiles at the new absolute entry targets.
    const values={...base,...data?.[stroke]}
    delete values.dive
    return [stroke,values]
  }))
}
export function validTechniques(data){
  return data && Object.keys(data).length===4 && Object.entries(fields).every(([stroke,rows])=>{
    const values=data[stroke]
    return values && Object.keys(values).length===rows.length && rows.every(([id,,,min,max,step])=>{
      const v=values[id],i=(v-min)/step
      return Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(i-Math.round(i))<1e-6
    })
  })
}
