import { capColor, drawCapPrint } from '../caps.js'

// Traced on Leo's 1024 × 1536 portrait. Keep the two original ears, the
// side of the jaw and the neck when tucking the curls inside the cap.
export const leoHairMask = 'M0 197H396V155L401 141Q397 120 398 96L498 32L570 87L570 121L572 147Q564 171 544 172L546 182L548 194L553 210H1024V1536H0Z'
const ink='#070d24'
export const clearGoggles=5
// A single tensioned hem runs from the forehead to the back of the head.
// The ear begins at y=117. Leave the temples and the tops of the ears free.
const hem='M396 113C414 99 454 88 483 82C517 78 547 91 573 112'
const dome='C578 53 539 9 484 9C434 9 388 47 396 113Z'
const crown=hem+dome

function shape(c,path,fill,width=0) {
  const p=new Path2D(path)
  c.fillStyle=fill
  c.fill(p)
  if(width){
    c.strokeStyle=ink
    c.lineWidth=width
    c.stroke(p)
  }
}
function blend(g,stops) {
  for(const [at,color] of stops)g.addColorStop(at,color)
  return g
}

// The art stays registered on the dome when the goggles move.
function cap(c,id) {
  if(id===8) {
    shape(c,'M402 78L389 48Q388 45 392 44L422 43L419 13Q419 9 424 11L446 22L464 3Q466 1 468 4L481 14L516 3Q520 2 520 6L519 25L555 19Q559 19 558 24L552 46L580 49Q584 49 582 54L569 74L590 91Q594 94 590 96L572 109L532 54L463 40Z','#fa5a23',3)
    shape(c,'M392 47L398 60L396 50L415 46ZM422 14L423 29L425 18L439 23ZM466 6L457 14L466 10L473 10ZM517 6L501 10L514 10L516 17ZM555 22L536 25L550 26L553 33ZM566 52L579 52L574 61L575 55Z','#ffde75')
  }
  // Sideburn contours and the short shadow beneath the stretched silicone.
  shape(c,'M395 109Q396 130 400 144L402 143Q400 121 400 107ZM569 106L573 109L569 126Q574 143 565 155Q571 139 565 124Z',ink)
  shape(c,hem+'L570 118Q522 84 483 87C450 93 416 105 398 119Z','#36142766')
  const shell=new Path2D(crown)
  c.save()
  c.clip(shell)
  // The compact prints cover just the front of the cap.
  c.fillStyle=capColor(id)
  c.fillRect(385,0,200,170)
  c.save()
  if(id===13){
    c.translate(488,56)
    c.scale(1.7,1.27)
  } else if(id===3){
    c.translate(484,74)
    c.rotate(-.27)
    c.scale(2.16,2.1)
  } else {
    c.translate(484,35)
    c.rotate(-.078)
    if(id===10 || id===11)c.scale(.93,.73)
    else if(id===8)c.scale(1.23,.99)
    else c.scale(.96,.75)
  }
  c.translate(-50,-37)
  drawCapPrint(c,id)
  c.restore()

  // Broad, diffuse pool light and fine folds at the sides of the thin rim.
  c.fillStyle=blend(c.createRadialGradient(444,36,13,479,60,106),[
    [0,'#e1faff42'],[.46,'#88aff80c'],[.69,'#17244414'],[.97,'#16244963'],[1,'#699edd59']])
  c.fillRect(385,0,200,125)
  shape(c,'M398 85Q408 28 473 13Q413 31 398 85M408 67Q417 42 443 34Q421 45 408 67','#e0f6ff77')
  shape(c,'M522 18Q567 33 575 101Q566 44 522 18M548 41Q560 51 564 67Z','#caebff9c')
  shape(c,'M396 104Q423 88 448 87Q419 93 396 108ZM528 81Q552 85 574 101L563 92L574 98L574 105Q555 89 528 81','#19265a2e')
  shape(c,'M397 108Q420 93 441 91Q414 99 397 111ZM537 85Q557 90 573 104Q553 90 537 85','#e1faff66')
  c.strokeStyle='#02133440'
  c.lineWidth=7
  c.stroke(new Path2D(hem))
  c.restore()
  c.lineWidth=2.7
  c.strokeStyle=ink
  c.stroke(shell)
}

