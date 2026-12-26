import { clubCrest } from '../club-crest.js'
import { fill, gradient, ink, line } from './ink.js'

// Deck garments share their cut, shading and crest with the wardrobe previews.
// The rig still moves the sleeves independently of the chest.
const charcoal=['#11111e','#262936','#373b4b','#252633','#121221']
const ivory=['#bbbccc','#eae9e6','#fffef7','#f4f3ef','#c6c6d0']

const marine=['#04102e','#0f3573','#134b87','#0b2963','#041433']
const gold='#ffd564'
export function clubSleeve(c,path,lower,legend) {
  fill(c,path,gradient(c,-56,30,54,23,...(legend?marine:charcoal)))
  c.save()
  c.clip(path)
  fill(c,lower?'M-57 32L18 10L-12 38L27 32L-50 73ZM-41 97L4 81L-15 104L24 96L-42 133Z':
    'M-69 4L-21 45L-38 8L10 100L-24 79L-12 116L-67 85ZM53 104L-3 167L39 140L10 174L59 145Z','#08071783')
  line(c,lower?'M-37 52L-9 37M37 68L29 102':'M-14 -43Q37 -42 35 15M-50 109L-13 141','#c5dcff4f',4)
  if(legend){
    line(c,lower?'M-52 120Q0 141 52 120':'M-68 23L0 67L71 21',gold,12)
    line(c,lower?'M-52 106Q0 127 52 106':'M-68 38L0 82L71 36','#57fced',5)
  }
  if(lower){
    fill(c,'M-45 136Q0 148 45 136V170H-45Z','#10101c66')
    line(c,'M-45 136Q0 148 45 136',ink,3)
    line(c,'M-41 142Q0 152 41 142','#ffffff30',2)
  }
  c.restore()
}

