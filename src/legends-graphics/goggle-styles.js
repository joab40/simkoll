// The same finishes drive portraits, the product illustration, game sprites
// and 3D materials. These are cosmetic choices, independent of shop bonuses.
const black='#18213a', white='#f3f8ff', blue='#86cdff'
function finish(shape,frame,band,bridge,colors,alpha=1){
  return {shape,frame,band,bridge,colors,alpha,compact:shape==='cup'}
}
export const goggles=[
  null,
  finish('sweep',blue,black,white,['#032775','#039cea','#38dffc','#d3fffd','#0071eb']),
  finish('edge','#ffbe32',black,white,['#bf204c','#ff7042','#ffb611','#fff599','#fa7128']),
  finish('wing','#af96ff',black,white,['#292179','#9645fe','#ff4ca6','#ffc6ed','#911cd0']),
  finish('sweep',white,white,white,['#072369','#00bdde','#078550','#93fdf3','#006dff']),
  finish('cup','#8dacbf',black,blue,['#5576ad99','#6588b52e','#b5deff11','#cbefff40','#657ba055']),
  finish('sweep','#ff4192',black,white,['#fb4a53','#ff9127','#ffc745','#fff487','#ff7026']),
  finish('wing','#23e6df',black,black,['#9e7ee4','#66c7fd','#5ff6ec','#f5ff93','#e4bc10']),
  finish('edge','#fb3346',black,white,['#6d202b','#d54922','#ff8031','#ffe353','#fa4228']),
  finish('blade',white,white,white,['#66233c','#a14848','#cb8257','#fed1a2','#b0424a']),
  finish('cup','#292335',black,black,['#c45929','#ff8a24','#ffc041','#fff19d','#fa8734']),
  finish('cup','#a978c3',white,blue,['#402fa4','#087fca','#10cbe1','#98fcff','#0d81cb']),
  finish('cup','#743846',white,blue,['#29132a','#582536','#995560','#e3a18e','#501e33'],.66),
  finish('blade','#fff3ad','#052c52','#43f4eb',['#a7450a','#ff9410','#ffda32','#fffee1','#f29c07']),
]
// Racing shells, compact cups and the four original mirror colours.
export const goggleOrder=[6,7,8,9,10,11,12,5,1,2,3,4,13]
export const lenses=goggles.map(style=>style?.colors??null)
export const lensColor=goggles.map((style,id)=>id===5?'#d6e8fa':style?.colors[2]??'#67ebff')
