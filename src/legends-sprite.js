// Each material has a shadow, midtone and highlight. The thumbnails reuse the same layers.
export const skin = [
  ['#c1786b','#ffcfac','#fff0d6'], ['#b25847','#f7a56c','#ffda94'],
  ['#914539','#d77c48','#ffb46f'], ['#683235','#aa5739','#e18a55'], ['#401f2b','#774131','#b36648'],
]
export const hair = [
  ['#8c4231','#f5a735','#ffe586'], ['#421d2f','#884025','#d77f3a'],
  ['#100f25','#27233c','#53567a'], ['#681c37','#d64726','#ff9860'],
  ['#493283','#9565e4','#f2acff'], ['#555781','#b3c9df','#fff9ec'],
]
export const eyes = ['#1484de','#329863','#9c532c','#575385']
export const fabric = [
  ['#093173','#087eea','#4deaff'], ['#850e3c','#e91b4d','#ff8a75'],
  ['#44328f','#8846f8','#fb95ff'], ['#056158','#00b994','#85ffd2'],
  ['#9a4c10','#ffae09','#fff082'], ['#20284c','#506288','#e5fbff'],
]
const ink = '#060f26', pearl = '#ecffff', navy = '#101d43'
export const spriteSize = [112,180]

// Draw in a fixed pixel grid. Sample the center of each cell for clean edges at any display scale.
export function paintSwimmer(canvas, model, crop = [0,0,...spriteSize]) {
  const temp = document.createElement('canvas')
  const scale = 3
  temp.width = spriteSize[0]*scale
  temp.height = spriteSize[1]*scale
  const c = temp.getContext('2d')
  c.scale(scale,scale)
  c.lineJoin = c.lineCap = 'round'
  function path(points) {
    c.beginPath()
    for (let i=0; i<points.length; i+=2) c.lineTo(points[i],points[i+1])
  }
  function finish(color, width) {
    c.fillStyle=color
    c.fill()
    if (width) { c.lineWidth=width; c.strokeStyle=ink; c.stroke() }
  }
  function shape(color,points,width=0) { path(points); c.closePath(); finish(color,width) }
  function line(color,width,...points) { path(points); c.strokeStyle=color; c.lineWidth=width; c.stroke() }
  function oval(color,x,y,w,h,width=0) { c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); finish(color,width) }
  function sides(draw) {
    for (const sign of [1,-1]) {
      c.save()
      if (sign<0) { c.translate(112,0); c.scale(-1,1) }
      draw(sign)
      c.restore()
    }
  }
  const [shade,tone,light] = skin[model.skin]
  const [root,base,shine] = hair[model.hairColor]
  const [dark,mid,bright] = fabric[model.color]
  const broad = model.build === 1
  const shoulder = broad ? 31 : 35
  const waist = broad ? 40 : 42
  const short = model.suit === 1
  const sleeve = model.suit === 2
  // Feet, shins and knees
  sides(sign => {
    shape(shade,[38,107,55,110,52,128,50,136,50,146,46,163,46,171,44,174,29,174,27,171,36,163,37,152,35,142,38,132],2)
    shape(tone,[39,111,52,116,48,132,48,142,44,158,44,171,30,172,38,164,39,153,37,141,40,130],0)
    line(light,2,40,140,41,151,40,157)
    line(shade,1,39,133,43,135,46,134)
    line(light,2,41,130,45,131)
    line(light,1.4,32,170,38,167)
    line(shade,1,39,170,38,173)
    if (model.fins) {
      shape(dark,[35,161,46,162,48,172,40,177,20,177,18,173],2)
      shape(mid,[23,174,36,165,44,167,37,174])
      line(bright,2,23,174,35,165,40,165)
      line(bright,1,31,174,39,168)
    }
  })
  // Arms behind the torso
  sides(() => {
    shape(shade,[46,65,shoulder,66,shoulder-5,70,15,88,16,93,33,105,40,98,27,89,40,78],2)
    shape(tone,[42,67,shoulder,67,shoulder-4,71,17,89,19,92,32,101,34,98,24,90,25,87,38,74])
    line(light,2,shoulder+1,68,shoulder-3,71,shoulder-9,80)
    line(light,2,19,89,22,91)
    line(shade,1.5,26,83,29,82)
    if (sleeve) {
      shape(navy,[44,65,shoulder,65,shoulder-5,69,shoulder-10,77,shoulder+1,83,42,76],1.7)
      line(mid,3,shoulder-7,75,shoulder+1,79)
      line(bright,1.5,shoulder-7,73,shoulder,77)
    }
  })
  // Racing suits
  const hem = short ? 112 : 126
  shape(navy,[46,64,66,64,111-shoulder,67,110-shoulder,79,112-waist,92,75,105,75,hem,60,hem,56,110,52,hem,37,hem,37,105,waist,92,shoulder+2,79,shoulder+1,67],2)
  sides(() => {
    shape(dark,[shoulder+2,68,45,71,44,83,48,93,44,hem-1,38,hem-1,38,106,waist+1,92,shoulder+3,78])
    if (model.pattern === 0) {
      shape(mid,[shoulder+2,68,shoulder+6,72,waist+4,91,42,107,40,hem-2,38,hem-2,38,106,waist+1,92])
      line(bright,1.5,shoulder+3,73,waist+3,92,40,105)
    } else if (model.pattern === 1) {
      shape(mid,[39,76,56,86,56,95,waist+1,87])
      line(bright,2,40,76,56,86)
      line(mid,3,39,hem-12,51,hem-6)
      line(bright,1.3,39,hem-9,51,hem-3)
    } else {
      for(let y=74;y<hem-3;y+=9) {
        const x = y<102 ? 43 : 39
        shape(mid,[x,y,x+7,y+3,x+3,y+7])
        line(bright,1,x,y,x+3,y+2)
      }
    }
    line(dark,2,39,hem-2,51,hem-2)
    line(bright,1,39,hem-2,44,hem-2)
  })
  shape(tone,[49,54,63,54,63,63,69,65,64,73,59,76,53,76,48,73,43,65,49,63],1.5)
  shape(shade,[49,56,63,57,63,62,54,69,47,65,50,63])
  line(light,1.5,60,70,65,67)
  line(bright,1.6,42,66,48,74,53,77,59,77,65,74,70,66)
  if (sleeve) {
    shape(mid,[46,64,52,67,60,67,66,64,65,70,56,73,47,70],1)
    line(navy,1.4,56,73,56,94)
    line(pearl,1,57,73,57,78)
  }
  line(pearl,1.6,58,81,61,79,64,81,67,79)
  line(pearl,1,59,84,62,82,65,84)
  // Hands and wrist bands
  sides(sign => {
    shape(tone,[31,97,37,94,42,95,46,99,44,101,41,100,42,105,36,106,31,103],1.5)
    line(light,1.5,34,98,38,96,41,97)
    line(shade,1,37,101,41,102)
    line(shade,1,36,103,40,104)
    if (sign===1 && model.watch) {
      line(ink,5,27,100,32,94)
      oval(mid,29,97,3.8,3.8,1)
      line(pearl,1.4,28,97,30,96)
    }
  })

  // Hair behind the head
  if (!model.cap && model.hair === 0) {
    oval(root,42,18,14,14,2)
    oval(base,41,16,12,11)
    line(shine,3,32,14,36,9,42,7)
    line(root,2,38,22,41,15,46,12)
    line(mid,4,36,26,45,17)
  }
  if (!model.cap && model.hair === 3) {
    shape(root,[42,20,31,36,28,55,24,61,31,61,29,68,42,63,49,52,69,65,82,65,78,59,84,59,78,49,77,33,68,19],2)
    line(base,3,34,43,31,56,29,58)
    line(base,3,73,41,75,56,79,61)
  }
  // Face
  oval(shade,55,38,22,21,2)
  shape(tone,[37,32,45,23,66,24,75,34,75,48,72,55,64,60,53,60,44,56,38,50],1.8)
  shape(shade,[37,34,70,30,73,37,50,35,44,39,43,48,47,54,55,59,65,59,59,60,51,59,42,54,38,49])
  oval(tone,37,46,5,6,1.5)
  line(shade,2,35,45,37,44,39,47,37,48)
  line(light,1.5,64,35,70,36,73,39)
  for(const x of [51,68]){
    line(root,2,x-4,39,x-2,38,x+3,39)
    oval(pearl,x,46,4.7,4.6)
    oval(ink,x+.5,46,3.4,4.6)
    oval(eyes[model.eyes],x+1,47,2.4,3)
    oval(ink,x+.9,45,1.9,2.8)
    line(ink,1.8,x-4,43,x-2,41,x+3,42,x+4,44)
    oval(pearl,x,44,1.2,1.2)
    line(light,1.4,x-2,51,x+1,51)
  }
  line(shade,1.3,61,48,62,50,60,50)
  line('#6c2c32',1.4,55,54,59,55,64,54,65,53)
  line(light,1.1,58,57,61,57)
  if (model.cap) {
    const cap = model.cap === 1 ? fabric[model.color] : fabric[5]
    shape(cap[0],[32,41,32,30,36,22,44,16,56,14,66,16,74,22,78,31,77,42,70,35,48,35,40,42],2)
    shape(cap[1],[34,36,34,30,38,22,45,17,57,15,68,19,74,24,76,32,55,30,42,32])
    line(cap[2],3,38,26,43,21,51,18,59,18)
    line(pearl,1.5,46,25,50,22,54,24,58,21)
  } else {
    shape(root,[33,41,30,30,34,21,46,15,57,15,69,18,77,26,78,35,75,39,70,33,65,35,60,30,49,35,50,31,43,37,41,45,38,41],2)
    shape(base,[33,36,33,28,38,21,47,17,60,16,70,21,75,26,76,34,67,28,67,31,59,26,46,32,47,28])
    if (model.hair === 1) {
      shape(root,[34,38,28,31,35,31,29,19,37,21,36,13,44,17,60,10,57,14,71,12,79,21,74,21,81,29,67,26,50,32,51,28,42,34],1.8)
      shape(base,[35,33,37,28,32,22,42,24,39,17,45,20,54,15,54,18,69,14,77,21,68,19,75,25,62,23,49,30,51,26])
      line(shine,2.5,41,25,53,19,49,24,61,19)
      line(shine,2,60,20,68,17,73,19)
    } else if(model.hair === 2) {
      for (const [x,y] of [[35,33],[36,25],[42,20],[49,19],[58,17],[66,20],[73,24],[74,30],[48,27],[60,25]]) {
        oval(root,x,y,7,7,1)
        oval(base,x,y-1,6,5)
        line(shine,1.7,x-4,y-2,x-2,y-4,x+1,y-4)
      }
    } else {
      line(shine,3,36,28,42,22,51,19,48,23,58,18)
      line(shine,2,63,20,69,23,72,27)
      line(root,1.6,41,30,51,25,56,21)
      line(root,1.6,61,21,66,26,71,28)
    }
  }
  if (model.goggles) {
    const lens = fabric[[0,0,4,2][model.goggles]]
    line(ink,5,33,35,46,30,76,30)
    line(lens[1],1.8,33,35,46,30,76,30)
    for (const x of [49,69]) {
      shape(lens[0],[x-8,28,x-6,24,x+6,24,x+8,27,x+7,34,x+4,36,x-5,36,x-8,33],2)
      shape(lens[1],[x-6,28,x-4,25,x+5,25,x+6,28,x+5,32,x-5,34])
      line(lens[2],3,x-5,29,x-3,27,x+4,27)
      line(pearl,1.6,x-5,31,x-1,26)
      line(pearl,1,x+2,34,x+5,32)
    }
  }
  const [x,y,w,h]=crop
  canvas.width=w
  canvas.height=h
  const target=canvas.getContext('2d')
  target.imageSmoothingEnabled=false
  target.drawImage(temp,x*scale,y*scale,w*scale,h*scale,0,0,w,h)
}
