import { fill, gradient, ink, line } from './ink.js'

// One point shared by the neck and the rotating deltoid. The arm renderer
// takes positive distances on either side of the swimmer's centre line.
export function swimShoulder(arm,pose){
  const u=(arm.shoulder.x-pose.chest.x)*arm.side
  const cap=55+pose.build.arms*6+(u-120)*.17
  return [u-37-9*arm.reach,arm.shoulder.y-pose.chest.y-cap]
}

function neckline(c,pose,skin,ren){
  const {shade,deep,shadow,mid,tone,light,rim}=skin
  // Work in the same orientation as the jaw, even on Leo's reverse angle.
  c.save()
  c.scale(ren?1:-1,1)
  const h=(pose.head.x-pose.chest.x)*(ren?1:-1)
  const n=pose.head.y-pose.chest.y
  c.translate(h,n)
  fill(c,'M-63 -68 L56 -68 L57 66 Q37 57 21 84 L13 68 Q-3 54 -26 18 L-37 47Z',
    gradient(c,0,9,0,81,shade,deep,shadow+'00'))
  fill(c,'M-53 -52 L54 -52 L49 58 Q42 45 26 44 Q-4 30 -25 13 L-34 25 L-48 5Z',
    gradient(c,0,0,0,48,skin.ink,shade,shade+'7f'))
  fill(c,'M-49 14 Q-45 62 -60 70 L-93 90 L-99 86 Q-63 54 -49 14Z',rim)
  fill(c,'M-40 32 Q-21 72 -35 88 L-24 79 L-8 95 Q-29 66 -40 32Z',deep+'b2')
  fill(c,'M-45 39 L-44 66 L-62 78 Q-34 70 -45 39Z',light+'ae')
  fill(c,'M-23 27 Q-13 68 19 105 L11 79 L17 84 Q-5 75 -23 27Z',shadow+'d6')
  fill(c,'M39 42 Q30 54 28 82 L45 60 L37 65Z',deep+'c5')
  c.translate(-h,-n)
  // Taper the clavicles into the shoulders instead of drawing two strokes.
  fill(c,'M-116 -52 L-64 -67 L-29 -48 L-57 -54 L-49 -49 L-87 -43Z',shadow)
  fill(c,'M-111 -49 Q-94 -54 -57 -48 L-79 -41 L-64 -40 Q-85 -39 -95 -28Z',light)
  fill(c,'M-104 -52 L-71 -50 L-86 -47 L-82 -45 L-99 -46Z',rim)
  fill(c,'M-91 -51 C-57 -45 -22 -60 3 -32 Q-10 -43 -27 -42 L-21 -45 Q-66 -40 -91 -51Z',deep)
  fill(c,'M-79 -49 C-47 -47 -17 -57 -2 -36 Q-15 -49 -39 -47Z',skin.ink)
  fill(c,'M5 -46 L14 -42 L30 -59 L12 -33Z',shade+'ad')
  fill(c,'M16 -34 Q28 -55 50 -50 Q82 -47 102 -53 L84 -45 L94 -44 L71 -41 Q39 -52 16 -34Z',deep)
  fill(c,'M16 -34 C31 -60 56 -43 91 -51 C51 -42 35 -55 16 -34Z',skin.ink)
  fill(c,'M22 -34 Q41 -51 79 -40 L69 -38 L91 -26 L58 -34 L66 -34Z',light+'cb')
  fill(c,'M-56 -38 Q-42 -45 -22 -37 L-39 -33 L-35 -35 L-73 -24Z',tone)
  fill(c,'M-8 -25 L2 -15 L6 24 Q-10 -5 -8 -25Z',mid+'9c')
  c.restore()
}

