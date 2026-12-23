// A 100 × 75 print, projected onto the fitted silhouette by each renderer.
// Keep the identifying details near the centre, even on a small portrait.
const ink='#100e20',white='#fffcf2',yellow='#ffe146'
function draw(c,color,path,edge,width=1){
  const shape=new Path2D(path)
  if(color){c.fillStyle=color;c.fill(shape)}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(shape)}
}
function oval(c,color,x,y,rx,ry=rx,edge,width=1){
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  if(color){c.fillStyle=color;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
function shade(c,colors,x=0,y=0,u=0,v=70){
  const gradient=c.createLinearGradient(x,y,u,v)
  colors.forEach((value,i)=>gradient.addColorStop(i/(colors.length-1),value))
  return gradient
}
function reflection(c,paint){
  c.save()
  paint()
  c.translate(100,0)
  c.scale(-1,1)
  paint()
  c.restore()
}
function star(c,x,y,size,color=white){
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  draw(c,color,'M0 -1Q.1 -.13 .76 0Q.1 .13 0 1Q-.1 .13 -.76 0Q-.1 -.13 0 -1')
  c.restore()
}

function skull(c){
  draw(c,'#95072b','M-5 52L49 4L24 40L103 10L63 47L95 55L29 69L38 53L3 77Z')
  draw(c,white,'M9 34L22 25L19 31L26 27L6 46L14 35ZM72 47L96 23L86 42L88 36L64 58ZM7 59L29 48L19 57L21 54ZM59 66L84 51L72 61L81 59Z')
  draw(c,ink,'M33 53L25 50L23 43L27 36C19 16 44 14 43 7L51 13L62 8L61 14Q80 13 73 37L78 45L73 51L66 52L63 60L55 65H44L35 60Z')
  draw(c,shade(c,['#ffd849','#ff6125','#e70e26','#a80021'],28,11,45,52),
    'M27 33L24 21L31 24L44 11L43 17L58 7L56 17L75 14L69 25L73 23L71 34L50 42Z')
  draw(c,white,'M29 30L42 18L40 25L54 13L51 23L65 19L57 26L66 25L55 32L49 37L43 31L45 28Z')
  reflection(c,()=>{
    draw(c,'#f83035','M29 36Q32 44 46 41L41 49L36 48L36 52L26 47L27 42L33 47Z')
    draw(c,ink,'M27 28Q33 28 48 36Q33 48 27 28')
    draw(c,yellow,'M30 31L44 36Q35 41 30 31')
    draw(c,white,'M29 46L37 49L32 49Z')
  })
  for(let i=0;i<6;i++){
    const x=35.5+i*5,dy=Math.abs(2.5-i)*1.3
    draw(c,white,'M'+x+' '+(53-dy)+'l4 1v6l-3 -1Z')
  }
  draw(c,'#ff3345','M45 48L50 40L55 48L50 46Z')
}

function flower(c,x,y,r,color){
  c.save()
  c.translate(x,y)
  c.scale(r/10,r/10)
  for(let i=0;i<7;i++){
    c.rotate(2*Math.PI/7)
    draw(c,color,'M0 0C-12 -12 12 -12 0 0',ink,1.15)
    draw(c,null,'M0 -3V-5','#0d0e2666',.8)
  }
  oval(c,yellow,0,0,3.3,3.3,ink,1.25)
  c.restore()
}
function fiesta(c){
  const orange='#ff671c',blue='#009fff'
  reflection(c,()=>{
    draw(c,ink,'M18 61Q7 49 17 42Q28 36 26 45Q24 50 20 47Q19 45 22 44Q14 44 18 61M11 33Q26 35 25 19Q15 23 11 33')
    draw(c,'#14c5b2','M18 66L24 50L31 55L28 63Z',ink,1.2)
  })
  flower(c,15,33,13,blue)
  flower(c,85,32,14,orange)
  flower(c,15,61,15,orange)
  flower(c,84,59,15,blue)
  draw(c,white,'M36 51C18 51 18 11 50 11C82 11 82 51 64 51Q65 65 50 64Q35 65 36 51',ink,2.4)
  flower(c,50,13,9,orange)
  flower(c,37,32,12,blue)
  oval(c,ink,63,32,11)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    oval(c,yellow,63+9*Math.sin(a),32+9*Math.cos(a),.9)
  }
  draw(c,orange,'M63 38C46 26 62 25 63 30C67 22 77 30 63 38')
  draw(c,ink,'M47 48Q40 48 50 37Q60 48 53 48L50 46Z')
  reflection(c,()=>{
    draw(c,ink,'M29 43Q38 49 43 44Q42 52 33 49ZM48 30L50 26L52 30L50 33Z')
    oval(c,orange,34,19,2)
  })
  draw(c,ink,'M36 50Q50 53 64 50L62 59Q50 64 38 59Z')
  for(let i=0;i<6;i++)oval(c,white,40+i*4,56-Math.abs(i-2.5)*.6,1.5,3.1)
}

function mummy(c){
  const pink='#ff1687',band=shade(c,['#fffcf6','#b0c1db','#fff'],27,16,66,33)
  draw(c,pink,'M23 45Q14 16 53 11Q84 7 80 46L61 67L32 64Z')
  draw(c,ink,'M17 33L35 22L48 31L69 17L86 33L63 51L36 47Z')
  for(const [x,y,r] of [[37,36,9],[62,31,11]]){
    oval(c,white,x,y,r,r,pink,2)
    oval(c,'#01dcff',x+1,y+1,5)
    oval(c,ink,x+1,y+1,3)
    oval(c,white,x+2,y,1.3)
  }
  draw(c,ink,'M36 60Q48 42 68 54Q61 63 48 64Z')
  draw(c,white,'M45 53L52 51L51 56L47 56ZM56 51L63 52L60 57L56 56Z')
  for(const wrap of ['M10 15L86 6L68 16L26 27Z','M11 17L78 23L94 16L20 6Z',
    'M7 54L78 37L89 40L23 64Z','M10 42L88 53L93 59L17 48Z','M7 72L69 56L89 65L21 76Z']){
    draw(c,band,wrap,ink,2)
  }
  draw(c,white,'M13 44L55 50L22 46ZM19 10L69 18L40 14ZM23 57L42 49L34 54Z')
  draw(c,null,'M55 44L81 38M30 47L69 53M45 14L66 17','#535977',1)
}

function pumpkin(c){
  draw(c,shade(c,['#ed3454','#ff8110','#ffbe22']), 'M-60 -60H160V160H-60Z')
  oval(c,'#ffdf67',50,38,28)
  draw(c,ink,'M-40 68Q30 49 56 60Q80 50 150 56V110H-40ZM50 30Q46 20 55 14L61 15Q53 18 55 30Z')
  for(const [x,y,s] of [[22,29,1],[72,21,.78],[78,36,.52]]){
    c.save();c.translate(x,y);c.scale(s,s)
    draw(c,ink,'M-13 -6L-3 -2L-2 -5L0 -3L2 -5L3 -2L13 -6L10 1Q4 -1 0 6Q-4 -1 -10 1Z')
    c.restore()
  }
  draw(c,ink,'M50 28C20 15 18 66 44 61L50 64L57 61C84 66 81 15 50 28Z')
  draw(c,'#66213a','M35 32Q28 47 36 54Q25 47 35 32M63 29Q72 39 68 49Q77 34 63 29M41 32L49 28L56 31Z')
  draw(c,yellow,'M33 36L46 41L37 44ZM67 36L63 44L54 41ZM50 42L54 47H46ZM32 46L42 51L46 50L47 54L55 53L56 50L61 51L68 46Q64 56 56 57L54 55L51 59L43 57L42 55L39 55Z')
  star(c,17,43,4);star(c,37,14,3);star(c,87,46,3)
}

function ripple(c){
  draw(c,shade(c,['#deef56','#29cb8c','#00898f','#033257'],14,3,95,67),'M-60 -60H160V160H-60Z')
  const deep='#07223c',foam='#8effda'
  oval(c,'#087872',51,49,42,11)
  oval(c,foam,50,48,38,10)
  oval(c,deep,50,48,34,8)
  oval(c,'#22c48b',50,47,26,6)
  oval(c,deep,50,47,19,4)
  draw(c,deep,'M21 28Q38 38 43 33L48 39L52 39L64 32L62 36L78 25Q63 43 62 47Q55 51 39 48Q40 43 21 28Z')
  draw(c,foam,'M26 32L42 40L46 46L41 40ZM54 45L61 37L60 42Z')
  draw(c,shade(c,['#032244','#083455','#047e79'],45,13,51,35),
    'M50 8C45 17 38 20 39 27C40 40 60 40 61 27C62 20 54 15 50 8Z',foam,1)
  draw(c,white,'M49 15C47 20 40 22 43 28Q45 21 49 15ZM20 47Q26 43 38 43L30 45ZM60 54Q72 53 78 50L75 53Z')
  draw(c,foam,'M21 57Q42 63 72 59Q60 64 29 62ZM34 67L50 65L62 67L43 68Z')
  for(const [x,y,r] of [[35,33,1.8],[29,27,2.4],[67,25,2],[77,21,1.3],[22,40,1.5],[72,38,1.8]])oval(c,deep,x,y,r)
  star(c,63,15,4);star(c,78,45,5)
}

function sweden(c){
  const navy='#004198'
  draw(c,shade(c,['#fff94f','#ffd51c','#ffae00'],7,6,40,71),'M-60 -60H160V160H-60Z')
  draw(c,'#fffaae','M-12 50L29 37L16 45ZM11 57L26 48L23 53ZM74 29L107 16L74 34ZM74 36L95 30L80 37Z')
  draw(c,navy,'M34 12H66V32H34Z')
  draw(c,'#ffe139','M44 12H48V20H66V24H48V32H44V24H34V20H44Z')
  draw(c,navy,'M40 36H28L25 39V46L35 48V50H25V54H37L40 51V44L30 42V40H40Z M42 36H47L48 47L50 41H53L55 47L56 36H61L58 54H53L51 48L49 54H44Z M63 36H76V40H68V43H75V47H68V50H76V54H63Z')
  draw(c,navy,'M23 60L44 56L64 57L86 52Q66 62 48 60Q32 59 23 60M32 63L49 61L63 62L55 64Z')
  star(c,70,19,5)
}

function moon(c){
  const dark='#080819',silver='#a7b2c7'
  for(const [x,y,s] of [[19,24,4],[12,44,2],[27,54,4],[82,32,5],[74,17,2],[76,54,2]])star(c,x,y,s)
  oval(c,white,50,37,25,26)
  draw(c,dark,'M30 30Q31 14 51 12Q36 16 35 28ZM61 15Q71 21 70 29L68 29Z')
  draw(c,silver,'M39 15L46 12L43 20L40 22ZM58 14L64 18L66 24L61 22Z')
  reflection(c,()=>{
    draw(c,white,'M30 27L23 29L22 42L28 50L32 46Z',dark,1.6)
    draw(c,dark,'M25 31L28 30L27 43L24 40Z')
  })
  draw(c,dark,'M29 33C30 17 70 17 71 33C73 46 58 57 50 57C42 57 27 46 29 33Z',dark,2)
  draw(c,white,'M31 39Q50 27 69 39Q60 54 50 54Q36 50 31 39')
  draw(c,dark,'M32 43Q49 34 68 42Q48 31 32 43M47 48L54 44L61 46L55 45Z')
  oval(c,dark,43,42,4,1.4);oval(c,silver,56,48,4,1);oval(c,white,43,42,2,.5)
  draw(c,null,'M36 29Q39 25 48 25',white,2)
  draw(c,null,'M32 52Q50 69 68 52M32 57L29 61L37 65L46 65M68 57L71 61L63 65L54 65',dark,1.6)
  draw(c,white,'M28 56L41 62H59L72 56L68 63Q50 70 32 63Z',dark,1.6)
  star(c,56,30,3.8)
  for(const [x,y] of [[46,29],[62,29],[34,35],[52,26],[63,33],[43,32],[50,31],[15,34],[81,49],[70,13]])oval(c,white,x,y,.83)
}

// Bold vector letters stay legible in the icon and on both sides of a cap.
function retro(c){
  const red='#ff4044'
  c.save()
  c.translate(2,6)
  c.scale(.83,1)
  c.rotate(-.11)
  draw(c,'#c7cfe0','M11 46L91 41L85 48L93 49L28 56L39 52L11 55Z')
  draw(c,red,'M21 20H51L45 31H15ZM56 20H73L70 23H53ZM53 26H84L81 29H50Z')
  draw(c,white,'M23 28Q27 22 33 25Q37 27 44 22Q39 30 33 28Q29 26 23 28')
  draw(c,ink,'M23 33H13L10 36V43L19 44V46H10V50H20L23 47V40L14 39V37H23Z M25 33H30V50H25Z M32 33H37L40 40L43 33H48V50H44V41L40 47L36 41V50H32Z M50 33H54V40L59 33H64L58 41L64 50H58L54 43V50H50Z M67 33H74L76 35V48L74 50H67L65 48V35Z M78 33H82V46H87V50H78Z M88 33H92V46H97V50H88Z')
  draw(c,white,'M69 37H72V46H69Z')
  draw(c,red,'M21 55H68L65 60H35ZM71 55H82L79 60H68Z')
  c.restore()
}

export const printArt={15:skull,16:fiesta,17:mummy,18:pumpkin,19:ripple,20:sweden,21:moon,22:retro}
