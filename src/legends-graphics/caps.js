import { clubCrest } from './club-crest.js'
import { swimClub } from '../../shared/legends-swim-clubs.js'
import { capPrints, clubCap, goalCap, huntCaps, options } from '../../shared/legends-player.js'
import { printArt } from './cap-prints.js'
// IDs are saved with the swimmer. Keep the four original colours in their slots.
const black = '#141522', blue = '#0859df', white = '#f3faff'
const bases = [null, blue, '#11285b', blue, white, black, black, black, '#00c9ec', white, black, white, black, white, '#15151c',
  '#ca1323', '#fff8e9', '#140d29', '#ff7814', '#16b681', '#ffcf15', '#0a0c17', '#f7f8ff', '#072350',
  '#381442','#241965','#003e50','#052569']
export const capColor = (id,club) => id===clubCap?swimClub(club).ink:bases[id]
export const capName = (id,club) => id===clubCap&&club&&club!=='sss'?swimClub(club).short:capNames[id]
export const capNames = options.cap
export const capOrder = [...capPrints,13,5,6,7,8,9,10,11,12,1,2,3,4,14,goalCap,...huntCaps]

// One drawing for the shop, the portraits and the full swimmer. Only the lower
// edge changes shape when worn, leaving the forehead clear for the goggles.
export function drawCap(c, id, worn=false, mirrored=false, club) {
  const ink = '#040b20'
  function fill(color, path) {
    c.fillStyle = color
    c.fill(new Path2D(path))
  }
  c.save()
  if (worn) {
    c.translate(30,8)
    c.scale(.5,.46)
  }
  c.lineJoin='round'
  c.strokeStyle=ink
  c.lineWidth=worn ? 4 : 2
  if (id===8) {
    const spikes = new Path2D('M18 22L20 2L36 8L47 -8L58 5L74 -4L78 15L96 12L91 31L104 39L94 55Z')
    c.fillStyle='#ff7035'
    c.fill(spikes)
    c.stroke(spikes)
    fill('#ffcc63','M22 13L22 5L32 10ZM40 7L47 -5L50 1ZM66 6L73 -1L73 4ZM83 18L94 14L91 20Z')
  }
  const shell=new Path2D('M3 53C3 23 22 2 50 2C78 2 97 23 97 53L96 73' +
    (worn?'Q84 54 74 56L40 56Q26 57 19 74L4 73Z':'Q50 68 4 73Z'))
  c.save()
  c.clip(shell)
  drawCapPrint(c,id,mirrored,club)
  const sheen=c.createRadialGradient(39,29,13,48,41,54)
  sheen.addColorStop(0,'#ffffff08')
  sheen.addColorStop(.5,'#12245600')
  sheen.addColorStop(1,'#031039a6')
  c.fillStyle=sheen
  c.fillRect(0,0,100,75)
  fill('#ffffff59','M9 39Q14 15 44 6L32 12L35 12Q18 19 9 39Z')
  fill('#ffffff4a','M78 15Q91 24 93 47L89 40Z')
  c.restore()
  c.stroke(shell)
  c.restore()
}

