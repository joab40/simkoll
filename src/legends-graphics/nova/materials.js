import { eyes, fabric, hair } from '../materials.js'

// Key light, ambient light and reflected pool light are shared by all the
// moving parts. Each row runs from deepest shadow to the specular edge.
const tones = [
  ['#894432','#b66041','#dc865e','#eda07c','#ffbe95','#ffd6b0','#ffebc5','#fff5dc'],
  ['#813733','#b55234','#cf663e','#e1834f','#fa9f64','#ffb67b','#ffd599','#fff0bc'],
  ['#762b25','#a74225','#bc5426','#d76a30','#eb843d','#ff9b4b','#ffbe71','#ffe39c'],
  ['#63232a','#883122','#a64322','#c35b2b','#dd7335','#ef8b43','#ffb969','#ffd085'],
  ['#311726','#562333','#6b2d26','#813b2c','#9e4f31','#b96643','#d78452','#f4ac76'],
]
const lenses = [
  null,
  ['#24eeff','#1e81ff','#1525b4','#0a6cf1','#69ffff'],
  ['#ff266a','#ff6f00','#ffca0b','#ff8600','#fff596'],
  ['#09dfff','#4164fd','#8c0bd6','#ff249d','#ff97ff'],
  ['#27c3ff','#02d6cd','#007772','#02ce93','#d2ffd2'],
]

export function materials(model) {
  const [ink,shade,deep,shadow,mid,tone,light,rim]=tones[model.skin]
  const [root,base,shine]=hair[model.hairColor]
  const [dark,color,bright]=fabric[model.color]
  return {
    skin:{ink,shade,deep,shadow,mid,tone,light,rim},
    hair:model.hairColor===2 ? ['#160f20','#322132','#614045'] : [root,base,shine],
    iris:eyes[model.eyes],lens:lenses[model.goggles],
    cloth:model.color===0 ? ['#081341','#132e68','#087ecb','#29f6ff'] : ['#110f28',dark,color,bright],
    jacket:model.avatar===3 && model.color===6 ? '#df1930' : color,
  }
}