function shirt(c,id,fit={},club){
  const tee=id==='tee',hood=id==='hood',legend=id==='legend'
  const {waist=110,hip=137,offset=0,left=138,right=138}=fit
  const collar='M-63 -83Q-6 -15 64 -84'
  // Follow the moving shoulders, with the hem fixed over the hips.
  const side=s=>s*waist+offset*.72
  const l=offset-hip,r=offset+hip
  const outline=`C${right+4} 98 ${side(1)-1} 149 ${side(1)} 213
    L${side(1)+6} 228L${side(1)+2} 236L${r} 307L${r-3} 319L${r} 342
    Q${offset+8} 361 ${l} 341L${l+4} 321L${l} 307L${side(-1)-1} 229L${side(-1)-5} 219
    C${side(-1)+4} 175 ${-left-9} 102 ${-left} 52`
  const cloth=new Path2D(collar+`Q${right-28} -61 ${right+3} 60`+
    outline+`Q${-left+28} -61 -63 -83Z`)
  const seam=tee?'#787d9b':'#0e101d'
  const sheen=tee?'#fff9':'#cfeaff57'
  fill(c,cloth,gradient(c,-148,40,148,19,...(tee?ivory:legend?marine:charcoal)))
  line(c,`M${right+3} 60`+outline,ink,5)
  c.save()
  c.clip(cloth)
  for(const s of [-1,1]){
    c.save()
    c.scale(s,1)
    const edge=s>0?right:left
    const mid=side(s)*s,end=s*offset+hip
    fill(c,`M${edge} 30Q126 80 54 79L20 77Q35 98 80 95L108 92L74 136L102 118L76 174L${mid-6} 141L${mid+6} 226L174 232L176 48Z`,tee?'#494f803a':'#05081aa0')
    fill(c,`M${edge-4} 26Q${edge-18} 125 ${mid-14} 190L${mid-7} 171L${mid-15} 226L${end-10} 316L178 325L171 61Z`,tee?'#3f477341':'#080a199e')
    line(c,`M67 -78Q${edge-28} -61 ${edge} 59M${edge-5} 57Q${mid-21} 160 ${mid-7} 227L${end-7} 321`,seam,3.2)
    line(c,`M75 -71Q${edge-32} -53 ${edge-6} 54M${edge-10} 65Q${mid-26} 150 ${mid-14} 203L${mid-8} 223`,sheen,4)
    fill(c,'M71 -70L93 -43L74 -51L105 -21L55 -45L33 -24L52 -64Z',tee?'#fff':'#8297c13e')
    c.restore()
  }
  // Tension folds follow the side panels to the hem.
  fill(c,'M-124 189Q-66 141 -58 101L-36 107Q-40 133 -78 167L-50 150L-109 227Z M-95 247Q-4 142 -13 128L23 106Q21 149 -95 247M7 192Q34 174 68 112Q64 155 43 171L75 152L29 213L36 185Z',tee?'#5358832d':'#06091e68')
  fill(c,'M-145 279Q11 231 78 149Q33 226 -58 255L27 226L-93 281L-13 265L-114 316ZM146 251L58 302L117 288L36 320L158 311Z',tee?'#61699445':'#060a1abc')
  fill(c,'M-87 300L57 229L22 257L90 220L37 264L-59 304L-24 279Z M-113 16L-63 63L-21 75L-82 68Z',tee?'#fffe':'#a2b6e52b')
  c.translate(offset,0)
  if(hood){
    fill(c,'M-80 177Q0 183 80 177L116 248V301Q0 311 -116 301V248Z',gradient(c,0,180,4,311,'#30313c','#222331','#151621'),3)
    line(c,'M-79 185L-110 249M79 185L110 249M-75 183Q0 189 75 183',sheen,4)
  }
  if(!tee){
    fill(c,'M-160 310Q0 328 160 310V363H-160Z','#07091d77')
    line(c,'M-160 310Q0 328 160 310',ink,3)
    for(let i=-134;i<134;i+=7)line(c,`M${i} 316v42`,'#8e98ba39',1.8)
  }
  line(c,'M-150 324Q0 342 150 324',seam,3)
  line(c,'M-150 329Q0 347 150 329',sheen,2)
  c.restore()
  if(tee){
    line(c,collar,'#c7c7d2',13)
    line(c,collar,'#f8f6f1',7)
  }else if(hood){
    fill(c,'M-112 -60Q-110 -111 -71 -122L-48 -131Q-63 -86 64 -46L28 -14L-9 4Q-22 -20 -112 -60Z',gradient(c,-82,-126,-26,-4,'#10121e','#434450','#1b1b2a'),4)
    fill(c,'M-5 5Q-4 -46 47 -78L42 -116Q96 -125 108 -61Q52 -48 -5 5Z',gradient(c,21,-122,40,-3,'#151627','#484957','#171926'),4)
    line(c,'M-84 -101Q-68 -72 -17 -50M13 -27Q39 -64 78 -78',sheen,5)
  }else{
    fill(c,'M-72 -71L-61 -110Q-12 -80 -5 -64Q6 -80 62 -113L72 -69L0 -25Z',gradient(c,-76,-90,78,-75,...charcoal),4)
    line(c,'M-60 -105L-6 -62L58 -108',sheen,3)
    line(c,'M1 -67V95',ink,14)
    line(c,'M-2 -68V92','#888c99',2)
    fill(c,'M-5 -67H6L8 -40H-7Z','#c6c8ce',3)
    line(c,'M-21 94H20',ink,3)
  }
  if(legend){
    line(c,'M-60 -105L-6 -62L58 -108',gold,6)
    line(c,'M-111 58L0 124L111 58',gold,13)
    line(c,'M-111 76L0 142L111 76','#51fbe1',5)
    line(c,'M0 -25L'+offset+' 346',ink,12)
    line(c,'M0 -25L'+offset+' 346',gold,3)
    fill(c,'M61 -6L70 17L95 18L75 35L81 60L61 46L40 60L47 35L27 18L52 17Z',gradient(c,45,0,74,60,'#ffb129','#fffbd5','#ffbd32'),3)
  }else clubCrest(c,68,31,78,tee,club)
}

export function clubTorso(c,pose,model,id){
  const {x,y}=pose.chest
  const [axis,waist,hip,hem]=[
    [517,94,133,710],[487,106,138,710],[508,97,135,700],[504,113,144,748],[508,117,138,693],
  ][model.avatar]
  const ease=id==='tee'?0:id==='zip'?5:10
  const side=({shoulder,reach})=>Math.min(164,Math.abs(shoulder.x-x)+8-17*reach)
  c.save()
  c.translate(x,y)
  c.scale(1,(hem+ease-y)/350)
  shirt(c,id,{offset:axis-x,waist:waist+ease+pose.build.width*4,hip:hip+ease,
    left:side(pose.arms[0]),right:side(pose.arms[1])},model.swimClub)
  c.restore()
}

