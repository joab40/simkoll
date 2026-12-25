import * as T from 'three'
import { portraitEye } from '../legends-graphics/nova/face.js'
import { tools } from '../legends-graphics/nova/render.js'

// Keep the illustrated palette in linear space. Shading follows the pool's
// skylight on a camera cut. Only the small wet glint follows the viewer.
export function raceSkin({shadow,mid,light,ink},map=null){
  const mat=new T.MeshPhongMaterial({color:map?0xffffff:mid,map,specular:0x101018,shininess:54})
  const base=new T.Color(mid)
  const ratio=color=>{
    const c=new T.Color(color)
    return new T.Vector3(c.r/base.r,c.g/base.g,c.b/base.b)
  }
  const dark=ratio(shadow),lit=ratio(light)
  mat.onBeforeCompile=shader=>{
    shader.uniforms.skinDark={value:dark}
    shader.uniforms.skinLight={value:lit}
    shader.uniforms.skinInk={value:new T.Color(ink).multiplyScalar(.34)}
    shader.fragmentShader='uniform vec3 skinDark,skinLight,skinInk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeDir = normalize(vViewPosition);
      vec3 N = inverseTransformDirection(normal,viewMatrix);
      vec3 keyDir = normalize(vec3(.29,.91,.35));
      float key = dot(N,keyDir);
      float edge = max(0.,dot(normal,eyeDir));
      float softness = clamp(fwidth(key),.035,.13);
      vec3 ramp = mix(skinDark,vec3(.86),smoothstep(-.24-softness,-.18+softness,key));
      ramp = mix(ramp,vec3(1.02),smoothstep(.21-softness,.25+softness,key));
      ramp = mix(ramp,mix(vec3(1.),skinLight,.46),smoothstep(.69-softness,.75+softness,key));
      vec3 painted = diffuseColor.rgb*ramp;
      vec3 H = normalize(mat3(viewMatrix)*keyDir+eyeDir);
      float wet = smoothstep(.994,.999,dot(normal,H));
      painted += vec3(.085,.079,.068)*wet*wet;
      painted += vec3(.07,.18,.24)*(1.-smoothstep(.22,.45,edge))*smoothstep(-.4,.75,key);
      outgoingLight = mix(outgoingLight,painted,.92);
      outgoingLight = mix(skinInk,outgoingLight,smoothstep(.135,.32,edge));
      #include <opaque_fragment>`)
  }
  return mat
}

// Head-local coordinates in mm, looking from -Y. Reuse the studio's iris,
// catchlights and lashes on both sides. Perspective comes from the actual
// cheekbones so there is no need to fake a smaller far eye here.
export function paintRaceFace(c,w,h,look,model){
  const {skin,hair}=look.palette
  const {avatar,face:f={}}=model
  const adj=k=>(f[k]??0)/5
  const art={...tools(c),...look.palette,model}
  const {at,fill,line,oval,gradient}=art
  const brow=[hair[0],'#ac712e','#b04721','#522917','#181521'][f.browColor||0]
  c.translate(w/2,h/2)
  c.scale(w/240,h/280)
  c.fillStyle=skin.mid
  c.fillRect(-120,-140,240,280)
  fill('M-100 -75H100L72 0L45 -39L4 -28L-47 -40L-78 3Z',skin.shadow)
  fill('M-65 83Q-23 119 26 111L61 81L34 127L0 136L-37 120Z',skin.shadow)
  for(const s of [-1,1])at(0,0,0,()=>{
    c.scale(s,1)
    fill('M76 -35L95 -8L85 72L30 116L52 76L74 43L63 21Z',skin.shadow)
    fill('M17 8L39 26L64 10L45 20Z',skin.deep+'92')
    fill('M13 25L19 -25L69 -29L75 -4L46 19Z',skin.shadow+'96')
    fill('M24 33L50 22L57 23L40 28Z',skin.light+'a8')
    if(f.freckles||look.freckles){
      for(const [x,y,r] of [[26,31,2],[36,35,1.8],[43,28,2.1],[50,32,1.4],[32,26,1.4],[55,38,1.8]])oval(x,y,r,r,skin.shade)
    }
    const x=42+5*adj('space')
    at(x,(model.goggles?-36:-29)-7*adj('height'),-4-11*adj('angle'),()=>{
      c.scale(1,(1+.35*adj('thickness'))*look.brow)
      const curve=6+5*adj('arch')
      fill('M-28 4Q-7 -'+curve+' 12 -'+curve+'L31 1L11 -1L-23 13Z',brow)
    })
    if(!model.goggles)at(x,0,-9-11*adj('slant'),()=>{
      const size=1+.13*adj('size')
      c.scale(-3.1*size,2.85*size+.47*adj('opening'))
      c.translate(5,-1)
      portraitEye(art,{blink:avatar===4?.21:.07,smile:0},false,false)
    })
    if(f.dimple)line('M32 66Q37 68 35 73',skin.shadow,2.8)
  })
  const tip=41+6*adj('noseLength')
  at(0,tip,0,()=>{
    c.scale(1+.22*adj('noseWidth'),1)
    fill('M-5 -32L-9 0L-17 5L0 11L13 4L-3 3Z',skin.deep)
    line('M-15 4L-9 3M7 4L13 3',skin.ink,2.6)
    fill('M1 -22L7 -4L1 0Z',skin.light)
  })
  if(f.mole)oval(52,53,2.8,2.8,brow)
  at(0,72-8*adj('mouthHeight'),0,()=>{
    c.scale((1+.27*adj('mouthWidth'))*[1,1.09,.92,.99,.96][avatar],1+.18*adj('fullness'))
    const corner=[4,6,3,4,-1][avatar]+5*adj('smile')
    fill('M-25 0Q-4 -9 24 1Q1 13 -25 0Z',skin.deep+'95')
    line('M-25 '+(-corner)+'Q-1 6 25 '+(-corner),skin.ink,3.8)
    line('M-8 9L5 9',skin.light,2.2)
    fill('M-12 15L14 15L5 20Z',skin.shadow)
  })
  c.fillStyle=gradient(-90,0,90,0,[skin.shade+'88',skin.mid+'00',skin.mid+'00',skin.mid+'00',skin.shade+'88'])
  c.fillRect(-120,-140,240,280)
}

