import { lenses } from '../goggle-styles.js'
import { eyes, gameFabric, skinTones as tones } from '../materials.js'
import { davidTones } from '../leo/fabric.js'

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
