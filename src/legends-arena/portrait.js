import * as T from 'three'
import { expressiveModel } from '../legends-graphics/expression.js'
import { paintRaceFace,raceSkin } from './athlete-art.js'
import { detailIndices,ringIndices } from './detail.js'
import { ramp } from './race.js'

// Head-local millimetres. Each profile is a separate resting shape;
// a face saved in the salon is a set of adjustments relative to it.
const profiles=[
  {chin:121,cheek:5,nose:17,brow:2,depth:1.00},
  {chin:125,cheek:3,nose:20,brow:3,depth:1.00},
  {chin:123,cheek:6,nose:18,brow:2,depth:.98},
  {chin:130,cheek:2,nose:19,brow:3,depth:.99},
  {chin:134,cheek:2,nose:27,brow:6,depth:1.045},
]
const moods=['idle','focus','breath','effort','recover','win','rest','blink','inhale']
export function raceExpression(p,m,time){
  if(m.done>.38){
    if(!p.ghost&&p.best>p.total&&m.done>.75)return 'win'
    return p.exhausted?'rest':'recover'
  }
  if(m.launch<0&&m.set<.18&&!m.backStart){
    if(p.exhausted)return 'rest'
    return Math.cos(time*1.95+p.avatar)>.996?'blink':'idle'
  }
  if(m.breath>.62)return 'breath'
  if(m.breath>.16)return 'inhale'
  if(m.index===p.strokes.length-1&&m.gap<=5)return 'effort'
  return 'focus'
}

function sculpt(model,look,mobile){
  const a=key=>(model.face?.[key]??0)/5
  const {chin,cheek,nose,brow,depth}=profiles[model.avatar]
  const beard=model.beard===5?13:model.beard>=3?4:0
  const profile=[
    [-chin-2-beard,.1,.1,-57],[-chin+3-beard,22,29,-56],[-112,48,53,-42],
    [-96,63,69,-32],[-78,75,77,-23],[-57,86,85,-12],[-35,93,91,-5],
    [-12,97,92,-1],[9,100,92,0],[34,100,91,1],[57,92,85,1],
    [78,77,73,2],[102,54,49,2],[117,26,25,2],[121,.1,.1,2],
  ]
  const sections=new T.CatmullRomCurve3(profile.map(([x,y,z])=>new T.Vector3(x,y,z)))
  const center=new T.CatmullRomCurve3(profile.map(([x,,,offset])=>new T.Vector3(x,offset,0)))
  const points=[],jaw=[],uv=[]
  const rows=mobile?28:56,sides=mobile?40:72
  const bump=x=>Math.exp(-x*x)
  for(let i=0;i<=rows;i++){
    const {x,y:radius,z:span}=sections.getPoint(i/rows)
    const offset=center.getPoint(i/rows).y
    const low=Math.max(0,-x/chin)
    for(let j=0;j<sides;j++){
      const c=Math.cos(2*Math.PI*j/sides),s=Math.sin(2*Math.PI*j/sides)
      const z=span*s*(1+(look.jaw-1+.10*a('jaw'))*low+.11*a('chinWidth')*low**4+
        .073*a('cheeks')*bump((x+42)/23))
      const height=x-11*a('chin')*low**4
      let y=radius*c+offset
      if(c<0){
        const temple=Math.abs(z)
        const tip=x+41+6*a('noseLength')
        const bridge=bump(z/(13+3*a('noseWidth')))
        const lips=bump((x+71-8*a('mouthHeight'))/10)*bump(z/(25+5*a('mouthWidth')))
        const eye=bump((temple-42-5*a('space'))/26)
        y-=bridge*((nose+5*a('tip'))*bump(tip/10)+12*bump((x+19)/26))
        y-=(cheek+4)*bump((x+32)/21)*bump((temple-51)/23)
        y-=(brow*bump((x-20)/13)-3*bump(x/12))*eye
        y-=(3+2*a('fullness'))*lips+2*bump((x+108)/10)*bump(z/32)
        // Flatten the facial plane between the temples.
        y-=9*bump((temple-51)/25)*Math.min(1,-c*2)
      }
      points.push(height/1000,y*depth/1000,z/1000)
      const hinge=ramp(-height,67,125)
      jaw.push(-.010*hinge,.003*hinge,0)
      // Route the seam through the blank outer margin behind both ears.
      const side=ramp(c,-.51,0)
      const u=T.MathUtils.lerp(z/240,Math.sign(s)*.49,side)
      const v=T.MathUtils.lerp(.5+x/280,.99,ramp(c,0,.4))
      uv.push(.5+u,Math.max(.01,Math.min(.99,v)))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[new T.Float32BufferAttribute(jaw,3)]
  const level=n=>ringIndices([],0,rows,sides,n,n)
  geo.setIndex(level(1))
  geo.computeVertexNormals()
  return {geo,sides,detail:detailIndices(geo,level(2),level(4))}
}

export function portrait(head,player,look,mobile,texture){
  const {model}=player
  const {geo,detail,sides}=sculpt(model,look,mobile)
  // Paint once per appearance. A blink or a breath just changes the
  // UV offset, including in the reflected pass and paused replays.
  const w=mobile?160:304,h=mobile?192:352
  const map=texture(3*w,3*h,c=>{
    moods.forEach((mood,i)=>{
      c.save()
      c.translate(i%3*w,Math.floor(i/3)*h)
      c.beginPath();c.rect(0,0,w,h);c.clip()
      paintRaceFace(c,w,h,look,expressiveModel(model,mood),mood)
      c.restore()
    })
  })
  map?.repeat.set(1/3,1/3)
  const face=new T.Mesh(geo,raceSkin(look.palette.skin,map))
  face.name='portrait'
  head.add(face)
  function animate(m,time,level,override){
    detail(level)
    const auto=!override||override==='auto'
    const mood=auto?raceExpression(player,m,time):override
    const index=moods.indexOf(mood)
    map?.offset.set(index%3/3,(2-Math.floor(index/3))/3)
    const open=auto&&m.done<.38?m.breath:mood==='breath'?1:mood==='recover'?.66+.22*Math.sin(5*time):mood==='win'?.5:0
    face.morphTargetInfluences[0]=open
  }
  return {animate,scalp:geo.attributes.position,sides}
}