function shorts(c,loose,club){
  for(const side of [-1,1]){
    c.save()
    c.scale(side,1)
    const shape=loose?'M-1 -300L119 -300C165 -250 188 -207 180 -131L168 -5Q127 13 30 0L-1 -124Z':
      'M-1 -266H213V-6Q121 11 8 -1L-1 -58Z'
    fill(c,shape,gradient(c,0,-80,206,-65,...charcoal))
    fill(c,'M1 -188Q48 -148 89 -147L35 -148L14 -118Z M4 -130L40 -56L90 -54L47 -41L85 -11L34 -11Z','#03062265')
    fill(c,'M156 -213Q142 -148 102 -133Q154 -141 167 -161L140 -66L174 -126L173 -191Z','#bcddff2b')
    line(c,'M28 -14Q95 -2 168 -18','#76798b77',3)
    if(loose){
      line(c,'M119 -300C165 -250 188 -207 180 -131L168 -5Q127 13 30 0L0 -124',ink,5)
      fill(c,'M7 -145L44 -170L22 -138L59 -159L14 -96ZM168 -201L145 -121L174 -156L150 -27L170 -65Z','#09091680')
      line(c,'M140 -229Q175 -181 169 -113M60 -182L16 -125','#ffffff22',4)
    }else{
      line(c,'M-1 -198L1 -49L12 0Q126 11 214 -6',ink,5)
      line(c,'M155 -186L180 -23','#111120',3)
    }
    c.restore()
  }
  clubCrest(c,100,-62,68,false,club)
}

// Follow each leg's outline under the short tights, including the offset
// between Nova's hips and knees. Blend into the existing knee illustration.
const thighs=[
  [[350,518,364,491],[520,680,535,660]],
  [[322,465,338,447],[505,651,531,644]],
  [[336,498,346,470],[524,684,545,667]],
  [[353,495,361,469],[518,662,536,647]],
  [[340,494,346,467],[517,679,540,661]],
]
function thigh(c,skin,hem,[a,b,d,e],side){
  c.save()
  c.translate(0,hem)
  const middle=(d+e)/2
  const shade=side?[skin.deep,skin.mid,skin.light,skin.shadow]:[skin.shadow,skin.light,skin.mid,skin.deep]
  const contour=`M${a-4} -110L${d} 3L${d+3} 27L${middle} 48L${e-3} 28L${e} 4L${b+6} -110`
  c.clip(new Path2D(contour+'Z'))
  const surface=gradient(c,a,-47,b,-42,...shade)
  c.fillStyle=surface
  c.fillRect(a-5,-110,b-a+12,129)
  for(let i=0;i<30;i+=2){
    c.globalAlpha=1-i/30
    c.fillRect(a-5,19+i,b-a+12,2)
  }
  c.globalAlpha=1
  line(c,`M${a} -96L${d+2} 7L${d+5} 28M${b} -96L${e-2} 7L${e-4} 28`,ink,5)
  c.translate(middle,-98)
  c.scale(side?1:-1,1)
  fill(c,'M-86 0H82L36 18L-29 11L-6 28L-38 78L-63 102Z',skin.deep+'73')
  fill(c,'M3 16L36 24L19 83L16 59L-18 105Z',skin.light+'7d')
  c.restore()
}

export function clubLegs(c,id,avatar,hem,skin,club){
  const loose=id==='loose'
  c.save()
  if(loose){
    // Keep the original hip contour under the shirt even when the torso turns.
    c.fillStyle='#171825'
    c.fillRect(290,620,450,hem-720)
    c.globalCompositeOperation='source-over'
  }else thighs[avatar].forEach((leg,side)=>thigh(c,skin,hem,leg,side))
  c.translate([518,485,511,507,505][avatar],hem+(loose?4:-95))
  if(loose){
    const waist=[691,693,683,728,665][avatar]
    c.scale(1,(hem+4-waist)/300)
  }
  shorts(c,loose,club)
  c.restore()
}

export function garmentPreview(c,id,club){
  c.clearRect(0,0,300,260)
  c.save()
  c.lineCap=c.lineJoin='round'
  if(id==='shorts'||id==='loose'){
    c.translate(150,225)
    c.scale(.64,.64)
    const loose=id==='loose'
    if(!loose)c.clip(new Path2D('M-161 -235H161Q193 -190 187 8H-187Q-193 -190 -161 -235Z'))
    shorts(c,loose,club)
    line(c,loose?'M-141 -270H141':'M-166 -196H166',ink,4)
  }else{
    c.translate(150,72)
    c.scale(.49,.49)
    for(const side of [-1,1]){
      c.save()
      c.scale(side,1)
      const tee=id==='tee'
      const sleeve=new Path2D(tee?'M71 -73Q191 -35 204 2L245 87L162 120L80 30Z':'M71 -73Q195 -40 198 30L241 353L172 365L80 43Z')
      line(c,sleeve,ink,8)
      if(tee)fill(c,sleeve,gradient(c,140,41,213,22,...ivory))
      else clubSleeve(c,sleeve,false)
      c.restore()
    }
    shirt(c,id,{},club)
  }
  c.restore()
}