// A narrow elastic passes through the outer holes of the two cups.
// It disappears under the cap or curls at the back of the head.
function straps(c,cap,onEyes) {
  c.save()
  // Join the bands to the outside edge, even where they cross the hem.
  if(cap)c.clip(new Path2D('M396 113L402 149L569 125L573 112'+dome))
  else c.clip(new Path2D(onEyes ?
    'M396 113L534 90Q550 102 571 91Q559 102 571 111Q553 111 547 124L416 153L395 141Q405 137 396 113Z':
    'M386 104Q401 90 401 63L514 35Q541 41 549 68Q550 79 558 86L415 104Z'))
  const strips=onEyes ? [
    'M417 138L390 120M417 140L390 128',
    'M521 116Q548 106 580 78M522 119Q555 111 580 95',
  ] : [
    'M417 73Q397 83 389 95M417 76Q399 87 389 101',
    cap ? 'M509 55Q550 70 576 96M509 58Q548 77 575 104' :
      'M509 55Q539 49 568 61M509 58Q538 57 570 74',
  ]
  for(const strip of strips){
    const path=new Path2D(strip)
    c.strokeStyle=ink
    c.lineWidth=4
    c.stroke(path)
    c.strokeStyle='#465471'
    c.lineWidth=1.5
    c.stroke(path)
  }
  c.restore()
}

// A Swedish cup has a small viewing face and a deeper, transparent side
// wall. The outside corner sits lower than the attachment at the nose.
const cup='M10 -6C11 -17 22 -21 36 -19C51 -17 62 -10 62 1C62 14 54 20 41 19C23 18 10 9 10 -6Z'
const windowPath='M12 -7C12 -16 21 -18 33 -16C48 -14 55 -9 55 -1C55 9 49 14 40 13C24 12 12 5 12 -7Z'

function lens(c,colors,side,clear) {
  const [deep,mid,light,flash]=colors
  c.save()
  c.scale(side===1?1:-.89,1)
  shape(c,'M11 0Q15 16 41 22Q60 25 64 6L60 0L45 14Q23 10 11 0Z','#20173554')
  if(!clear)shape(c,cup,ink)
  shape(c,cup,blend(c.createLinearGradient(36,-18,30,18),[
    [0,'#c7e9ff91'],[.25,'#253b6263'],[.66,'#07112a26'],[.94,'#11192cbf'],[1,ink]]),2.3)
  shape(c,'M16 5Q29 17 43 15Q55 15 59 4Q59 17 45 18Q28 18 16 5','#bacee688')
  shape(c,'M51 -13Q60 -10 61 -4L62 3Q60 9 55 11L57 0Z','#152440af')
  shape(c,'M56 -9Q60 -7 60 -2L58 -2Z M41 16Q53 16 57 9Q54 17 41 16','#e4faff')
  shape(c,windowPath,blend(c.createLinearGradient(25,-17,40,13),[
    [0,deep],[.35,mid],[.65,light],[.94,flash],[1,light]]),1.3)
  c.save()
  c.clip(new Path2D(windowPath))
  shape(c,'M10 -3Q32 -8 57 1V-19H10Z','#0a1e4533')
  shape(c,'M10 -4Q31 -10 56 0Q34 -7 11 -2Z','#e7f8ff95')
  shape(c,'M15 -8Q16 -18 32 -15Q19 -14 15 -8M36 -14Q45 -13 51 -7Z','#fff')
  shape(c,side===1?'M35 -17L41 -15L32 -5H28ZM43 -14L45 -13L37 -5H35Z':
    'M45 -14L38 -15L44 -3H49ZM35 -16H33L39 -5H41Z','#f4ffff88')
  shape(c,'M23 6Q42 16 51 6Q44 17 23 6',clear?'#ffffff66':'#ffffffb0')
  c.restore()
  c.restore()
}

export function drawLeoGoggles(c,kit,fit,colors) {
  const onEyes=kit.position===1
  const [x,y,angle]=onEyes?fit.eyes:fit.brow
  straps(c,kit.cap,onEyes)
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  if(!onEyes)c.scale(.95,.91)
  if(onEyes)c.translate(1,1)
  drawCups(c,colors,kit.goggles===clearGoggles)
  c.restore()
}

export function drawCups(c,colors,clear) {
  lens(c,colors,-1,clear)
  lens(c,colors,1,clear)
  // Narrow sleeved drawstring with small loops at either end.
  shape(c,'M-12 -10Q0 -11 13 -10V-5Q0 -6 -12 -5Z','#93accc',1.25)
  shape(c,'M-11 -10H13V-8H-11Z','#effbff')
  shape(c,'M-10 -11H-7V-4H-10ZM8 -12H11L10 -5H7Z','#e3efff')
}

export function drawLeoHeadgear(c,kit,fit,colors) {
  if(kit.cap)cap(c,kit.cap)
  if(kit.goggles)drawLeoGoggles(c,kit,fit,colors)
}