function chest(c,skin,half,ren){
  const {deep,shade,shadow,mid,tone,light}=skin
  c.save()
  c.scale((ren?1:-1)*half/128,ren?1:.91)
  // Near and far chest planes overlap the arm at different depths.
  fill(c,'M-129 43 Q-95 88 -26 66 L4 47 Q46 90 132 32 L118 117 L98 102 L104 132 L77 119 L86 137 L54 113 L82 115 L66 99 Q36 85 12 74 Q-17 108 -63 97 L-47 117 L-77 108 L-62 130 L-105 107Z',shadow)
  fill(c,'M-134 16 Q-77 102 5 54 Q71 83 133 26 L123 87 L124 73 L86 91 L100 81 Q56 94 9 67 Q-37 108 -102 81 L-87 94 L-120 78Z',deep+'af')
  fill(c,'M-129 30 Q-125 -20 -84 -38 Q-35 -47 3 -25 Q13 3 6 47 C-5 88 -114 91 -129 30Z',
    gradient(c,-36,-46,-57,75,tone,mid,mid,mid,shadow))
  fill(c,'M10 46 Q5 17 10 -24 Q53 -47 88 -33 Q115 -30 129 30 C118 82 24 83 10 46Z',
    gradient(c,66,-39,78,69,tone,mid,mid,shadow))
  fill(c,'M-121 -4 Q-112 20 -133 46 L-116 76 L-128 67 L-116 109 L-146 77 L-135 16Z M111 4 Q118 22 112 46 L129 29 L118 72 L133 57 L139 9Z',deep+'c6')
  fill(c,'M-121 13 Q-121 34 -132 45 L-129 71 L-139 48Z M115 17 L127 40 L125 58 Q122 33 115 17Z',shade)
  fill(c,'M-120 45 Q-102 75 -68 77 Q-109 79 -120 54Z M118 49 Q104 65 78 68 Q107 68 121 54Z',shade+'d5')
  fill(c,'M7 -13 L-2 17 L3 13 L6 36 L11 21Z',shadow)
  fill(c,'M-3 -18 L8 -2 L10 12Z',light+'cc')
  fill(c,'M-123 51 C-100 87 -7 86 6 46 C-4 87 -104 95 -123 51Z M10 46 Q32 84 103 58 Q39 90 10 46Z',shade)
  for(const [x,y] of [[-84,57],[91,52]]){
    c.save()
    c.translate(x,y)
    fill(c,'M-11 0 Q-8 -8 3 -7 Q14 -5 10 2 Q7 8 -5 6Z',deep+'cc')
    fill(c,'M-8 2 Q-5 -2 5 -1 L8 3 Q1 7 -8 2Z',shade+'ce')
    line(c,'M-8 -4 Q-3 -7 3 -5',tone,2)
    c.restore()
  }
  c.restore()
}

function core(c,skin,ren){
  const {shadow,deep,shade,light,tone}=skin
  c.save()
  c.globalAlpha=ren ? .94 : .73
  fill(c,'M-128 69 Q-81 127 -52 154 L-82 140 L-63 167 L-87 154 Q-81 200 -62 226 L-89 208 L-79 245 L-98 229 L-84 269 L-110 307 L-135 284Z M131 58 L80 132 L92 125 Q71 173 51 185 L76 177 L62 202 Q83 188 92 163 L81 231 L97 215 L89 257 L108 240 L132 276Z',shadow)
  fill(c,'M-125 86 Q-105 137 -77 155 L-91 152 L-85 170 L-113 150Z M113 96 Q105 141 75 159 L82 161 L95 148 L92 174 L107 160Z M-108 197 Q-84 222 -94 255 L-101 239Z',deep+'a8')
  fill(c,'M-119 251 Q-104 288 -66 300 L-80 298 Q-54 317 -43 371 L-64 343 L-75 319 L-116 301Z M119 261 Q69 290 54 335 L57 313 L36 372 L61 364 L82 322 L114 301Z',shadow)
  fill(c,'M-101 137 Q-88 151 -70 154 L-81 153 L-64 172 L-88 159 L-95 165Z M88 135 L72 162 L88 154 L79 165 L96 159Z M-103 240 Q-95 256 -74 269 L-84 267 L-69 286 Q-96 272 -103 240Z',deep+'c0')
  fill(c,'M-121 311 Q-84 313 -62 359 L-75 343 L-115 322Z M109 295 L67 336 L92 322Z',deep+'ac')
  fill(c,'M8 92 Q-34 102 -48 134 L-52 122 L-72 129 L-49 143 L-58 142 L-25 168 L-32 157 L-14 162 Q-54 136 8 92Z M37 98 Q62 118 46 145 L62 133 L56 156 Q85 122 37 98Z M-62 165 Q-47 189 -26 205 L-41 201 L-30 226 Q-60 204 -62 165Z M66 162 Q43 194 43 213 L34 230 L62 207 L55 207Z',shadow)
  fill(c,'M9 96 Q-8 132 -1 145 L-18 149 L0 150 Q12 172 -3 204 L-12 210 L-2 208 L0 224 L3 202 L19 198 L6 199 L13 161 L7 151 L23 144 L5 146Z',shadow+'bc')
  fill(c,'M-34 132 Q-18 107 -3 107 L-12 117 L-7 116Z M16 119 L19 103 Q43 102 47 125 Q28 112 16 119 M-39 177 Q-32 162 -6 157 L-14 165 L-8 165Z',tone)
  fill(c,'M-8 243 Q-6 233 4 237 L1 244Z',shade)
  line(c,'M-5 247 L1 245',light,2.4)
  c.restore()
}

