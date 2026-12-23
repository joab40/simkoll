import { flag } from '../nova/kit.js'
import { fill, gradient, ink, line } from './ink.js'

// Raglan cut. The collar follows the chest while the ribbed hem stays
// over the hips. Reserve the middle for the zip and embroidered badge.
export function jacket(c,pose,art,kit,print){
  const {x,y}=pose.chest
  const {avatar}=art.model
  const breadth=[142,146,153,154,168][avatar]+pose.build.width*10
  const hem=[750,727,738,748,712][avatar]
  const cloth='M-70 -76Q-118 -65 -146 -33Q-138 8 -143 64L-136 165L-144 267L-152 306L-145 319L-145 343Q0 361 145 343L145 319L152 306L144 267L136 165L143 64Q138 8 146 -33Q118 -65 70 -76L0 -16Z'
  c.save()
  c.translate(x,y)
  c.scale(breadth/150,(hem-y)/350)
  fill(c,cloth,kit.shirt,4)
  c.save()
  c.clip(new Path2D(cloth))
  fill(c,cloth,gradient(c,-151,30,151,5,'#030e38bd','#10276a20','#ffffff27','#ffffff10','#04122a88'))
  for(const s of [-1,1]){
    c.save()
    c.scale(s,1)
    const panel='M166 24Q85 134 121 201L92 318H164Z'
    fill(c,panel,kit.trim)
    if(print){
      c.save()
      c.clip(new Path2D(panel))
      c.globalCompositeOperation='multiply'
      c.globalAlpha=.42
      c.drawImage(print,-200,-100)
      c.restore()
    }
    fill(c,'M72 -77Q145 -38 142 47L143 82Q161 23 159 -56Z',kit.trim)
    line(c,'M66 -65Q116 -36 139 44M103 89Q83 167 104 203','#09133c66',2.2)
    fill(c,'M144 33L83 131L118 98L82 159L144 121L153 259L135 230L109 279L134 251L125 284L76 300L155 315Z','#04133f42')
    fill(c,'M26 -16L71 31L53 5L110 40L72 -15ZM12 310L67 288L52 299L101 291L76 308Z','#ffffff30')
    line(c,'M97 202L55 280',ink,9)
    line(c,'M98 206L60 278',kit.shirt,4)
    line(c,'M102 207L64 278','#ffffff85',2)
    c.restore()
  }
  fill(c,'M-151 316Q-20 328 151 316V360H-151Z','#07102f56')
  line(c,'M-151 316Q-20 328 151 316',ink,3)
  for(let i=-139;i<143;i+=7)line(c,`M${i} 323v28`,'#ffffff2e',2)
  c.restore()
  fill(c,'M-61 -92Q0 -61 61 -92L67 -44L1 2L-64 -46Z','#081831',4)
  for(const s of [-1,1]){
    c.save()
    c.scale(s,1)
    fill(c,'M0 -7L54 -80L62 -109Q95 -103 99 -85L86 -57L0 2Z',kit.shirt,5)
    fill(c,'M4 -7L85 -64L97 -87L88 -56L4 0Z',kit.trim)
    line(c,'M61 -104Q83 -100 93 -87L79 -69L65 -62','#ffffff96',3)
    c.restore()
  }
  line(c,'M0 -6Q9 117 2 203L0 351',ink,10)
  line(c,'M0 -5Q9 117 2 203L0 350','#9caec1',3)
  fill(c,'M-7 -4H7L10 21H-6Z','#e4edff',3)
  line(c,'M1 6V14',ink,4)
  c.translate(46,27)
  c.scale(2.42,2.42)
  flag(art)
  c.restore()
}
