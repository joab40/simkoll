// One bounded, visual-only profile per stroke. No timings or points are
// imported here from the competition engine.
const scale=(id,label,min=70,max=130)=>[id,label,100,min,max,5,'%']
const angle=(id,label,range)=>[id,label,0,-range,range,1,'°']
const delay=(id,label)=>[id,label,0,-.15,.15,.05,'s']
const entry=angle('entry','Isättningsbredd',12)
const kick=scale('legs','Benspark')
const rotation=scale('rotation','Axelrotation')
const breathing=delay('breathAt','Andning i cykeln')
const movement={
  freestyle:[
    ['Armtag och rotation',rotation,scale('elbow','Hög armbåge'),entry,scale('reach','Draglängd',85,115),kick],
    ['Andning',['side','Första andningssida',1,-1,1,2,''],['interval','Andningsrytm',3,2,4,1,'-takt'],
      ['first','Armtag före andning',2,1,5,1,'st'],['head','Huvudvridning',74,54,84,1,'°']],
  ],
  backstroke:[
    ['Armtag och rotation',rotation,scale('straight','Rak återföring',65,100),entry],
    ['Kroppsläge',angle('chin','Huvudläge',12),['hips','Höftläge',0,-6,6,1,'cm'],kick],
  ],
  breaststroke:[
    ['Armtag och glid',scale('sweep','Armtagets bredd'),breathing,scale('pause','Glid mellan tag',75,125)],
    ['Benspark',scale('heels','Hälarnas uppdragning'),['feet','Fotvinkel',25,5,45,1,'°'],kick],
  ],
  butterfly:[
    ['Våg och armtag',scale('wave','Kroppsvåg'),scale('hipWave','Höftrörelse'),scale('recovery','Återföringshöjd'),breathing],
    ['Dubbla kickar',scale('kickOne','Första kicken'),scale('kickTwo','Andra kicken')],
  ],
}
export const groupsFor=stroke=>[
  ...movement[stroke],
  ['Start och uppgång',angle('dive',stroke==='backstroke'?'Ryggstartens båge':'Ingångsvinkel',10),
    angle('line','Streamline',6),stroke==='breaststroke'?delay('pull','Förskjut svaldrag'):
      ['kick','Delfinkickar per sekund',1.9,1.2,2.6,.1,''],
    ['glide','Förskjut uppgång',0,-.25,.45,.05,'s']],
  ['Vändning och frånskjut',stroke==='freestyle'||stroke==='backstroke'?
    ['tuck','Knäuppdragning',85,20,100,5,'%']:scale('pivot','Rotation vid vändning',75,125),
    angle('push','Frånskjutets vinkel',8)],
]
const fields=Object.fromEntries(Object.keys(movement).map(key=>[key,groupsFor(key).flatMap(group=>group.slice(1))]))
const defaults=rows=>Object.fromEntries(rows.map(([key,,initial])=>[key,initial]))
export const standardTechnique=Object.freeze(defaults(Object.values(fields).flat()))
export const defaultTechniques=Object.fromEntries(Object.entries(fields).map(([key,rows])=>[key,defaults(rows)]))
export function validTechniques(data){
  return data && Object.keys(data).length===4 && Object.entries(fields).every(([stroke,rows])=>{
    const values=data[stroke]
    return values && Object.keys(values).length===rows.length && rows.every(([id,,,min,max,step])=>{
      const v=values[id],i=(v-min)/step
      return Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(i-Math.round(i))<1e-6
    })
  })
}
