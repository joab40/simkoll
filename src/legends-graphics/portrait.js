import { lenses } from './goggle-styles.js'
import { drawCap } from './caps.js'
import { avatarScale, scaleAt } from './proportions.js'
import { skin, hair, eyes, fabric } from './materials.js'
import { avatarCategory } from '../../shared/legends-player.js'

const ink = '#060f26', pearl = '#ecffff', navy = '#101d43'
export const spriteSize = [112,214]

export const wearsJammers = model => avatarCategory(model.avatar)==='Herr'

// Keep the full drawing resolution for the editor and the team lineup.

export function paintSwimmer(canvas, model, crop = [0,0,...spriteSize]) {
  const temp = document.createElement('canvas')
  const scale = 3
  temp.width = spriteSize[0]*scale
  temp.height = spriteSize[1]*scale
  const c = temp.getContext('2d')
  c.scale(scale,scale)
  c.lineJoin = c.lineCap = 'round'
  function path(points, rounded=false) {
    c.beginPath()
    if (!rounded) {
      for (let i=0; i<points.length; i+=2) c.lineTo(points[i],points[i+1])
      return
    }
    // Soften the vertices of the silhouette but keep the printed details crisp.
    const n=points.length
    for (let i=0; i<n; i+=2) {
      const x=points[i], y=points[i+1]
      function corner(j) {
        const dx=points[j]-x, dy=points[j+1]-y
        const k=Math.min(.38, 3/(Math.hypot(dx,dy)||1))
        return [x+k*dx,y+k*dy]
      }
      c.lineTo(...corner((i+n-2)%n))
      c.quadraticCurveTo(x,y,...corner((i+2)%n))
    }
  }
  function gradient(x1,y1,x2,y2,...colors) {
    const g=c.createLinearGradient(x1,y1,x2,y2)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function finish(color, width) {
    c.fillStyle=color
    c.fill()
    if (width) { c.lineWidth=width*.69; c.strokeStyle=ink; c.stroke() }
  }
  function shape(color,points,width=0) { path(points,true); c.closePath(); finish(color,width) }
  function line(color,width,...points) { path(points); c.strokeStyle=color; c.lineWidth=width*.8; c.stroke() }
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
  const compact = model.build === 2
  const tall = model.build === 3
  const shoulder = broad ? 31 : compact ? 33 : 35
  const waist = compact ? 38 : broad ? 40 : 42
  const short = model.suit === 1
  const sleeve = model.suit === 2
  const jacket = model.suit === 3
  const relaxed = !model.paddles && !sleeve && !jacket
  const crossed = relaxed && model.avatar===2 && !model.watch
  const armDown = sign => !model.paddles && (jacket || crossed || (relaxed && model.avatar===0 && sign===-1))
  const jammers = wearsJammers(model) && model.suit < 2
  const technical = model.pattern >= 3
  const badge = model.color === 6 && model.pattern === 3 ? '#ffc844' : pearl
  // Match the neck at y=50, hips at 112 and knees at 135 across suit lengths.
  c.save()
  c.translate(0,112)
  c.scale(1,compact ? 1.21 : 1.45)
  c.translate(0,-110)
  // Feet, shins and knees
  if (!model.garmentOnly) sides(sign => {
    // Front foot turned towards the viewer. Back foot angled out.
    if (sign===1) c.transform(1,0,-.045,1.035,5,-4)
    const front = sign===1
    const leg = new Path2D(front
      ? 'M37 110 L55 110 Q53 122 50 131 C51 145 45 150 46 163 Q46 168 48 171 Q49 175 45 175 L33 175 Q29 174 32 170 L37 164 Q39 161 36 145 Q34 139 37 131 Z'
      : 'M37 110 L55 110 Q55 120 51 130 C53 140 45 151 46 163 L47 171 Q46 174 43 174 L28 174 Q22 174 25 171 Q34 167 36 162 C38 155 32 145 35 138 L37 131 Z')
    c.fillStyle=gradient(35,0,50,0,tone,tone,shade)
    c.fill(leg)
    c.strokeStyle=ink; c.lineWidth=1; c.stroke(leg)
    c.save()
    c.clip(leg)
    shape(tone,[34,117,51,121,47,135,49,139,43,156,43,166,49,172,26,174,37,161])
    shape(shade,[36,130,44,132,51,129,48,134,42,135])
    shape(light,[38,136,41,134,43,138,39,154,38,142])
    line(light,1.3,39,129,42,130)
    line(light,1,39,153,39,160,37,164)
    line(light,1.4,front?35:30,170,39,166)
    for (let i=0;i<4;i++) {
      const x=front?34+3*i:27+2*i
      line(shade,.7,x,175,x+(front?0:1),172-i*.18)
    }
    c.restore()
    if (model.fins) {
      // Short silicone blade, exposed heel and contrasting foot pocket.
      const black = model.finColor===1
      shape(black?'#101525':'#a8b7d1',[35,162,42,165,47,164,47,172,37,177,12,177,11,171,26,168],1.7)
      shape(black?'#2a2b3c':'#f6f9ff',[13,172,26,169,35,163,40,166,45,165,45,171,36,175,14,175])
      line('#c4cfdf',1.4,22,172,34,165,41,167)
      line(black?'#848ea5':'#cd2643',2,32,169,36,170)
      line('#dce5fc',1.6,36,162,39,164,46,162)
      line('#96a7bf',1,15,175,27,173,32,173)
    }
  })
  c.restore()
  c.save()
  // Shift shoulders over the supporting leg, keeping the hips and the
  // separate portrait crops aligned with the same outfit anchors.
  const stance=model.garmentOnly?0:[-3,1.5,3,-2,0][model.avatar]
  c.translate(0,112)
  c.transform(1,0,-stance/59,1,0,0)
  c.scale(1,1.23)
  c.translate(0,-110)
  if (model.resistance && !model.garmentOnly) {
    line(ink,2,41,98,28,102,17,121,13,137)
    if (model.resistance===1) {
      line(ink,1.5,17,120,4,144,11,150,26,145,17,120)
      shape('#da7206',[5,140,14,137,25,141,31,151,23,161,9,160,1,152],1.6)
      shape('#ffdf14',[5,141,14,138,24,142,30,151,17,155,8,157,2,151])
      line('#fff48a',2,4,147,10,142,14,141)
      line('#f59a00',1,14,138,15,151,7,158)
      line('#faaf08',1,23,143,15,151,26,153)
    } else {
      for (let i=0;i<4;i++) {
        oval('#0000',15+i*2,143,8,17,3)
        line('#465675',1,14+i*2,127,11+i*2,131,9+i*2,137)
      }
      line('#8796b7',1,7,139,10,131,13,128)
      line(pearl,2,12,126,16,128)
    }
  }
  // Free hands allow different poses. Paddles always stay visible in the hands.
  if (!model.garmentOnly) sides(sign => {
    if (armDown(sign)) {
      if (jacket) {
        shape('#8293bc',[41,64,33,65,28,69,23,89,29,101,39,99,36,89,42,76],2)
        shape(pearl,[41,65,33,66,29,70,25,88,31,96,34,94,32,89,38,77])
        line(model.avatar===3?'#da2037':mid,3,36,67,31,71,26,86)
        return
      }
      const relaxedArm=new Path2D(crossed?
        'M42 65Q30 62 28 76L26 86Q28 94 37 89L41 75Z':
        'M42 65Q32 61 29 70Q26 77 27 84C24 90 28 97 28 102Q26 107 30 113L33 114L36 110L35 102Q34 98 36 92L38 81L42 75Z')
      c.fillStyle=gradient(26,72,40,76,light,tone,tone,shade)
      c.fill(relaxedArm);c.strokeStyle=ink;c.lineWidth=1.1;c.stroke(relaxedArm)
      line(light,1.6,36,66,32,68,30,72)
      if (!crossed) {
        line(shade,1.25,36,79,34,85,32,86)
        line(light,1,28,88,29,97)
        line(shade,.8,30,107,31,112)
        line(shade,.8,32,108,33,112)
        line(shade,.9,34,104,33,107,34,108)
      }
      return
    }
    const bentArm=new Path2D('M44 65Q'+shoulder+' 61 '+(shoulder-6)+' 70Q22 77 16 86Q13 89 17 93Q22 99 34 104L39 98Q33 91 26 88Q37 82 40 77Z')
    c.fillStyle=gradient(23,75,35,93,light,tone,tone,shade)
    c.fill(bentArm);c.lineWidth=1.1;c.strokeStyle=ink;c.stroke(bentArm)
    shape(tone,[17,88,22,88,33,97,32,101,22,96,17,91])
    line(light,1.4,shoulder+2,66,shoulder-2,67,shoulder-5,71)
    line(light,1.6,18,89,20,92,27,96)
    line(shade,1,26,84,31,82)
    if (sleeve) {
      shape(navy,[44,65,shoulder,65,shoulder-5,69,shoulder-10,77,shoulder+1,83,42,76],1.7)
      line(mid,3,shoulder-7,75,shoulder+1,79)
      line(bright,1.5,shoulder-7,73,shoulder,77)
    }
  })
  // Racing suits
  const hem = short ? 112 : 128
  const suitColor = !technical && (model.color === 0 || sleeve) ? navy : dark
  const suitShade = gradient(36,67,78,91,suitColor,dark,suitColor,ink)
  shape(suitShade,[46,64,66,64,111-shoulder,67,110-shoulder,79,112-waist,92,76,105,76,117,74,hem,59,hem,56,110,53,hem,38,hem,36,117,36,105,waist,92,shoulder+2,79,shoulder+1,67],1.6)
  line(ink,1,48,105,56,110,64,105)
  sides(() => {
    shape(dark,[shoulder+2,68,45,71,44,83,48,93,44,hem-1,38,hem-1,38,106,waist+1,92,shoulder+3,78])
    if (technical) {
      const panel = model.color===0 ? '#12499a' : mid
      shape(gradient(36,76,52,89,panel,dark),[shoulder+3,68,44,68,51,78,56,86,46,91,waist+1,88])
      shape(gradient(36,96,55,104,dark,panel,dark),[waist+1,94,47,98,54,108,49,hem-2,38,hem-2,37,106])
      line(bright,1.3,shoulder+3,77,waist+3,92,40,101,39,110,42,hem-3)
      line(bright,.8,waist+3,92,50,99,54,108)
      line('#ffffff99',.7,40,104,40,111,42,hem-7)
      line(bright,1,shoulder+3,70,shoulder+5,78)
      if (model.pattern === 4) {
        line(bright,1,39,109,48,103,44,109,52,108)
        line(bright,1,41,124,44,116,49,112,50,109)
        line(bright,1,39,112,46,119,50,120)
        if (!short) line(bright,1.3,40,126,44,121,50,118)
      }
    } else if (model.pattern === 0) {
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
    // Each racing fabric has its own seam layout, independent of the print.
    if (model.raceSuit === 1) {
      line(bright,2,42,99,49,105,46,hem-2)
      line(pearl,1,39,102,45,106,42,hem-2)
    } else if (model.raceSuit === 2) {
      shape(mid,[40,100,48,103,54,109,47,107,38,109])
      line(pearl,1,39,109,47,107,53,109)
      line(bright,1,40,100,48,103,53,108)
    } else if (model.raceSuit === 3) {
      line(bright,1,40,100,39,hem-5,50,hem-5)
    }
    line(dark,2,39,hem-2,51,hem-2)
    if (!technical) line(bright,1,39,hem-2,44,hem-2)
  })
  if (jammers) {
    shape(tone,[49,54,63,54,64,62,76,66,79,71,75,82,72,93,72,99,60,101,41,99,40,90,35,80,33,69,48,62],1.4)
    shape(shade,[49,56,63,57,63,62,54,69,47,65,50,63])
    shape(shade,[34,72,39,78,42,85,44,98,40,98,39,88])
    line(shade,1.1,43,78,50,80,55,80,60,78)
    line(shade,1.1,63,78,68,80,74,79)
    line(shade,1,46,85,53,83,58,84,59,90)
    line(shade,1,63,84,68,84,71,86)
    line(light,1.6,67,65,74,68)
    line(light,1,37,68,43,66)
    line(shade,1.7,59,94,59,95)
    line(ink,2.4,41,99,56,101,72,99)
    line(mid,1,42,101,56,103,71,101)
  } else {
    shape(tone,[49,54,63,54,63,63,67,65,63,71,59,73,53,73,48,71,45,65,49,63],1.5)
    shape(shade,[49,56,63,57,63,62,54,69,47,65,50,63])
    line(light,1.5,60,70,64,67)
    line(technical ? mid : bright,1.6,44,66,48,72,53,74,59,74,64,72,68,66)
    if (sleeve) {
      shape(mid,[46,64,52,67,60,67,66,64,65,70,56,73,47,70],1)
      shape(navy,[shoulder+1,65,46,64,53,72,61,72,66,64,111-shoulder,66,111-waist,92,75,99,55,102,37,99,waist+1,91])
      line('#5970aa',.9,42,68,37,78,39,89)
      line(navy,1.4,56,73,56,94)
      line(pearl,1,57,73,57,78)
    } else {
      sides(() => {
        shape(tone,[shoulder,66,40,64,37,74,shoulder+2,79,shoulder,76])
        line(dark,1.5,41,65,39,75,shoulder+3,79)
      })
    }
    if (jacket) {
      sides(() => {
        shape('#97a4c4',[56,70,45,62,34,66,39,86,35,100,56,102],1.4)
        shape(pearl,[56,72,46,63,35,67,41,85,39,98,56,100])
        shape('#cbdcf1',[56,89,46,84,38,93,46,89,56,96])
        line(model.avatar===3?'#e02639':mid,3,36,68,46,70,53,75)
        line(ink,1,37,91,44,96)
        shape(pearl,[56,70,47,59,42,61,44,67,56,75],1.3)
      })
      line(ink,1,56,72,56,101)
      line('#657591',1.6,58,74,58,78)
    }
    const flag = model.avatar===4?0:model.avatar
    shape(flag===0?'#0068be':flag===2?'#009648':pearl,[60,75,71,75,71,82,60,82],.8)
    if (flag===0 || flag===1) {
      const cross = flag===0 ? '#ffd829' : '#173777'
      line(cross,1.6,64,75,64,82)
      line(cross,1.6,60,78,71,78)
    } else if (flag===2) {
      shape('#ffe23e',[60,78,65,75,71,78,65,82])
      oval('#134595',65,78,2,2)
    } else oval('#d92133',65,78.5,2.5,2.5)
  }
  if (technical) line(badge,1.2,63,hem-5,66,hem-7,69,hem-6)
  if (model.garmentOnly) c.clearRect(0,0,112,98)
  if (model.resistance && !model.garmentOnly) {
    line(ink,5,39,98,55,100,72,98)
    line('#506383',1,39,97,55,99,72,97)
    shape('#677181',[52,97,61,97,61,102,52,102],1)
    line(ink,2,55,99,59,99)
  }
  if (crossed && !model.garmentOnly) {
    sides(sign => {
      if(sign===-1) c.translate(0,4)
      shape(shade,[28,84,32,82,43,83,66,87,74,82,80,83,80,87,75,89,62,92,35,92,29,89],1.6)
      shape(tone,[29,84,34,83,64,88,73,84,79,84,76,87,61,90,34,90,30,88])
      line(light,1.4,33,84,42,85,49,86)
      line(shade,1,71,86,74,85,77,85)
    })
  }
  // Hands and wrist bands
  if (!model.garmentOnly) sides(sign => {
    if (armDown(sign)) {
      if (jacket && sign===1 && model.watch) oval(mid,30,96,3.8,3.8,1)
      return
    }
    if (model.paddles) {
      shape('#252a39',[30,96,39,89,45,91,50,100,48,105,38,108,33,104],1.6)
      line('#849dba',1.3,32,96,39,90,44,92)
      for (const [x,y] of [[35,96],[38,94],[41,93],[44,95],[46,98],[47,102],[43,104],[39,105]]) oval(pearl,x,y,0.8,0.8)
    }
    shape(tone,[30,98,36,94,42,93,47,95,46,97,42,96,46,99,46,101,44,103,43,105,39,106,33,104,30,102],1.2)
    line(light,1.2,34,97,39,95,42,95)
    line(shade,1,39,96,43,97,46,100)
    line(shade,.95,39,99,42,100,45,102)
    line(shade,.95,37,101,40,102,43,104)
    line(shade,.9,36,103,39,105)
    if (model.paddles) {
      line(ink,2,35,102,40,96)
      line(ink,2,39,105,44,99)
    }
    if (sign===1 && model.watch) {
      line(ink,5,27,100,32,94)
      oval(mid,29,97,3.8,3.8,1)
      line(pearl,1.4,28,97,30,96)
    }
  })

  c.restore()
  c.save()
  c.translate(56+(crop[3]===spriteSize[1]?stance:0),50)
  c.rotate([.065,-.14,.135,-.06,.02][model.avatar])
  c.scale(.72,.76)
  c.translate(-56,-60)
  // Hair behind the head
  if (!model.cap && model.hair === 0) {
    if (model.avatar===0) {
      for (const [x,y] of [[30,24],[32,16],[38,11],[46,12],[51,18],[36,23]]) {
        oval(root,x,y,8,7,1)
        oval(base,x,y-1,6,5)
        line(shine,1.6,x-4,y-2,x-2,y-4,x+1,y-4)
      }
    } else {
      oval(root,42,18,14,14,2)
      oval(base,41,16,12,11)
      line(shine,3,32,14,36,9,42,7)
      line(root,2,38,22,41,15,46,12)
      line(mid,4,36,26,45,17)
    }
  }
  if (!model.cap && model.hair === 3) {
    shape(root,[42,20,31,36,28,55,24,61,31,61,29,68,42,63,49,52,69,65,82,65,78,59,84,59,78,49,77,33,68,19],2)
    line(base,3,34,43,31,56,29,58)
    line(base,3,73,41,75,56,79,61)
  }
  if (model.avatar===2 && model.hair===3 && !model.cap) {
    for (let i=0;i<7;i++) {
      const x=34+i+2*(i%2), y=49+i*5
      oval(root,x,y,5,5,1.5)
      oval(base,x-1,y-1,4,3)
      line(shine,1.4,x-2,y-2,x+1,y)
    }
    line(mid,3,39,81,44,80)
  }
  // Keep the eyes aligned with the two goggle positions in three-quarter view.
  const leo=model.avatar===1
  const head = gradient(42,32,71,55,shade,tone,tone,light)
  oval(shade,55,38,22,21,1)
  shape(head,[36,31,45,21,67,23,75,32,76,45,74,52,68,58,61,61,55,61,46,57,38,50],1.2)
  shape(shade,[37,34,72,29,74,35,54,34,46,36,43,45,46,53,56,60,48,57,39,50])
  oval(tone,37,46,5,6,1)
  line(shade,1.6,34,45,36,43,39,46,37,48)
  line(light,1,34,43,36,42,38,43)
  for(const x of [51,68]){
    const left=x===51
    line(root,1.6,x-5,39,x-2,37,x+1,37,x+4,38.5)
    oval(pearl,x,45,4.7,4.1)
    oval(ink,x+.5,45,3.3,4)
    oval(eyes[model.eyes],x+.6,46,2.4,2.8)
    oval(ink,x+.4,44.3,1.9,2.5)
    line(ink,1.6,x-5,44,x-3,41.5,x,40.5,x+3,41,x+4.5,43)
    if (!wearsJammers(model)) line(ink,1.1,x-3,42,x-6,41)
    oval(pearl,x-.5,43,1.2,1.2)
    oval(pearl,x+1.6,46.6,.65,.65)
    oval('#fd624438',x,50.4,4,1.4)
    if (leo) for (const [dx,dy] of [[-3,0],[-1,1],[1,-.4],[2.5,.9]]) oval(shade,x+dx+(left?1:-1),50+dy,.5,.5)
  }
  line(shade,1.1,61,47,62,49,60,49.5)
  line(light,.9,59,48,60,47)
  if(model.avatar===3){
    line('#681e34',1.45,54,53,59,54.8,63,54.5,67,52)
    line(light,1,59,56,62,56)
  }else{
    shape('#691c29',[52,51.5,59,52.8,68,51,65,56,61,58,57,57],.7)
    shape('#ff897c',[57,56,61,55,64,56,61,57.5])
    shape(pearl,[53,52,59,53,67,51.5,65,54,59,55,55,54])
  }
  line(light,.7,59,59,62,58.7)
  if (model.cap) {
    drawCap(c,model.cap,true,false,model.swimClub)
  } else {
    shape(root,[33,41,30,30,34,21,46,15,57,15,69,18,77,26,78,35,75,39,70,33,65,35,60,30,49,35,50,31,43,37,41,45,38,41],2)
    shape(base,[33,36,33,28,38,21,47,17,60,16,70,21,75,26,76,34,67,28,67,31,59,26,46,32,47,28])
    if (model.hair === 1) {
      shape(root,[34,38,28,31,35,31,29,19,37,21,36,13,44,17,60,10,57,14,71,12,79,21,74,21,81,29,67,26,50,32,51,28,42,34],1.8)
      shape(base,[35,33,37,28,32,22,42,24,39,17,45,20,54,15,54,18,69,14,77,21,68,19,75,25,62,23,49,30,51,26])
      line(shine,2.5,41,25,53,19,49,24,61,19)
      line(shine,2,60,20,68,17,73,19)
    } else if(model.hair === 2) {
      // Swept curls, with irregular outlines and reflected light on the tips.
      const locks = new Path2D('M33 40 Q23 35 32 29 Q22 25 32 21 Q28 13 40 15 Q45 6 54 12 Q61 4 69 14 Q78 12 77 21 Q86 24 78 31 L80 35 Q75 37 71 30 Q62 36 58 30 Q51 39 46 33 L40 43Z')
      c.fillStyle=gradient(45,12,51,36,shine,base,root)
      c.fill(locks); c.lineWidth=1.6; c.strokeStyle=ink; c.stroke(locks)
      for (const [x,y,r] of [[36,26,-.5],[46,19,-.4],[62,17,.4],[71,24,.75],[53,25,-.6],[43,31,-.85],[65,29,.2],[34,34,.5]]) {
        c.save(); c.translate(x,y); c.rotate(r)
        c.fillStyle=gradient(0,-5,1,5,shine,base,root)
        c.fill(new Path2D('M-7 0 Q-6 -6 1 -5 Q6 -5 8 -1 Q4 5 -4 5 L-1 3 Q-4 3 -7 0'))
        line(shine,1.3,-4,-1,-1,-3,3,-3)
        line(root,1,-6,1,-4,3,0,3)
        c.restore()
      }
    } else {
      line(shine,3,36,28,42,22,51,19,48,23,58,18)
      line(shine,2,63,20,69,23,72,27)
      line(root,1.6,41,30,51,25,56,21)
      line(root,1.6,61,21,66,26,71,28)
    }
  }
  if (model.goggles) {
    const lens = lenses[model.goggles]
    if (jacket && !model.position) { c.translate(-3,45); c.rotate(-.08) }
    else if (model.position === 1) c.translate(0,15)
    else if (model.cap) c.translate(0,3)
    const strap = model.position === 1 ? 24 : 34
    line(ink,2,33,strap,44,28)
    line(ink,2,33,strap-5,44,27)
    line(pearl,3,56,30,62,30)
    for (const sign of [-1,1]) {
      c.save()
      c.translate(59,30)
      c.scale(sign,1)
      shape(lens[0],[2,1,5,-3,17,-4,19,-3,15,3,11,5,6,5],1.7)
      shape(gradient(3,-1,18,3,lens[0],lens[1],lens[2],lens[1]),[3,1,6,-3,18,-3,14,2,10,4,6,4])
      line(pearl,1,3,-2,7,-4,16,-4)
      line(lens[2],1.4,6,2,10,-3,15,-3)
      line(pearl,1.3,11,1,14,-4)
      c.restore()
    }
  }
  c.restore()
  // Training gear stays on the deck even when the swimmer is shorter.
  if (compact) c.translate(0,-15)
  if (model.board) {
    const [rim, foam, accent] = [
      ['#191c2b','#373b49','#7c8798'], ['#960728','#e11b2c',pearl], ['#063da5','#008bff','#87eeff'],
    ][model.boardColor]
    shape(rim,[82,184,86,149,91,145,104,145,108,149,108,186,104,189,84,188],1.7)
    shape(foam,[84,186,88,149,92,146,103,146,106,150,106,186])
    line(accent,1,85,173,88,150,92,146,102,146)
    line(ink,3,90,155,95,153)
    line(ink,3,100,153,104,155)
    for (const y of [168,174]) line(accent,2,86,y,91,y-1,100,y+4,105,y+3)
  }
  if (model.buoy) {
    const black = model.buoyColor===0
    shape(black?'#252738':'#1d4eba',[91,184,98,181,108,183,110,187,107,196,110,205,105,208,92,206,90,202,93,193,90,188],1.8)
    line(black?'#98a1bd':'#46cbff',1.5,92,186,98,183,106,185)
    line(black?'#52576c':pearl,4,97,187,99,195,96,203)
    line(black?'#81899c':pearl,1,101,186,103,194,100,204)
  }
  const [x,y,w,h]=crop
  canvas.width=w*scale
  canvas.height=h*scale
  const target=canvas.getContext('2d')
  target.scale(scale,scale)
  if(h===spriteSize[1]){
    const size=avatarScale(model)
    scaleAt(target,w/2,h,{width:size,height:size})
  }
  const offset = compact && y===0 && h===spriteSize[1] ? 15 : 0
  const inset = tall && h===spriteSize[1] ? 4 : 0
  target.drawImage(temp,x*scale,y*scale,w*scale,h*scale, inset,offset,w-2*inset,h)
}
