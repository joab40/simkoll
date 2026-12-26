import { fill, gradient, ink, line } from './ink.js'

// Swimwear for the two front-facing rigs. Shoulder blades move with the
// arms while the waist remains attached to the original illustrated legs.
export function swimTrunk(c,pose,{skin,model}){
  const ren=model.avatar===3
  const {x,y}=pose.chest
  const {light,mid,tone,shadow,deep,shade,rim}=skin
  const base=(ren?710:683)-y
  const half=(ren?129:119)+pose.build.width*10
  const h=pose.head.x-x
  const belt=497-x
  const rib=ren?101:96
  const outline=new Path2D()
  const shape=new Path2D()
  const waist=ren?128:121
  // Use the same Béziers for the ink and the fill. The arm is already
  // outlined, so leave a seamless opening at each shoulder.
  function sidePath(s){
    const lift=pose.arms[s<0?0:1].reach
    const hip=[belt+s*waist,base]
    const flank=[belt+s*(waist-11),base-64]
    const middle=[s*(rib-12),219]
    const lower=[s*rib,161]
    const ribs=[s*(rib+9),123]
    const outer=[s*(half+10),99-lift*36]
    const pit=[s*half,58-lift*38]
    outline.moveTo(...hip)
    outline.bezierCurveTo(...flank,...middle,...lower)
    outline.bezierCurveTo(...ribs,...outer,...pit)
    if(s<0){
      shape.addPath(outline)
      shape.quadraticCurveTo(-half-17,-25,-88,-50)
      shape.lineTo(h-39,-79)
    }else{
      shape.lineTo(h+39,-79)
      shape.lineTo(85,-52)
      shape.quadraticCurveTo(half+16,-26,...pit)
      shape.bezierCurveTo(...outer,...ribs,...lower)
      shape.bezierCurveTo(...middle,...flank,...hip)
    }
  }
  sidePath(-1)
  sidePath(1)
  shape.quadraticCurveTo(belt,base+23,belt-waist,base)
  shape.closePath()
  c.save()
  c.translate(x,y)
  fill(c,shape,gradient(c,-half,50,half,40,shadow,mid,mid,tone,mid,mid,shadow))
  c.save()
  c.clip(shape)
  fill(c,shape,gradient(c,0,-80,0,-38,mid,mid+'00'))
  // Carry the shadow of the chin into the hollow between the clavicles.
  fill(c,'M'+(h-38)+' -94 Q-29 -59 -16 -37 L-25 -45 L-6 -23 L-39 -45Z',deep+'82')
  fill(c,'M'+(h+35)+' -98 Q26 -52 6 -29 L22 -40 L38 -76Z',shadow+'a6')
  line(c,'M-45 -61 Q-39 -46 -27 -40',shadow+'9a',3)
  // Soft shadow under the ribs, obliques angled down towards the hip.
  fill(c,'M-142 48 Q-77 87 -6 68 Q71 83 152 39 L112 132 Q81 116 52 157 L73 117 Q42 109 10 92 Q-34 119 -76 105 Q-65 141 -40 153 L-90 134 L-68 169 Q-110 156 -135 111Z',shadow+'a0')
  fill(c,'M-128 67 Q-106 125 -63 142 L-94 131 Q-76 169 -52 175 Q-79 176 -95 164 L-79 200 Q-75 233 -93 254 L-114 231 Z M123 76 Q108 111 80 132 L98 129 Q65 178 59 213 Q87 192 88 168 L89 242 L116 252Z',deep+'69')
  fill(c,'M-132 264 Q-78 298 -63 317 L-34 377 H-61 Q-75 330 -120 319 Z M127 266 Q67 296 54 331 L36 376 H57 Q76 325 124 318Z',shadow+'aa')
  c.save()
  c.globalAlpha=ren ? .76 : .6
  fill(c,'M-9 111 Q-49 113 -60 144 Q-53 164 -39 166 Q-60 170 -60 202 Q-56 224 -34 231 Q-66 223 -72 202 L-68 169 L-78 149 Q-60 109 -9 111Z M61 117 Q74 146 55 161 L61 175 Q61 207 42 225 Q73 209 77 179 L70 165 Q93 141 61 117Z',shadow+'97')
  fill(c,'M-7 107 Q-1 135 -8 151 L-24 157 L-6 157 Q1 188 -6 205 L-27 210 L-2 211 L0 235 L5 213 L29 205 L6 206 Q2 180 9 161 L32 156 L3 155 Q8 129 -7 107Z',shadow+'ad')
  fill(c,'M-53 143 Q-43 113 -15 118 L-21 124 Q-41 126 -53 143 M-52 184 Q-43 166 -17 168 L-25 173 Q-38 172 -52 184 M11 133 L14 116 Q48 110 52 133 Q31 118 11 133',light+'87')
  c.restore()
  fill(c,'M-9 245 Q-3 238 3 243 L0 250 L-6 249Z',deep+'ca')
  line(c,'M-5 253 L0 252',light,3)
  // Planes of the pectorals end at the front deltoid, not at a straight seam.
  for(const s of [-1,1]){
    c.save()
    c.scale(s*half/128,1)
    fill(c,'M1 -17 Q81 -52 104 -25 Q126 -7 139 33 L124 70 Q108 85 92 86 Q52 99 15 83 Q4 79 1 61Z',gradient(c,38,-27,63,94,tone,mid,mid,shadow))
    fill(c,'M4 57 Q11 83 66 78 Q111 76 129 35 Q116 84 78 87 Q8 94 4 57Z',deep+'bd')
    line(c,'M13 77 Q41 93 86 83 Q114 76 125 55',shade+'bc',2.8)
    fill(c,'M113 -18 Q110 4 128 29 L127 44 Q100 14 113 -18Z',shadow+'a6')
    fill(c,'M15 -15 Q28 -26 81 -30 L96 -25 Q39 -25 15 -15Z',deep+'a5')
    fill(c,'M29 -28 Q59 -41 99 -37 L82 -33 L92 -32 Q59 -35 29 -28Z',light+'d6')
    fill(c,'M82 61 Q91 55 96 62 Q95 70 86 69 Q79 67 82 61Z',deep+'ac')
    line(c,'M84 60 Q89 57 93 60',tone,2)
    c.restore()
  }
  fill(c,'M-111 9 Q-81 -20 -39 -16 L-63 -10 L-56 -9 Q-92 -6 -111 9Z',light+'c2')
  line(c,'M-100 -24 Q-73 -33 -48 -30',rim+'9f',3)
  fill(c,'M-18 -26 L-4 -21 L8 -26 L3 -16Z',deep+'8a')
  c.restore()
  line(c,outline,ink,5)
  line(c,'M'+(belt-waist)+' '+base+' Q'+belt+' '+(base+23)+' '+(belt+waist)+' '+base,ink,5)
  c.restore()
}
