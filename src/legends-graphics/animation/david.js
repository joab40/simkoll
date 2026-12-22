import { fill, gradient, line } from './ink.js'

// David is turned towards the right of the frame. The near deltoid overlaps
// more of the ribs and the far arm passes behind the pectoral. The anchors
// follow the chest while the muscle planes turn with the upper arm.
export function davidUpper(arm,pose,point,u,v){
  const near=arm.side<0
  const lift=arm.reach
  const growth=pose.build.arms
  const edge=(near?41:35)+growth*7+lift*6
  const inner=(near?58:45)+growth*7-lift*7
  // The elbow comes towards us at the lens. Shorten the inner silhouette
  // as well, so the biceps runs into the armpit in this projection.
  const fold=arm.touch
  const pit=u-(near?60:34)+lift*(near?88:61)
  const cap=69+growth*5
  const shoulder=point(u-(near?29:40)-lift*18,v-cap+lift*56)
  const crest=point(u+19-lift*73,v-cap-2+lift*18)
  const outer=`M${point(28,-92)} Q${point(78,-70)} ${shoulder}
    C${crest} ${edge+23} ${-25+lift*66} ${edge} 53
    C${edge+11} 73 ${edge+6} 87 ${edge+1} 116
    C${edge-3} 135 38 151 34 181
    C31 218 -32 215 -34 179
    C-36 160 ${-inner-3+fold*26} ${134-fold*29} ${-inner+fold*44} ${77-fold*34}
    Q${point(pit+2,29)} ${point(pit,59-lift*24)}
    Q${point(pit-9,94)} ${point(48,108)}`
  return {outer,upper:new Path2D(outer+`L${point(17,0)}Z`)}
}

export function davidForearm(growth){
  const outer=48+growth*6,inner=43+growth*5
  return new Path2D(`M-33 -6 C-30 -37 27 -41 34 -5
    C36 17 ${outer} 29 ${outer-4} 68
    C${outer-7} 103 25 139 25 171
    C25 196 -24 196 -24 171
    C-24 139 -31 117 -${inner-5} 93
    C-${inner+5} 59 -31 28 -33 -6Z`)
}

export function davidBicep(c,path,arm,skin){
  const {mid,tone,shadow,deep,shade,light,rim}=skin
  const near=arm.side<0
  c.save()
  c.clip(path)
  fill(c,path,gradient(c,-68,37,55,61,shadow,mid,mid,tone,mid,shadow))
  // Deltoid insertion and the plane in shadow below the shoulder.
  fill(c,near?
    'M-63 -15 Q-50 13 -24 28 Q-6 39 5 61 Q31 47 44 2 Q40 52 23 72 L3 92 Q-18 68 -54 57Z':
    'M-47 8 Q-1 35 6 55 Q25 26 39 5 Q42 37 26 64 L4 91 Q-8 71 -47 57Z',shadow)
  fill(c,'M-69 7 Q-36 37 -6 75 Q-33 53 -38 69 L-57 105 L-72 71Z',deep+'ab')
  fill(c,'M-64 17 Q-38 62 -8 75 Q-42 51 -54 86Z',shade+'d7')
  // Biceps brachii tapers into the inside of the elbow.
  fill(c,'M-63 66 Q-45 89 -41 116 Q-35 143 -16 150 Q-6 144 -5 123 Q-3 156 8 176 L-19 201 L-64 179Z',shadow)
  fill(c,'M-55 84 Q-39 167 -13 150 L-30 179 L-58 199Z',deep+'a8')
  fill(c,'M44 69 Q20 90 29 123 L21 111 Q26 151 39 166 L65 68Z',shadow+'a3')
  fill(c,'M8 92 Q16 111 11 133 Q25 105 27 81Z',tone+'91')
  // The key light is above the near shoulder. Keep an irregular rim
  // on the silhouette instead of a highlight down the middle of the arm.
  c.globalAlpha=(near?1:.69)*(1-arm.reach)*(1-arm.touch)
  c.save()
  c.clip(new Path2D('M-29 -80L76 -79V160H6Z'))
  line(c,path,gradient(c,0,-62,0,27,rim,rim+'de',light+'55',light+'00'),9)
  fill(c,'M-18 -59 Q37 -57 46 -7 Q37 -32 21 -37 L29 -26 Q19 -43 -18 -54Z',light)
  fill(c,'M-17 -57 Q34 -56 42 -21 Q35 -40 17 -44 L25 -39 Q14 -50 -17 -53Z',rim)
  fill(c,'M49 57 Q30 71 43 106 Q39 80 55 70Z',light)
  line(c,path,gradient(c,0,52,0,118,rim+'00',rim,light+'00'),6)
  c.restore()
  if(arm.reach>0){
    c.globalAlpha=arm.reach
    fill(c,'M-50 -26 Q-4 46 -23 105 L-15 93 Q-19 120 2 154 Q-12 75 13 52Z',shadow+'90')
    fill(c,'M-53 53 Q-26 77 -38 125 L-32 107 L-26 88Z',deep+'ac')
  }
  c.restore()
}

export function davidLower(c,path,arm,skin){
  const {shadow,deep,mid,tone,light,rim}=skin
  c.save()
  c.clip(path)
  // Overlap the two planes with a soft transition at the elbow.
  fill(c,path,gradient(c,-44,25,48,29,shadow,mid,mid,tone,mid))
  fill(c,'M-42 -19 Q-23 -29 -16 -12 Q-11 0 -12 32 Q-17 12 -23 10 Q-34 25 -42 23Z',shadow)
  fill(c,'M-20 -9 Q-12 5 -12 39 Q-18 10 -24 8 L-29 12 L-23 4Z',deep)
  fill(c,'M-48 40 Q-36 100 -13 125 L-19 112 Q-12 132 -26 174 L-45 117Z',shadow)
  fill(c,'M-13 30 Q-26 77 -20 111 L-24 96 Q-30 58 -13 30Z',tone+'95')
  fill(c,'M47 28 Q24 49 34 101 L39 83 Q39 104 25 139 L51 110Z',shadow+'be')
  fill(c,'M28 0 Q33 20 24 46 L39 19 L34 27 L36 11Z',tone)
  c.globalAlpha=arm.side<0?1:.59
  fill(c,'M30 -5 Q48 40 34 87 L41 75 L31 129 Q47 99 53 73 L56 31Z',light)
  fill(c,'M36 9 Q48 44 38 68 Q42 39 36 30 L39 36Z',rim)
  if(Math.abs(arm.a-arm.b)>.38){
    c.globalAlpha=Math.min(.85,(Math.abs(arm.a-arm.b)-.38)*1.5)
    c.scale(arm.a>arm.b?1:-1,1)
    fill(c,'M-37 19Q-20 1 -4 0Q-25 -2 -37 10Z',deep)
  }
  c.restore()
}