// Draw the same 100 × 75 design inside any fitted cap silhouette.
export function drawCapPrint(c,id,mirrored=false,club) {
  const base = capColor(id,club)
  const ink = '#040b20'
  function fill(color, path) {
    c.fillStyle = color
    c.fill(new Path2D(path))
  }
  function dot(color,x,y,r) {
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  function rect(color,x,y,w,h) {
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  rect(base,-60,-60,220,220)
  if(huntCaps.includes(id)){
    const index=huntCaps.indexOf(id)
    const light=['#ffda48','#79ffcd','#ffb269','#95faff'][index]
    const shadow=['#ff346b','#9d54ff','#fa357e','#0b85ff'][index]
    const fire=c.createLinearGradient(46,12,52,54)
    fire.addColorStop(0,light)
    fire.addColorStop(1,shadow)
    fill(shadow,'M-12 73Q20 57 51 64T118 55V88H-12Z')
    fill(light,'M-12 66Q16 52 47 60T116 51Q89 71 47 63T-12 71Z')
    if(index===0){
      for(const side of [1,-1]){
        c.save()
        if(side<0){c.translate(100,0);c.scale(-1,1)}
        fill(fire,'M49 41Q43 19 13 14Q20 31 33 33L20 31Q25 44 38 43Q29 58 47 51Z')
        fill('#fff2bc','M46 40L23 22Q39 27 46 40M44 44L35 48L38 44Z')
        c.restore()
      }
      fill(light,'M50 25L54 37L50 53L46 37Z')
    }else if(index===1){
      fill(fire,'M-4 40L16 23L22 34L38 12L45 37L63 9L75 30L101 12L87 41L66 25L46 56L34 32L19 49Z')
      fill(light,'M10 40L39 15L45 37L63 9L75 30L105 12L74 35L63 20L45 47L36 24Z')
      fill('#fffacf','M66 31L68 40L78 43L68 45L66 54L64 45L55 43L64 40Z')
    }else if(index===2){
      fill(fire,'M41 62Q43 46 31 42Q15 35 17 20Q25 34 31 31L30 16Q34 16 37 34L46 39Q51 22 40 10Q57 16 53 33Q66 29 64 13Q75 24 61 36Q52 42 54 46Q68 46 79 25Q83 47 59 51L55 64Z')
      for(const [x,y,r] of [[19,45,3],[75,16,2],[80,48,4],[25,15,2],[54,10,2]])dot(light,x,y,r)
    }else{
      fill(fire,'M-7 54C33 56 26 10 60 11Q84 12 86 37Q64 18 58 40Q56 55 107 37L103 51Q62 67 34 52Z')
      fill('#e0ffff','M18 45Q40 6 62 12Q83 13 86 37Q73 22 61 31L62 24Q49 22 40 34L43 25Z')
      for(const [x,y,r] of [[29,23,3],[18,33,2],[66,38,3],[38,14,1.8]])dot(light,x,y,r)
    }
    return
  }
  if(id===goalCap){
    const glow=c.createLinearGradient(51,10,69,46)
    glow.addColorStop(0,'#fffcd4')
    glow.addColorStop(.55,'#ffdc56')
    glow.addColorStop(1,'#fb841d')
    fill('#06bfd3','M-8 45Q32 61 85 11Q46 62 -8 67Z')
    fill('#86fff4','M0 37Q21 48 52 32Q24 53 0 46Z')
    fill(glow,'M-6 69Q44 62 77 30Q44 71 -6 75ZM59 9L63 24L79 25L66 34L70 48L58 39L45 47L50 32L38 23L54 24Z')
    fill('#fffbd3','M59 9L58 31L38 23L54 24ZM58 31L70 48L58 39Z M29 17L31 23L37 25L31 27L29 33L27 27L21 25L27 23Z')
    dot('#ffdc56',81,41,2.4)
    dot('#a4fff9',38,14,1.6)
    return
  }
  if(printArt[id]){
    c.save()
    c.lineJoin='round'
    c.lineCap='round'
    if(mirrored){
      c.translate(100,0)
      c.scale(-1,1)
    }
    printArt[id](c)
    c.restore()
    return
  }
  const gold=c.createLinearGradient(22,10,65,58)
  for(const [offset,color] of [[0,'#ffb132'],[.33,'#fff6b8'],[.55,'#ffbf35'],[.85,'#ffe58f'],[1,'#b97918']]) gold.addColorStop(offset,color)
  // Keep the flag on a left-facing swimmer oriented as in the wardrobe.
  c.save()
  if(mirrored && [3,9,11,13,14].includes(id)){
    c.translate(100,0)
    c.scale(-1,1)
  }
  switch(id) {
    case 14: {
      fill('#43496642','M-5 26L14 12L36 12L41 6L68 6L83 17L110 22L81 24L61 15L37 22L20 21L3 36Z')
      fill('#060a1d66','M18 60L34 54L50 57L65 56L88 43L105 44L75 53L64 63L42 61L28 58Z')
      clubCrest(c,49,37,69,false,club)
      break
    }
    case 1:
    case 2:
    case 4:
      fill(id===4 ? '#152c70' : white,'M17 49Q32 47 44 31Q56 16 75 29Q63 26 59 34Q64 32 67 37Q58 35 56 41Q52 36 55 31Q45 50 17 49Z')
      fill('#28caff','M34 53Q47 47 53 46Q64 45 70 40Q64 50 34 53Z')
      break
    case 3:
      fill('#ffdf26','M2 32Q53 19 99 30L99 43Q49 32 2 46Z')
      fill('#ffdf26','M35 2L48 0L42 73H28Z')
      break
    case 5: {
      // A silver muzzle against a flame-shaped mane.
      fill('#ae1136','M9 49L28 34L19 33L38 20L33 13L49 17L61 8L61 15L78 12L72 22L92 31L79 33L95 55L75 48L78 65L58 52L54 66L41 49L27 46Z')
      fill('#ff3141','M16 40L30 29L28 34L46 19L42 27L55 16L53 24L70 16L64 25L83 31L73 32L86 46L67 37L74 55L57 43L59 57L47 44L43 34L30 40ZM6 56L19 47L16 53L28 52L18 60Z')
      fill(black,'M23 41L36 31L47 30L58 23L57 33L63 36L55 39L65 50L50 44L45 60L35 53L28 54L26 48Z')
      fill(white,'M19 41L36 33L46 32L38 37L48 36L39 43L35 49L28 45L33 50L29 53L24 45L29 43Z M53 25L65 22L59 28L71 32L58 30L51 36Z M67 37L81 44L74 44L84 54Z M42 47L48 44L45 53Z')
      fill('#ffca55','M37 33L46 31L40 35Z')
      break
    }
    case 6:
      fill(gold,'M10 40L33 32L38 24L51 23L68 9L63 21L81 18L72 27L90 32L64 34L86 47L53 39L68 53L49 46L54 63L35 48L22 49L23 55L14 49Z')
      fill(black,'M11 40L21 40L16 46ZM32 35L46 29L40 35ZM48 25L60 17L54 25ZM24 43L49 36L41 41L52 50L37 44L31 48Z')
      fill(gold,'M73 50L92 55L86 59L73 56L58 64Z')
      break
    case 7:
      fill(gold,'M0 49Q30 42 57 44L51 51Q24 50 1 57ZM61 44L71 45L65 52L55 51ZM75 45L84 46L78 53L69 52Z')
      fill(gold,'M31 33L43 21L50 28L59 19L72 31L60 27L50 37L42 29Z')
      break
    case 8:
      dot(white,36,29,14)
      dot(ink,31,30,8)
      dot(white,29,27,3)
      for (const [x,y,r] of [[60,17,5],[70,28,8],[56,31,3],[84,41,4],[66,49,6]]) dot(y>40?'#ff6436':'#00738e',x,y,r)
      fill(ink,'M6 48Q26 54 51 41Q32 66 6 48Z')
      fill(white,'M15 50L20 44L24 50L30 44L34 48L39 40L44 45Q28 52 15 50Z')
      break
    case 9:
      fill(blue,'M1 22L24 10L20 19L45 13L39 17L60 18L76 9L70 19L88 20L83 23L102 36L96 62L69 55L75 61L42 50L26 65L32 49L8 53L14 46L0 41Z')
      fill('#ffcf08','M5 16L49 30L61 10L71 14L59 34L99 48L97 59L52 43L36 62L26 59L41 38L1 24Z')
      break
    case 10:
      rect(white,22,18,56,35)
      rect('#0b0b13',24,20,52,10)
      rect('#f72537',24,30,52,11)
      rect('#ffce31',24,41,52,10)
      break
    case 11:
      rect('#e60f34',21,16,58,37)
      rect(white,36,16,12,37)
      rect(white,21,28,58,12)
      rect('#091d57',39,16,6,37)
      rect('#091d57',21,31,58,6)
      break
    case 12: {
      const sun=c.createLinearGradient(0,12,0,54)
      sun.addColorStop(0,'#fa3159')
      sun.addColorStop(.52,'#ff9b11')
      sun.addColorStop(1,'#fff04b')
      dot(sun,50,37,23)
      for(const y of [26,33,38,43,48]) rect(black,21,y,58,2)
      fill(black,'M10 41L28 33L39 39L46 36L61 42L77 34L91 39V61H10Z')
      fill(sun,'M9 43H91L57 46L74 48L38 49L46 46ZM28 52L65 51L48 55ZM39 58L60 57L50 60Z')
      break
    }
    case 13:
      // Vector lettering keeps the print independent of device fonts.
      c.save()
      c.translate(35,22)
      c.rotate(-.25)
      c.scale(.75,.97)
      c.translate(-29,-5)
      fill('#0a255c',
        'M7 0H2L0 2V5L5 6V8H0V10H6L8 8V5L3 4V2H7Z M9 0H12V10H9Z '+
        'M13 0H16L18 4L20 0H23V10H20V5L18 8L16 5V10H13Z M24 0H27V4L30 0H33L29 5L33 10H30L27 6V10H24Z '+
        'M35 0H40L42 2V8L40 10H35L33 8V2Z M43 0H46V8H50V10H43Z M51 0H54V8H58V10H51Z')
      rect(white,36,2,3,6)
      c.restore()
      c.save()
      c.translate(79,27.5)
      c.transform(.79,.36,.07,.87,0,0)
      rect(ink,-11,-8,22,16)
      rect(white,-10,-7,20,14)
      rect('#07399a',-5,-7,3.8,14)
      rect('#07399a',-10,-2,20,4)
      c.restore()
      break
  }
  c.restore()
}