// Draw one silhouette from the jaw to the suit. Only the shoulder openings
// are left uninked so the arm can rotate through an overhead reach.
export function swimTrunk(c,pose,{skin,model},kit){
  const ren=model.avatar===3
  const {x,y}=pose.chest
  const base=(ren?688:671)-y
  const belt=497-x
  const waist=ren?127:121
  const half=(ren?132:119)+pose.build.width*10
  const rib=ren?112:102
  const h=pose.head.x-x,n=pose.head.y-y
  const outline=new Path2D(),shape=new Path2D()
  const hips=[]
  for(const arm of pose.arms){
    const s=arm.side
    const [u,v]=swimShoulder(arm,pose)
    const hip=[belt+s*waist,base]
    const flank=[belt+s*(waist-10),base-66]
    const middle=[s*(rib-14),214],lower=[s*rib,155]
    const ribs=[s*(rib+7),116],outer=[s*(half+7),88-arm.reach*36]
    const pit=[s*half,49-arm.reach*38]
    const edge=[h+s*(ren?48:43),n-53]
    const side=[h+s*(ren?51:45),-79-35*arm.reach]
    const trap=[s*(u-39),v-18]
    hips.push(hip)
    outline.moveTo(...hip)
    outline.bezierCurveTo(...flank,...middle,...lower)
    outline.bezierCurveTo(...ribs,...outer,...pit)
    outline.moveTo(...edge)
    outline.bezierCurveTo(...side,...trap,s*u,v)
    if(s<0){
      shape.moveTo(...hip)
      shape.bezierCurveTo(...flank,...middle,...lower)
      shape.bezierCurveTo(...ribs,...outer,...pit)
      shape.quadraticCurveTo(-half-13,-21,-u,v)
      shape.bezierCurveTo(...trap,...side,...edge)
    }else{
      shape.lineTo(...edge)
      shape.bezierCurveTo(...side,...trap,u,v)
      shape.quadraticCurveTo(half+14,-21,...pit)
      shape.bezierCurveTo(...outer,...ribs,...lower)
      shape.bezierCurveTo(...middle,...flank,...hip)
    }
  }
  shape.quadraticCurveTo(belt,base+25,...hips[0])
  shape.closePath()
  c.save()
  c.translate(x,y)
  const end=(ren?739:717)-y
  const band=`M${hips[0].join(' ')} Q${belt} ${base+25} ${hips[1].join(' ')} L${belt+waist+10} ${end} Q${belt} ${end+17} ${belt-waist-9} ${end}Z`
  fill(c,band,kit.shorts,5)
  fill(c,band,gradient(c,belt-waist,base,belt+waist,base,'#00042291','#ffffff10','#080e3480','#00031d85'))
  line(c,`M${belt-waist} ${base+23} Q${belt} ${base+47} ${belt+waist} ${base+23}`,'#ffffff60',2)
  fill(c,`M${belt-10} ${base+11} h13 l-12 22 h-13Z m18 0 h7 l-12 22 h-7Z`,kit.trim)
  fill(c,shape,gradient(c,-half,44,half,57,skin.deep,skin.shadow,skin.mid,skin.mid,skin.tone,skin.mid,skin.shadow))
  c.save()
  c.clip(shape)
  core(c,skin,ren)
  chest(c,skin,half,ren)
  neckline(c,pose,skin,ren)
  c.restore()
  line(c,outline,ink,5)
  line(c,`M${hips[0].join(' ')} Q${belt} ${base+25} ${hips[1].join(' ')}`,ink,5)
  c.restore()
}