// Unwrap one side from collarbone to spine, mirrored over the other side.
// The marks are anchored to the rib cage and follow the underwater wave.
export function paintTrunk(c,w,h,skin){
  c.scale(w/480,h/720)
  const {fill,line,gradient}=tools(c)
  c.fillStyle=gradient(0,0,480,0,[skin.mid,skin.mid,skin.shadow,skin.mid,skin.mid])
  c.fillRect(0,0,480,720)
  fill('M0 0H196L164 28L122 42L64 57L21 82L0 77Z',skin.deep+'ab')
  fill('M1 94L30 72L101 61L42 77L23 77Z',skin.shade)
  line('M36 67Q66 58 122 54',skin.light,5)
  fill('M4 123Q11 193 4 216L0 212Z',skin.shadow)
  fill('M8 209Q91 242 154 187L174 133Q173 192 147 214L113 231L115 225Q52 243 8 209Z',skin.deep+'ba')
  line('M24 221Q78 242 131 218',skin.shade+'a0',3)
  fill('M119 231L177 177L142 249L107 275L139 237L72 271Z',skin.shadow)
  fill('M89 290L128 267L94 314L101 335L77 313Z M67 347L95 364L101 403L77 384Z M112 430L137 412L82 506Z',skin.shadow+'be')
  fill('M268 103L336 15L372 16L317 67L293 165L275 232Z',skin.deep+'ab')
  fill('M289 241Q362 162 382 92L372 171L332 226L349 221L316 270L308 310Z',skin.shadow)
  fill('M382 79L409 140L378 208L397 143Z M448 326L469 210L463 111L478 44L480 263Z',skin.shadow+'c4')
  line('M305 74Q346 26 416 35',skin.light,6)
  line('M348 215L389 141',skin.tone,4)
}

// Both arms share one small, static map. The elbow is at row 360.
export function paintArm(c,w,h,skin){
  c.scale(w/240,h/680)
  const {fill,line,gradient}=tools(c)
  c.fillStyle=gradient(0,0,240,0,[skin.shadow,skin.mid,skin.mid,skin.tone])
  c.fillRect(0,0,240,680)
  fill('M0 0H240V40Q145 21 94 52L46 90L72 46Q18 73 0 124Z',skin.shadow+'aa')
  fill('M0 132L71 173L106 215L72 193L51 177L39 187Z M78 156L81 175L134 209L106 176Z',skin.deep+'85')
  fill('M240 82L208 128L193 169L119 221L159 208L134 238L195 190Z',skin.shadow)
  fill('M101 200Q143 271 47 328Q102 310 118 278L131 266Z M173 269L158 304L172 348L155 329L136 347L143 300Z',skin.shadow+'cf')
  fill('M13 310Q69 349 83 331L64 355L85 391L50 363L13 371Z M88 375L119 409L98 474L104 418Z',skin.shadow)
  fill('M160 398L194 449L153 541L173 448Z M94 491L135 563L136 615Z',skin.shadow+'bf')
  line('M136 70Q174 89 178 112',skin.light,5)
  line('M134 425L143 460',skin.tone,4)
}
