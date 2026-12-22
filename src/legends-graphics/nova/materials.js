import { eyes, gameFabric } from '../materials.js'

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
const hair = [
  ['#583023','#a94e20','#ee972b','#ffd458','#fff4b1'],
  ['#210f1b','#4a1f1b','#824022','#bd6b2e','#ffd383'],
  ['#100e20','#211b2c','#372b3e','#645160','#cdb2a2'],
  ['#451423','#84281d','#c64b19','#fa882a','#ffda7d'],
  ['#2c144e','#582978','#8755c7','#c595ff','#ffe3ff'],
  ['#263450','#616e92','#a9b8d9','#dce9ff','#fffde8'],
]
const lenses = [
  null,
  ['#24eeff','#1e81ff','#1525b4','#0a6cf1','#69ffff'],
  ['#ff266a','#ff6f00','#ffca0b','#ff8600','#fff596'],
  ['#09dfff','#4164fd','#8c0bd6','#ff249d','#ff97ff'],
  ['#27c3ff','#02d6cd','#007772','#02ce93','#d2ffd2'],
  ['#deeaff','#8ba4c9','#374669','#a4bdd9','#effaff'],
]

// The studio key light is warmer on the original Nova plate than David's.
const davidTone=['#391e23','#4c281d','#64331e','#864223','#a85a30','#c77741','#ec9851','#ffd693']
export function materials(model) {
  const [ink,shade,deep,shadow,mid,tone,light,rim]=model.avatar===4 && model.skin===3 ? davidTone : tones[model.skin]
  const cloth=['#110f28',...gameFabric(model)]
  const shorts=['#110f28',...gameFabric(model,'shorts')]
  return {
    skin:{ink,shade,deep,shadow,mid,tone,light,rim},
    hair:hair[model.hairColor],
    iris:eyes[model.eyes],lens:lenses[model.goggles],
    cloth,shorts,jacket:cloth[3],
  }
}
