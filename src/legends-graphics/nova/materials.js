import { lenses } from '../goggle-styles.js'
import { eyes, gameFabric } from '../materials.js'
import { davidTones } from '../leo/fabric.js'

// Key light, ambient light and reflected pool light are shared by all the
// moving parts. Each row runs from deepest shadow to the specular edge.
const tones = [
  ['#894432','#b66041','#dc865e','#eda07c','#ffbe95','#ffd6b0','#ffebc5','#fff5dc'],
  ['#813733','#b55234','#cf663e','#e1834f','#fa9f64','#ffb67b','#ffd599','#fff0bc'],
  ['#762b25','#a74225','#bc5426','#d76a30','#eb843d','#ff9b4b','#ffbe71','#ffe39c'],
  ['#55232b','#792f20','#963c21','#b95626','#cf6930','#e1813e','#ffa85c','#ffcf85'],
  ['#311726','#562333','#6b2d26','#813b2c','#9e4f31','#b96643','#d78452','#f4ac76'],
]
// Root, shadow, local colour, reflected light and the edge lit from above.
// Indices match the wardrobe. The darks keep the silhouette against the pool.
export const hairTones = [
  ['#503626','#91643e','#d6a86a','#f0d195','#fff1cf'],
  ['#210f1b','#4a1f1b','#824022','#bd6b2e','#ffd383'],
  ['#0b0c13','#17171e','#2b292e','#514c53','#bdaea0'],
  ['#451423','#84281d','#c64b19','#fa882a','#ffda7d'],
  ['#2c144e','#582978','#8755c7','#c595ff','#ffe3ff'],
  ['#263450','#616e92','#a9b8d9','#dce9ff','#fffde8'],
  ['#493428','#967559','#ceb28c','#ecd8b2','#fff7db'],
  ['#210e19','#501f1d','#783327','#ba6240','#ffd6a8'],
  ['#100a15','#24151a','#422721','#80503b','#e2ac76'],
  ['#481822','#853316','#bd572d','#fda452','#ffe593'],
  ['#393033','#766354','#aa9680','#d3c4ad','#ffefda'],
  ['#47271d','#88532d','#bf8545','#e7ba75','#fff3c9'],
]
export function hairPalette(model){
  const tones=hairTones[model.hairColor]
  const [ink,shade,base,light,rim]=tones
  if(model.hairFinish===1)return [ink,shade,base,rim,'#fff8e4']
  if(model.hairFinish===2)return ['#100e18',ink,shade,base,rim]
  if(model.hairFinish===3)return [ink,shade,light,rim,'#fffceb']
  return tones
}

const davidPalette=tones.map((_,i)=>davidTones(i))
export function materials(model) {
  const [ink,shade,deep,shadow,mid,tone,light,rim]=(model.avatar===4?davidPalette:tones)[model.skin]
  const cloth=['#110f28',...gameFabric(model)]
  const shorts=['#110f28',...gameFabric(model,'shorts')]
  return {
    skin:{ink,shade,deep,shadow,mid,tone,light,rim},
    hair:hairPalette(model),
    iris:eyes[model.eyes],lens:lenses[model.goggles],
    cloth,shorts,jacket:cloth[3],
  }
}
