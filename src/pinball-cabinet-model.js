import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  DodecahedronGeometry, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, ShapeUtils, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_RAILS, PINBALL_SLINGS, PINBALL_TARGETS, PINBALL_WIDTH } from './pinball-engine.js'
import { ORBIT_FEEDS, ALL_ROUTES, ICE_INDEX, PINBALL_POP_BUMPERS } from './pinball-loops.js'
import { poolDecal, paintRaceDisplay, PINBALL_BUMPER_LIGHTS, PINBALL_RAMPS } from './pinball-playfield.js'

const point = (x, y, z) => new Vector3(x, y, z)
const cabinetOutline = [[-16, -12], [0, -23], [560, -23], [576, -12], [576, 799], [554, 829], [6, 829], [-16, 799]]
const rim = { left: -29, right: 589, back: -34, front: 844, radius: 34 }
const rimCorners = [
  [rim.right - rim.radius, rim.back + rim.radius, -Math.PI / 2],
  [rim.right - rim.radius, rim.front - rim.radius, 0],
  [rim.left + rim.radius, rim.front - rim.radius, Math.PI / 2],
  [rim.left + rim.radius, rim.back + rim.radius, Math.PI],
]
const rimContour = rimCorners.flatMap(([x, z, angle]) => Array.from({ length: 10 }, (_, index) => {
  const normalX = Math.cos(angle + index * Math.PI / 18)
  const normalZ = Math.sin(angle + index * Math.PI / 18)
  return { x: x + normalX * rim.radius, z: z + normalZ * rim.radius, normalX, normalZ }
}))
export const PINBALL_CAMERA_POINTS = [
  ...rimContour.flatMap(({ x, z }) => [point(x, 26, z), point(x, -81, z)]),
  point(264, 91, 58), point(100, 147, 133), point(426, 147, 129),
]

const metal = (color, roughness = .24) => new MeshStandardMaterial({ color, metalness: .88, roughness })
const enamel = (color, roughness = .31) => new MeshPhysicalMaterial({ color, metalness: .28, roughness, clearcoat: .65, clearcoatRoughness: .18 })
const lamp = color => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .85, roughness: .29 })

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}

function box(parent, width, height, depth, material, x, y, z) {
  return mesh(parent, new BoxGeometry(width, height, depth), material, x, y, z)
}

function cylinder(parent, radius, height, material, x, y, z, bottom = radius, sides = 26) {
  return mesh(parent, new CylinderGeometry(radius, bottom, height, sides), material, x, y, z)
}

function disk(parent, radius, material, x, y, z) {
  const object = mesh(parent, new CircleGeometry(radius, 36), material, x, y, z)
  object.rotation.x = -Math.PI / 2
  return object
}

function flatPlane(parent, width, depth, material, x, y, z) {
  const object = mesh(parent, new PlaneGeometry(width, depth), material, x, y, z)
  object.rotation.x = -Math.PI / 2
  return object
}

function polygon(points) {
  const shape = new Shape()
  shape.moveTo(...points[0])
  points.slice(1).forEach(vertex => shape.lineTo(...vertex))
  shape.closePath()
  return shape
}

function solid(parent, shape, depth, bevel, material, x, y, z) {
  const geometry = new ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12, steps: 1,
  })
  const object = mesh(parent, geometry, material, x, y, z)
  object.rotation.x = Math.PI / 2
  return object
}

function tube(parent, vertices, radius, material, long = vertices.length * 5, sides = 8) {
  const curve = new CatmullRomCurve3(vertices, false, 'centripetal')
  const pipe = mesh(parent, new TubeGeometry(curve, long, radius, sides, false), material)
  return { pipe, curve }
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function lettering(lines, { color = '#f6f8ff', border = '', fill = '' } = {}) {
  return canvasTexture(384, lines.length > 1 ? 162 : 96, (ctx, width, height) => {
    if (fill) {
      ctx.beginPath()
      ctx.roundRect(4, 4, width - 8, height - 8, 24)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.lineWidth = 6
      ctx.strokeStyle = border || color
      ctx.stroke()
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach(([text, scale, hue], index) => {
      ctx.font = '900 ' + Math.round(height * scale) + 'px system-ui, sans-serif'
      ctx.fillStyle = hue || color
      ctx.fillText(text, width / 2, lines.length > 1 ? height * (.32 + index * .36) : height / 2, width - 30)
    })
  })
}

function sign(parent, lines, width, height, x, y, z, options) {
  const material = new MeshBasicMaterial({ map: lettering(lines, options), transparent: true, depthWrite: false, toneMapped: false })
  return flatPlane(parent, width, height, material, x, y, z)
}

export function radialTexture() {
  return canvasTexture(128, 128, (ctx, width, height) => {
    const glow = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2)
    glow.addColorStop(0, 'rgba(255,255,255,1)')
    glow.addColorStop(.33, 'rgba(255,255,255,.55)')
    glow.addColorStop(.68, 'rgba(255,255,255,.14)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, width, height)
  })
}

export function lightOnDeck(parent, texture, radius, x, y, color, opacity = .6) {
  return flatPlane(parent, radius * 2, radius * 2, new MeshBasicMaterial({
    map: texture, color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  }), x, 8.24, y)
}

function screw(parent, material, x, y, z, radius = 4) {
  cylinder(parent, radius, 2.8, material, x, y, z, radius, 10)
  box(parent, radius * 1.34, .7, .8, new MeshBasicMaterial({ color: '#18304c' }), x, y + 1.6, z).rotation.y = .48
}

function roundedBox(parent, width, height, depth, bevel, material, x, y, z) {
  return mesh(parent, new RoundedBoxGeometry(width, height, depth, 3, bevel), material, x, y, z)
}

function rimSurface(profile) {
  const vertices = [], colors = [], indices = []
  for (const [row, [inset, y, color]] of profile.entries()) {
    const tint = new Color(color)
    for (const [index, { x, z, normalX, normalZ }] of rimContour.entries()) {
      vertices.push(x - normalX * inset, y, z - normalZ * inset)
      colors.push(tint.r, tint.g, tint.b)
      if (row === 0) continue
      const current = row * rimContour.length + index
      const next = row * rimContour.length + (index + 1) % rimContour.length
      indices.push(current - rimContour.length, current, next - rimContour.length, current, next, next - rimContour.length)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function makeCabinetShell(parent, dark, soft) {
  solid(parent, polygon(cabinetOutline), 70, 5, dark, 0, -9, 0)
  const metal = new MeshPhysicalMaterial({
    vertexColors: true, roughness: .25, metalness: .82, clearcoat: .88, clearcoatRoughness: .13, envMapIntensity: 1.5,
  })
  // The rolled chrome cap and its inner bevel share the same rounded corners all the way around.
  mesh(parent, rimSurface([
    [6, -78, '#11172a'], [2, -75, '#3c526f'], [0, -71, '#9bb6d7'],
    [0, -66, '#597697'], [1.4, -62, '#101725'], [1.4, -50, '#151e32'],
    [0, -46, '#7898bd'], [0, -38, '#394f70'], [0, -16, '#16263d'],
    [0, -10, '#394f70'], [.6, 3, '#90a9cc'], [1.6, 13, '#d5ebff'],
    [3.7, 19.5, '#d5ebff'], [7.6, 23.3, '#a3c4e7'], [14.5, 24.7, '#7893b8'],
    [20, 23.1, '#4b668b'], [24.5, 19, '#253d55'], [26, 13, '#10192a'], [26, 7.5, '#0b1528'],
  ]), metal)
  mesh(parent, rimSurface([
    [22.2, 21.4, '#09111d'], [24.6, 20.1, '#203954'], [26.5, 16.8, '#172943'], [26.5, 8.4, '#071322'],
  ]), new MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .26 }))

  const cyan = '#39dfff', violet = '#bc88ff'
  const accent = new MeshBasicMaterial({ color: '#86e5ff', toneMapped: false })
  mesh(parent, rimSurface([[4, 20, '#ffffff'], [4.5, 20.65, '#ffffff']]), accent)
  const seats = enamel('#14233b', .27)
  const lens = new MeshBasicMaterial({ color: '#ebfbff', toneMapped: false })
  const halo = (color, opacity) => new MeshBasicMaterial({ map: soft, color, opacity,
    transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false })
  const topGlow = [halo(cyan, .86), halo(violet, .86)]
  function fixture(x, z, index, acrossFront = false) {
    const angle = acrossFront ? Math.PI / 2 : 0
    roundedBox(parent, 5.2, 1.3, 14, .6, seats, x, 24.7, z).rotation.y = angle
    roundedBox(parent, 2.7, .85, 9.5, .4, lens, x, 25.55, z).rotation.y = angle
    flatPlane(parent, acrossFront ? 69 : 31, acrossFront ? 32 : 54, topGlow[index], x, 26.4, z)
  }
  for (const [side, x] of [rim.left + 13, rim.right - 13].entries()) {
    for (const z of [116, 254, 403, 556, 708]) fixture(x, z, side)
  }
  fixture(73, rim.back + 13, 1, true)
  fixture(487, rim.back + 13, 1, true)
  for (const [x, index] of [[73, 0], [280, 0], [487, 1]]) {
    const hue = index === 0 ? cyan : violet
    fixture(x, rim.front - 13, index, true)
    mesh(parent, new PlaneGeometry(76, 35), halo(hue, .50), x, -7, rim.front + .2)
    flatPlane(parent, 138, 177, halo(hue, .43), x, -85.8, rim.front + 25)
  }
  const wordmark = new MeshBasicMaterial({ map: lettering([['SIMKOLL', .55, '#c2d7ef']]),
    transparent: true, toneMapped: false, depthWrite: false })
  mesh(parent, new PlaneGeometry(145, 22), wordmark, 280, -33, rim.front + .3)
  const ground = flatPlane(parent, 740, 1000, new MeshBasicMaterial({
    map: soft, color: '#010510', opacity: .92, transparent: true, depthWrite: false,
  }), 280, -89, 422)
  ground.renderOrder = -1
  return accent
}

function makeDeck(parent, texture, chrome) {
  const felt = box(parent, 567, 5, 818, enamel('#102b4c'), 280, 5, 405)
  felt.receiveShadow = true
  const material = new MeshPhysicalMaterial({
    map: texture, color: '#b3c9f5', emissiveMap: texture, emissive: '#649cee', emissiveIntensity: .32,
    metalness: .06, roughness: .57, clearcoat: .30, clearcoatRoughness: .37,
  })
  const light = { summer: { value: 0 }, night: { value: 0 } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, light)
    // The print remains legible while the display lights simulate the change of season.
    shader.fragmentShader = 'uniform float summer; uniform float night;\n' + shader.fragmentShader
    const tint = 'float poolLuma = dot(diffuseColor.rgb, vec3(0.25, 0.53, 0.22));\n'
      + 'vec3 sunlit = poolLuma * vec3(2.2, 1.02, 0.20) + vec3(0.039, 0.015, 0.002);\n'
      + 'diffuseColor.rgb = mix(diffuseColor.rgb, sunlit, summer);\n'
      + 'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.11, 0.10, 0.23), night);\n'
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + tint)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n'
        + 'totalEmissiveRadiance = mix(totalEmissiveRadiance, sunlit * 0.7, summer) * (1.0 - night * 0.92);')
  }
  const print = flatPlane(parent, PINBALL_WIDTH, PINBALL_HEIGHT, material, 280, 7.7, 405)
  print.receiveShadow = true
  // Bake refracted light into a single deck overlay so mobile GPUs can reuse it.
  const caustics = canvasTexture(560, 810, ctx => {
    const pixels = ctx.createImageData(560, 810)
    for (let z = 0; z < 810; z++) {
      for (let x = 0; x < 560; x++) {
        const u = x / 11 + Math.sin(z / 17) + .35 * Math.cos(x / 8 + z / 5)
        const v = z / 12 + Math.cos(x / 14) + .37 * Math.sin(z / 9 - x / 6)
        const wave = Math.sin(u) + Math.cos(v) + .49 * Math.sin(u + v * 1.6)
        const shine = Math.exp(-wave * wave * 52)
        const pool = Math.exp(-(((x - 264) / 210) ** 2 + ((z - 490) / 288) ** 2))
        const i = (z * 560 + x) * 4
        pixels.data[i] = 45 * shine
        pixels.data[i + 1] = 112 + 143 * shine
        pixels.data[i + 2] = 255
        pixels.data[i + 3] = pool * (145 + 110 * shine + 28 * Math.cos(u - v))
      }
    }
    ctx.putImageData(pixels, 0, 0)
  })
  const reflection = flatPlane(parent, 560, 810, new MeshBasicMaterial({
    map: caustics, toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false,
  }), 280, 7.9, 405)
  const rippleTime = { value: 0 }
  reflection.material.onBeforeCompile = shader => {
    shader.uniforms.rippleTime = rippleTime
    shader.fragmentShader = 'uniform float rippleTime;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 uv = vMapUv;
      uv.x += .009 * sin(uv.y * 24. + rippleTime) + .005 * cos(uv.x * 47. - rippleTime * .68);
      uv.y += .006 * sin(uv.x * 29. - rippleTime * .84);
      diffuseColor *= texture2D(map, uv);
    `)
  }
  for (const x of [6, 554]) {
    screw(parent, chrome, x, 9.5, 805, 5.3)
    screw(parent, chrome, x, 9.5, 1, 5.3)
  }
  const swimmer = new CanvasTexture(poolDecal(() => { swimmer.needsUpdate = true }))
  swimmer.colorSpace = SRGBColorSpace
  const decal = new MeshBasicMaterial({ map: swimmer, transparent: true, depthWrite: false, toneMapped: false })
  flatPlane(parent, 280, 220, decal, 264, 8, 536).renderOrder = 1
  return { ...light, reflection: reflection.material, rippleTime, decal }
}

function makeBumper(parent, bumper, color, steel, dark, soft, emblem) {
  const { x, y: z, radius } = bumper
  const glow = lightOnDeck(parent, soft, radius * 1.8, x, z, color, .36)
  glow.position.y = 8.3
  const base = cylinder(parent, radius, 7, dark, x, 11, z)
  base.castShadow = true
  cylinder(parent, radius - .5, 5, steel, x, 15.6, z)
  cylinder(parent, radius - 7, 17, dark, x, 24, z, radius - 4, 36)
  const skirt = mesh(parent, new TorusGeometry(radius - 1, 1.8, 8, 40), steel, x, 20, z)
  skirt.rotation.x = Math.PI / 2
  const band = lamp(color)
  const head = new Group()
  head.position.set(x, 0, z)
  parent.add(head)
  const lens = new MeshPhysicalMaterial({ color: emblem ? '#21497a' : color, metalness: .34, roughness: .19,
    clearcoat: .94, clearcoatRoughness: .13, emissive: color, emissiveIntensity: .12 })
  const corona = mesh(head, new TorusGeometry(radius - 2.9, 2.5, 8, 40), band, 0, 27, 0)
  corona.rotation.x = Math.PI / 2
  mesh(head, new LatheGeometry([
    [0, 0], [radius - 4.5, 0], [radius - 3.9, 3], [radius - 7, 9.5],
    [radius - 11, 13.7], [radius - 14, 15.5], [0, 15.5],
  ].map(([r, h]) => new Vector2(r, h)), 40), lens, 0, 27, 0)
  const bezel = mesh(head, new TorusGeometry(radius - 5, 1.45, 8, 40), steel, 0, 33, 0)
  bezel.rotation.x = Math.PI / 2
  const inner = mesh(head, new TorusGeometry(radius - 13.6, 1.2, 6, 36), band, 0, 41.5, 0)
  inner.rotation.x = Math.PI / 2
  for (let index = 0; index < 3; index += 1) {
    const angle = index * Math.PI * 2 / 3 + .2
    const tab = roundedBox(head, 11, 4.2, 5.2, 1.4, steel,
      Math.sin(angle) * (radius - 3), 29.7, Math.cos(angle) * (radius - 3))
    tab.rotation.y = angle
  }
  if (emblem) {
    flatPlane(head, radius * 1.1, radius * 1.1, emblem, 0, 42.8, 0)
  } else {
    sign(head, [[bumper.label === 'VÄNDNING' ? 'VÄND' : bumper.label, .63]], radius * 1.85, 17, 0, 42.8, 0)
  }
  return { band, glow, head, lens, baseColor: new Color(color) }
}

function snowflakeEmblem() {
  const map = canvasTexture(128, 128, ctx => {
    ctx.translate(64, 64)
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#e0fbff'
    for (let arm = 0; arm < 6; arm += 1) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(0, -49)
      for (const distance of [21, 34]) {
        ctx.moveTo(-9, -distance - 8)
        ctx.lineTo(0, -distance)
        ctx.lineTo(9, -distance - 8)
      }
      ctx.stroke()
      ctx.rotate(Math.PI / 3)
    }
  })
  return new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
}

function waterLight(color, basin = false) {
  const uniforms = { tint: { value: new Color(color) }, flow: { value: 0 }, surge: { value: 0 } }
  const material = new ShaderMaterial({
    uniforms,
    defines: basin ? { BASIN: 1 } : {},
    vertexShader: `
      varying vec2 waterUv;
      void main() {
        waterUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 waterUv;
      uniform vec3 tint;
      uniform float flow;
      uniform float surge;
      void main() {
        vec2 uv = waterUv;
        vec2 p = uv * vec2(15.0, 40.0);
        float shade = 0.19 + 0.51 * sin(uv.x * 3.14159);
        float streak = sin((uv.y - fract(flow * 0.59)) * 3.14159);
        float pulse = exp(-29.0 * streak * streak);
        float edge = smoothstep(0.53, 0.99, abs(uv.x * 2.0 - 1.0));
        #ifdef BASIN
          vec2 centered = uv * 2.0 - 1.0;
          float radius = length(centered);
          p = centered * 12.0;
          shade = mix(0.14, 0.83, smoothstep(0.12, 0.99, radius));
          pulse = pow(0.5 + 0.5 * cos(radius * 28.0 - flow * 6.0), 11.0);
          edge = smoothstep(0.81, 0.99, radius);
        #endif
        p.y -= flow * 4.0;
        float waves = sin(p.x + sin(p.y * 0.82)) + cos(p.y - cos(p.x * 1.27));
        float caustics = 1.0 - smoothstep(0.02, 0.45, abs(waves));
        vec3 color = vec3(0.005, 0.015, 0.040) + tint * shade * 0.37;
        color += tint * (0.20 * caustics + edge * 0.085 + pulse * (0.32 + 1.52 * surge));
        color += vec3(0.16, 0.28, 0.36) * pulse * surge;
        float ripple = sin(p.y * 1.7 + 3.0 * sin(p.x + flow)) + cos(1.3 * p.x - p.y);
        float glint = pow(max(0.0, 1.0 - abs(ripple)), 6.0);
        color += (0.14 + 0.6 * edge + 0.24 * caustics) * tint;
        color += vec3(0.57, 0.91, 1.0) * (glint * 0.28 + edge * edge * 0.46);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  return { material, uniforms }
}

function makeJackpot(parent, steel, soft) {
  const { x, y: z, radius } = PINBALL_JACKPOT
  const glow = lightOnDeck(parent, soft, 78, x, z, '#43dfff', .72)
  glow.position.y = 8.4
  cylinder(parent, radius + 7, 4.5, enamel('#193557'), x, 9.4, z, radius + 9, 15)
  cylinder(parent, radius + 2, 2.2, steel, x, 12.2, z, radius + 3.8, 40)
  const water = waterLight('#38defc', true)
  disk(parent, radius - 1, water.material, x, 13.42, z)
  const ring = lamp('#50defb')
  for (const [r, railMaterial, thickness, height] of [[radius + 3.1, steel, 2.9, 14.8], [radius - 1, ring, 1.5, 14.3]]) {
    mesh(parent, new TorusGeometry(r, thickness, 8, 40), railMaterial, x, height, z).rotation.x = Math.PI / 2
  }

  const cliff = new DodecahedronGeometry(1)
  const coordinates = cliff.getAttribute('position')
  const faceColors = []
  const deep = new Color('#101c3a'), ice = new Color('#2777a4'), snow = new Color('#94d8fc')
  const shade = new Color()
  for (let index = 0; index < coordinates.count; index += 1) {
    const height = coordinates.getY(index) + .21 * coordinates.getX(index) - .16 * coordinates.getZ(index)
    if (height > .39) shade.copy(snow)
    else shade.copy(deep).lerp(ice, Math.max(0, .56 + height * .48))
    faceColors.push(shade.r, shade.g, shade.b)
  }
  cliff.setAttribute('color', new BufferAttribute(new Float32Array(faceColors), 3))
  const frost = new MeshPhysicalMaterial({
    vertexColors: true, roughness: .34, metalness: .18, clearcoat: .68, flatShading: true,
    emissive: '#21499a', emissiveIntensity: .42,
  })
  const peaks = [
    [-39, 3, 10, 9, 11], [-39, -18, 12, 16, 11], [-31, -30, 12, 24, 11],
    [-15, -33, 14, 37, 10], [1, -35, 13, 47, 9], [17, -34, 13, 33, 10],
    [33, -26, 12, 27, 11], [41, -11, 12, 16, 11], [38, 6, 9, 9, 10],
  ]
  for (const [index, [dx, dz, w, h, d]] of peaks.entries()) {
    const rock = mesh(parent, cliff, frost, x + dx, 8 + h * .62, z + dz)
    rock.scale.set(w, h, d)
    rock.rotation.set(.22 * Math.cos(index), index * 1.41, -.18 * Math.sin(index * 2))
    rock.castShadow = true
  }
  for (const side of [-1, 1]) {
    const iceRim = [[x + side * 22, z + 21], [x + side * 37, z + 22], [x + side * 30, z + 48]]
    tube(parent, iceRim.map(([u, v]) => point(u, 9.7, v)), 1.2, ring, 18)
    roundedBox(parent, 7, 2.3, 5, 1, ring, x + side * 36, 10, z + 24)
  }
  // Jagged snow line follows the ridges of each summit.
  const rock = new MeshStandardMaterial({ color: '#215489', flatShading: true })
  const cap = new MeshStandardMaterial({ color: '#e5faff', flatShading: true })
  for (const [offset, height, radius] of [[-48, 61, 32], [46, 74, 35], [0, 100, 45]]) {
    const summit = [x + offset - 6, height, z - 49]
    const base = [], snowLine = []
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6
      const r = radius * (i % 2 ? .72 : 1)
      const foot = [x + offset + Math.cos(angle) * r, 8, z - 49 + Math.sin(angle) * r * .52]
      base.push(foot)
      snowLine.push(foot.map((value, axis) => value + (summit[axis] - value) * (.59 + .16 * Math.sin(i * 2.4))))
    }
    const slopes = [], snowFaces = []
    for (let i = 0; i < 12; i++) {
      const j = (i + 1) % 12
      slopes.push(...base[i], ...snowLine[i], ...base[j], ...base[j], ...snowLine[i], ...snowLine[j])
      snowFaces.push(...snowLine[i], ...summit, ...snowLine[j])
    }
    for (const [vertices, material] of [[slopes, rock], [snowFaces, cap]]) {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3))
      geometry.computeVertexNormals()
      mesh(parent, geometry, material, 0, 0, 0)
    }
  }
  const splash = new Group()
  parent.add(splash)
  splash.position.set(x, 15, z)
  for (let i = 0; i < 15; i++) {
    const angle = i * Math.PI * 2 / 15
    const shard = mesh(splash, cliff, i % 2 ? ring : cap, Math.sin(angle) * 35, i % 4 * 5, Math.cos(angle) * 35)
    shard.scale.set(1.7, 4, 1.7)
    shard.rotation.set(.7 * Math.cos(angle), 0, -.7 * Math.sin(angle))
  }
  const marquee = sign(parent, [['ISVAK', .66]], 69, 20, x, 55, z - 10,
    { fill: '#0a1429', border: '#49ace1' })
  marquee.rotation.x = -1.02
  return { ring, glow, water: water.uniforms, frost, splash }
}

function makeTargets(parent, steel, dark, soft) {
  return PINBALL_TARGETS.map(target => {
    const anchor = new Group()
    if (target.x !== 264) anchor.scale.x = .84
    anchor.position.set(target.x, 8, target.y)
    anchor.rotation.y = -Math.atan2(target.slope, 44)
    parent.add(anchor)
    const tint = target.x === 264 ? '#ffb22f' : '#70e9ff'
    const bulb = lamp(tint)
    cylinder(anchor, 31, 1, dark, 0, .35, 0, 31, 48).scale.z = .60
    cylinder(anchor, 29, 1, steel, 0, 1, 0, 29, 48).scale.z = .59
    cylinder(anchor, 26, 1, bulb, 0, 1.5, 0, 26, 48).scale.z = .56
    sign(anchor, [[target.label.split(' ')[0], .85]], 44, 18, 0, 2.2, 0, { color: '#06172b' })
    return { bulb, tint: new Color(tint), glow: lightOnDeck(parent, soft, 44, target.x, target.y, '#91daff', 0) }
  })
}

function rampStrip(parent, first, second, material) {
  const geometry = new BufferGeometry()
  const positions = [], uvs = [], indices = []
  for (let index = 0; index < first.length; index += 1) {
    positions.push(...first[index].toArray(), ...second[index].toArray())
    const progress = index / (first.length - 1)
    uvs.push(0, progress, 1, progress)
    if (index > 0) {
      const start = index * 2 - 2
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
    }
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return mesh(parent, geometry, material)
}

function trackFrames(samples, widthAt) {
  return samples.map((center, index) => {
    const previous = samples[Math.max(0, index - 1)]
    const next = samples[Math.min(index + 1, samples.length - 1)]
    const across = point(previous.z - next.z, 0, next.x - previous.x).normalize()
    return { center, across, width: widthAt(center) }
  })
}

function profileOffset({ width, inside }, inset) {
  const limit = inset < 0 ? inside?.left : inside?.right
  return inset * (limit ?? width)
}

function trackProfile(parent, frames, profile, material) {
  const positions = [], indices = []
  for (const [index, frame] of frames.entries()) {
    const { center, across, lip = 1 } = frame
    for (const [column, [inset, lift]] of profile.entries()) {
      const offset = profileOffset(frame, inset)
      positions.push(center.x + across.x * offset, center.y + (lift > 0 ? lift * lip : lift), center.z + across.z * offset)
      if (!index) continue
      const current = index * profile.length
      const next = current + (column + 1) % profile.length
      indices.push(current + column - profile.length, next - profile.length, current + column,
        next - profile.length, next, current + column)
    }
  }
  const cap = ShapeUtils.triangulateShape(profile.map(([inset, lift]) => new Vector2(inset, lift)), [])
  for (const end of [0, frames.length - 1]) {
    const offset = positions.length / 3
    const start = end * profile.length * 3
    positions.push(...positions.slice(start, start + profile.length * 3))
    for (const [a, b, c] of cap) {
      // Separate face vertices keep the end normals from shading the length of the wall.
      indices.push(offset + a, offset + (end === 0 ? b : c), offset + (end === 0 ? c : b))
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return mesh(parent, geometry, material)
}

const channelProfile = [
  [-.82, -5], [-1, -2], [-1, 5.2], [-.91, 9.2], [-.78, 8.6], [-.7, -.25],
  [.7, -.25], [.78, 8.6], [.91, 9.2], [1, 5.2], [1, -2], [.82, -5],
]

function moldedTrack(parent, frames, surface, body) {
  let distance = 0
  const bends = []
  for (const [index, frame] of frames.entries()) {
    const before = frames[index - 1]?.center, after = frames[index + 1]?.center
    const { x, z } = frame.center
    distance += before ? Math.hypot(x - before.x, z - before.z) : 0
    frame.distance = distance
    if (!before || !after) continue
    const dx = x - before.x, dz = z - before.z
    const nx = after.x - x, nz = after.z - z
    const turn = dx * nz - dz * nx
    const radius = Math.hypot(dx, dz) * Math.hypot(nx, nz) * Math.hypot(dx + nx, dz + nz) / (2 * Math.abs(turn))
    if (radius * .85 < frame.width) bends.push({ side: turn < 0 ? 'left' : 'right', distance, width: radius * .85 })
  }
  // Limit only the inside wall where the bend is tighter than its normal offset.
  // Its outer wall keeps the full profile while the inside opens up again after the bend.
  for (const frame of frames) {
    frame.inside = { left: frame.width, right: frame.width }
    for (const bend of bends) {
      frame.inside[bend.side] = Math.min(frame.inside[bend.side], bend.width + Math.abs(frame.distance - bend.distance) * .4)
    }
  }
  trackProfile(parent, frames, channelProfile, body).castShadow = true
  const mounts = frames.filter((frame, index) => index % 5 === 2 && frame.center.y > 16)
  const posts = new InstancedMesh(new CylinderGeometry(1.35, 1.8, 8, 8), body, mounts.length * 2)
  let mountIndex = 0
  const trim = new MeshBasicMaterial({ color: '#ffdd91', toneMapped: false })
  for (const side of [-1, 1]) {
    const rail = frames.map(frame => {
      const offset = profileOffset(frame, side * .86)
      const position = frame.center.clone().addScaledVector(frame.across, offset)
      position.y += 9.2 * (frame.lip ?? 1)
      return position
    })
    for (const mount of mounts) {
      const position = rail[frames.indexOf(mount)]
      posts.setMatrixAt(mountIndex++, new Matrix4().makeTranslation(position.x, position.y + 3, position.z))
    }
    const guard = rail.map((vertex, index) => vertex.clone().setY(vertex.y + 7 * (frames[index].lip ?? 1)))
    tube(parent, guard, 1.15, body, rail.length * 2)
    tube(parent, rail, 1.25, body, rail.length * 2)
    tube(parent, rail.map(vertex => vertex.clone().setY(vertex.y + 1)), .59, trim, rail.length * 2)
  }
  parent.add(posts)
  const bed = side => frames.map(frame => {
    const { center, across } = frame
    const offset = profileOffset(frame, side * .73)
    return point(center.x + across.x * offset, center.y + .22, center.z + across.z * offset)
  })
  rampStrip(parent, bed(-1), bed(1), surface)
}

function easeTransition(progress) {
  const t = Math.max(0, Math.min(1, progress))
  return t * t * (3 - 2 * t)
}

function lowerTrackMouth(frames, end) {
  const fromEntry = end === 'entry'
  let distance = 0
  for (let offset = 0; offset < frames.length && distance < 25; offset += 1) {
    const index = fromEntry ? offset : frames.length - 1 - offset
    const frame = frames[index]
    if (offset > 0) distance += frame.center.distanceTo(frames[index + (fromEntry ? -1 : 1)].center)
    frame.lip = .08 + .92 * easeTransition(distance / 25)
    frame.width *= .79 + .21 * easeTransition(distance / 12)
  }
}

function loopTrackFrames({ id, points, jackpot }) {
  const smoothing = [.06, .12, .19, .26, .19, .12, .06]
  const samples = points.map(([x, z, y], index) => {
    if (index < 3 || index >= points.length - 3) return point(x, y, z)
    const center = point(0, y, 0)
    for (const [offset, weight] of smoothing.entries()) {
      const [x, z] = points[index + offset - 3]
      center.x += x * weight
      center.z += z * weight
    }
    return center
  })
  const frames = trackFrames(samples, () => jackpot ? 12 : 16.8)
  if (jackpot || id === 'isvarvet' || id === 'isfall') {
    lowerTrackMouth(frames, 'entry')
  }
  lowerTrackMouth(frames, 'exit')
  return frames
}

function trackSupports(parent, frames, body) {
  const elevated = frames.filter(({ center }) => center.y > 24)
  if (!elevated.length) return
  const support = new InstancedMesh(new BoxGeometry(8, 1, 8), body, elevated.length * 2)
  const transform = new Matrix4()
  for (const [index, { center, across, width }] of elevated.entries()) {
    const height = center.y - 10
    for (const side of [-1, 1]) {
      const instance = index * 2 + Number(side === 1)
      const offset = Math.min(10, width * .55) * side
      const x = center.x + across.x * offset
      const z = center.z + across.z * offset
      transform.makeRotationY(Math.atan2(-across.z, across.x)).scale(point(1, height, 1))
      transform.setPosition(x, 8 + height / 2, z)
      support.setMatrixAt(instance, transform)
    }
  }
  parent.add(support)
}

function makeLoop(parent, { id, label, color, length, jackpot }, frames, body, soft, laneWater) {
  const channel = laneWater ?? waterLight(color)
  if (!laneWater) moldedTrack(parent, frames, channel.material, body)
  const intervals = id === 'isvarvet' ? 5 : 4
  const supports = Array.from({ length: intervals }, (_, index) =>
    frames[Math.round((index + 1) * (frames.length - 1) / (intervals + 1))])
  trackSupports(parent, supports, body)

  const { center, across } = frames[0]
  const glow = lightOnDeck(parent, soft, 31, center.x, center.z, color, .37)
  glow.position.y = center.y + .28
  if (id === 'isvarvet') {
    const marker = polygon([[-12, 6], [0, -9], [12, 6], [5, 6], [0, 0], [-5, 6]])
    solid(parent, marker, .85, .45, lamp(color), center.x + 7, 8.45, center.z + 15).rotation.z = -.37
    sign(parent, [[label.toUpperCase(), .52]], 65, 17, center.x - 49, 8.29, center.z + 21,
      { fill: '#132c41', border: '#284e68' })
  }
  const beacons = []
  if (jackpot) {
    const bulb = new MeshBasicMaterial({ color: '#fff7dd', toneMapped: false })
    for (let i = 1; i <= 7; i++) {
      const { center, across, width } = frames[i * 6]
      const offset = (center.x < 264 ? -1 : 1) * width
      const x = center.x + across.x * offset, z = center.z + across.z * offset
      cylinder(parent, 3.9, 5, body, x, center.y + 5, z, 4.5, 10)
      mesh(parent, new SphereGeometry(3.2, 10, 6), bulb, x, center.y + 9, z)
      const halo = lightOnDeck(parent, soft, 21, x, z, '#ffb522')
      halo.position.y = center.y + 12
      beacons.push(halo)
    }
  }
  return { id, length, beacons, color: new Color(color), glow, water: channel.uniforms, sharesRamp: Boolean(laneWater) }
}

function orbitLane(parent, { sections, color, gate }, upper, body, soft, label) {
  const led = lamp(color)
  const curve = new CatmullRomCurve3(sections.map(([x, z, y]) => point(x, y, z)))
  const samples = curve.getSpacedPoints(70)
  const widthAt = z => 17 + Math.max(0, z - 415) * .12
  const water = waterLight(color)
  const approach = ORBIT_FEEDS[gate.x < 264 ? 0 : 1].points.slice(0, -1).map(([x, z, y]) => point(x, y, z))
  const upperCenters = upper.map(frame => frame.center)
  const main = trackFrames([...approach, ...upperCenters], center =>
    center.z > gate.y ? widthAt(center.z) : 16.8)
  for (const [index, frame] of main.entries()) {
    const loopFrame = upper[index - approach.length]
    if (loopFrame) Object.assign(frame, { width: loopFrame.width, lip: loopFrame.lip })
  }
  for (const frame of main.slice(0, approach.length)) {
    const blend = easeTransition((frame.center.z - gate.y) / 31)
    frame.width = 16.8 + (frame.width - 16.8) * blend
  }
  lowerTrackMouth(main, 'entry')
  moldedTrack(parent, main, water.material, body)
  // Both shots share the same throat. The lower return emerges from under the upper loop
  // once the two channels have enough vertical clearance for separate walls.
  const lower = trackFrames(samples.filter(center => center.z < gate.y - 36), center => widthAt(center.z))
  for (const frame of lower) {
    const blend = easeTransition((gate.y - 36 - frame.center.z) / 24)
    frame.lip = .05 + .95 * blend
    frame.width *= .7 + .3 * blend
    frame.center = frame.center.clone()
    frame.center.y -= 4 * (1 - blend)
  }
  lowerTrackMouth(lower, 'exit')
  moldedTrack(parent, lower, water.material, body)
  trackSupports(parent, [22, 32, 43].map(index => main[index]).concat(lower.slice(6, -2).filter((_, index) => index % 8 === 0)), body)

  const [approachX, approachZ] = sections[0]
  sign(parent, label, 83, 30, approachX + (approachX < 264 ? -44 : 44), 8.16, approachZ + 33,
    { fill: '#041635', border: '#ecbb5e' })
  const glow = lightOnDeck(parent, soft, 41, approachX, approachZ, color, .57)
  const marker = polygon([[-8, 4], [0, -6], [8, 4], [3, 4], [0, 0], [-3, 4]])
  for (const progress of [.08, .14]) {
    const { x, y, z } = curve.getPointAt(progress)
    solid(parent, marker, .65, .35, led, x, y + .95, z)
  }

  function liftAt(x, z) {
    if (z >= samples[0].z || z <= samples.at(-1).z) return 0
    // Sample the same surface the mesh uses, with a soft transition at the rail edge.
    let first = 0, last = samples.length - 1
    while (last - first > 1) {
      const mid = Math.floor((first + last) / 2)
      if (samples[mid].z > z) first = mid
      else last = mid
    }
    const a = samples[first], b = samples[last]
    const progress = (a.z - z) / (a.z - b.z)
    const distance = Math.abs(x - (a.x + progress * (b.x - a.x)))
    const support = Math.max(0, Math.min(1, (widthAt(z) + 10 - distance) / 9))
    return Math.max(0, a.y + progress * (b.y - a.y) - 8) * support * support * (3 - 2 * support)
  }
  return { led, color: new Color(color), water, glow, liftAt, gate }
}

function makeRails(parent, upper, body, soft) {
  const inlay = enamel('#164979')
  const guide = metal('#8ba8c9', .23)
  const profile = [[-1, -3.2], [-1, 1.7], [-.72, 4.6], [.72, 4.6], [1, 1.7], [1, -3.2]]
  for (const index of [0, 1, 2, 3, 6]) {
    const path = PINBALL_RAILS[index].map(([x, z]) => point(x, 12, z))
    if (index === 6) path.at(-1).setX(PINBALL_RAILS[1][0][0])
    const points = new CatmullRomCurve3(path).getSpacedPoints(path.length * 16)
    const frames = trackFrames(points, () => index === 0 ? 8.4 : 6.4)
    for (const frame of frames) {
      const start = frame.center.distanceTo(points[0])
      const end = frame.center.distanceTo(points.at(-1))
      const tip = Math.min(start, end)
      frame.width *= .32 + .68 * Math.sqrt(1 - (1 - Math.min(1, tip / 12)) ** 2)
      const drainTaper = index === 0 || index === 6 ? 5 * (1 - easeTransition(start / 29)) : 0
      const chuteTaper = index === 6 ? 3 * (1 - easeTransition(end / 17)) : 0
      if (drainTaper || chuteTaper) {
        frame.center = frame.center.clone()
        frame.center.y -= drainTaper + chuteTaper
      }
    }
    trackProfile(parent, frames, profile, guide).castShadow = true
  }
  const brass = metal('#ffb438', .18)
  const glass = new MeshBasicMaterial({ color: '#fff5cb', toneMapped: false })
  const amber = lamp('#ffad29')
  const recess = enamel('#031021')
  for (const [x, side] of [[45, 1], [475, -1]]) {
    roundedBox(parent, 26, 1, 152, .45, recess, x, 8.3, 621)
    for (const z of [584, 616, 648]) {
      const chevron = polygon([[-8, -5], [0, 1], [8, -5], [8, 0], [0, 7], [-8, 0]])
      solid(parent, chevron, .5, .25, amber, x, 9.6, z)
    }
    const apron = polygon([[-13 * side, -6], [44 * side, 51], [149 * side, 115], [-13 * side, 115]])
    solid(parent, apron, 10, 3, guide, x - 12 * side, 19, 696)
    solid(parent, apron, 2, 1, recess, x - 12 * side, 21, 696)
    const insert = polygon([[0, 0], [36 * side, 36], [109 * side, 82], [0, 82]])
    solid(parent, insert, 2, 1, inlay, x - 14 * side, 23, 717)
    screw(parent, guide, x, 25, 784, 5)
    const postX = x - 20 * side
    for (const z of [147, 253, 361, 459, 552, 615, 680]) {
      cylinder(parent, 7, 9, brass, postX, 16, z, 8)
      cylinder(parent, 5, 14, amber, postX, 27, z)
      cylinder(parent, 4.1, 11, glass, postX, 31, z)
      cylinder(parent, 6, 2, brass, postX, 37, z)
      disk(parent, 3.8, glass, postX, 38.2, z)
      const halo = lightOnDeck(parent, soft, 32, postX, z, '#ff9625', .92)
      halo.position.y = 39
      lightOnDeck(parent, soft, 43, postX, z + 11, '#ff9a27', .75).scale.y = 1.6
    }
  }
  const signs = [[['AURORA', .40], ['MULTIBALL', .30, '#ffcb36']], [['FJÄLL', .40], ['RUSH', .30, '#ffcb36']]]
  return PINBALL_RAMPS.map((ramp, index) => orbitLane(parent, ramp, upper[index], body, soft, signs[index]))
}

function makeSling(parent, vertices, index, steel, color) {
  const shape = polygon(vertices.slice(0, -1))
  solid(parent, shape, 6, 3.4, steel, 0, 15, 0)
  solid(parent, shape, 3, 3, lamp('#ffad29'), 0, 18, 0)
  const plate = solid(parent, shape, 5, 2.2, enamel('#142b45', .37), 0, 22, 0)
  plate.castShadow = true
  const led = new MeshPhysicalMaterial({ color: '#10325c', metalness: .46, roughness: .2,
    clearcoat: 1, clearcoatRoughness: .14, emissive: color, emissiveIntensity: .28 })
  const centerX = index === 0 ? 116 : 412
  const centerZ = 603
  const insert = polygon(vertices.slice(0, -1).map(([x, z]) => [centerX + (x - centerX) * .81, centerZ + (z - centerZ) * .89]))
  solid(parent, insert, 1.8, .8, led, 0, 24.5, 0)
  tube(parent, vertices.map(([x, z]) => point(x, 23, z)), 1.6, steel, 64)
  const mark = canvasTexture(192, 132, (ctx, width) => {
    ctx.strokeStyle = '#e8f9ff'
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    for (const height of [66, 94]) {
      ctx.beginPath()
      ctx.moveTo(15, height)
      ctx.bezierCurveTo(45, height + 12, 73, height - 27, 103, height - 8)
      ctx.bezierCurveTo(128, height + 8, 155, height + 7, width - 15, height - 6)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(99, 34, 11, 0, Math.PI * 2)
    ctx.fillStyle = '#e8f9ff'
    ctx.fill()
  })
  flatPlane(parent, 28, 20, new MeshBasicMaterial({ map: mark, transparent: true, toneMapped: false, depthWrite: false }),
    centerX, 26, centerZ).rotation.z = index === 0 ? -.66 : .66
  for (const k of [-1, 1]) screw(parent, steel, centerX + (index ? -8 : 8) * k, 26, centerZ + 29 * k, 3.2)
  return { led, color: new Color(color), x: centerX }
}

function makeFlipper(parent, steel, color) {
  const group = new Group()
  parent.add(group)
  const shape = new Shape()
  shape.moveTo(0, -11.5)
  shape.lineTo(76, -7.5)
  shape.quadraticCurveTo(86, -7, 86, 0)
  shape.quadraticCurveTo(86, 7, 76, 7.5)
  shape.lineTo(0, 11.5)
  shape.absarc(0, 0, 11.5, Math.PI / 2, 3 * Math.PI / 2, false)
  shape.closePath()
  solid(group, shape, 11, 2.1, enamel('#975007', .23), 0, 0, 0).castShadow = true
  solid(group, shape, 3, 1.15, enamel('#ffb40a', .21), 0, 2.2, 0)
  const led = enamel(color, .16)
  led.emissive.set('#ff9a05')
  led.emissiveIntensity = .42
  const inlay = new Shape()
  inlay.moveTo(15, -7)
  inlay.lineTo(72, -4.7)
  inlay.quadraticCurveTo(80, -4.5, 80, 0)
  inlay.quadraticCurveTo(80, 4.5, 72, 4.7)
  inlay.lineTo(15, 7)
  inlay.quadraticCurveTo(11, 7, 11, 0)
  inlay.quadraticCurveTo(11, -7, 15, -7)
  inlay.closePath()
  solid(group, inlay, 1.5, .85, led, 0, 3.48, 0)
  tube(group, [point(11, 4, -8), point(45, 4, -6.5), point(74, 4, -5)], .8, lamp('#fff3b7'))
  cylinder(group, 7, 2, steel, 1, 3, 0)
  screw(group, steel, 1, 5, 0, 4.3)
  return { group, led, color: new Color(color) }
}

function makePlunger(parent, steel, dark) {
  roundedBox(parent, 34, 3, 137, 1.4, dark, 518, 9.2, 737)
  const light = new MeshBasicMaterial({ color: '#76e5ff', toneMapped: false })
  const housing = enamel('#233b54', .26)
  roundedBox(parent, 21, 12, 51, 3.4, housing, 518, 15, 783)
  for (const x of [506.5, 529.5]) {
    roundedBox(parent, 4.2, 3.2, 88, 1.2, housing, x, 11.6, 747)
  }
  const meter = roundedBox(parent, 4.6, 2.3, 86, .8, light, 529.2, 13.3, 748)
  meter.visible = false
  const handle = cylinder(parent, 9, 14, steel, 518, 17, 809, 9, 22)
  handle.rotation.x = Math.PI / 2
  const tip = cylinder(parent, 7.6, 3.6, light, 518, 17, 798)
  tip.rotation.x = Math.PI / 2
  return { meter, handle, tip }
}

function makeShotArrows(loops) {
  const map = canvasTexture(128, 128, ctx => {
    ctx.beginPath()
    ctx.moveTo(64, 18)
    for (const [x, y] of [[108, 80], [93, 100], [64, 64], [35, 100], [20, 80]]) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.lineWidth = 10
    ctx.strokeStyle = '#142740'
    ctx.stroke()
  })
  const materials = ['#70e1ff', '#ffbf26'].map(color => new MeshBasicMaterial({
    color, map, transparent: true, toneMapped: false, depthWrite: false,
  }))
  for (const [index, x] of [181, 347].entries()) for (let count = 0; count < 2; count += 1) {
    flatPlane(loops[index + 3].group, 28, 27, materials[count === 0 ? 1 : 0], x, 8.18, 577 + count * 24)
  }
  return materials[0]
}

function makeRaceDisplay(parent) {
  const texture = canvasTexture(424, 96, ctx => paintRaceDisplay(ctx, 'aurora', 0))
  const panel = new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false })
  flatPlane(parent, 150, 32, panel, 264, 8.19, 658)
  const logo = new TextureLoader().load('/assets/norrland-pinball/norrland.png')
  logo.colorSpace = SRGBColorSpace
  const badge = new MeshBasicMaterial({ map: logo, transparent: true, depthWrite: false, toneMapped: false })
  flatPlane(parent, 102, 68, badge, 264, 8.4, 709).renderOrder = 2
  let mode = 'aurora', mask = 0
  return (nextMode, nextMask) => {
    if (mode === nextMode && mask === nextMask) return
    mode = nextMode
    mask = nextMask
    paintRaceDisplay(texture.image.getContext('2d'), mode, mask)
    texture.needsUpdate = true
  }
}

export function buildPinballCabinet(parent, printTexture) {
  const steel = metal('#657b9b', .28)
  const chrome = new MeshPhysicalMaterial({ color: '#b2cadd', metalness: .74, roughness: .22, clearcoat: .64 })
  const dark = new MeshPhysicalMaterial({ color: '#0b1425', metalness: .43, roughness: .38, clearcoat: .68 })
  const channelShell = metal('#89abc5', .21)
  const soft = radialTexture()
  const colors = PINBALL_RAMPS.map(ramp => ramp.color)
  const cabinetLight = makeCabinetShell(parent, dark, soft)
  const deck = makeDeck(parent, printTexture, steel)
  const loopFrames = ALL_ROUTES.map(loopTrackFrames)
  const lanes = makeRails(parent, loopFrames.slice(1), channelShell, soft)
  const loops = ALL_ROUTES.map((loop, index) => {
    const group = new Group()
    parent.add(group)
    return { group, ...makeLoop(group, loop, loopFrames[index], channelShell, soft, lanes[index - 1]?.water) }
  })
  const portal = loops[ICE_INDEX].group
  const vortex = waterLight('#23ffe3', true)
  disk(portal, 30, vortex.material, 264, 12, 465)
  const rimLight = lamp('#53ffef')
  for (const [r, material] of [[32, chrome], [28, rimLight]]) {
    mesh(portal, new TorusGeometry(r, 2.6, 8, 48), material, 264, 13, 465).rotation.x = Math.PI / 2
  }
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI / 8
    const h = 12 + 11 * (i % 2)
    cylinder(portal, .2, h, rimLight, 264 + 33 * Math.cos(a), 12 + h / 2, 465 - 33 * Math.sin(a), 5, 5)
  }
  sign(portal, [['ISFALLET', .6]], 76, 20, 224, 10, 595, { fill: '#043244', border: '#50ffe9' })
  const arrow = polygon([[-15, 6], [0, -6], [15, 6], [8, 6], [0, 0], [-8, 6]])
  solid(portal, arrow, .8, .4, rimLight, 264, 10, 624).rotation.z = .6
  const bumpers = PINBALL_BUMPERS.map((bumper, index) => makeBumper(parent, bumper, PINBALL_BUMPER_LIGHTS[index], steel, dark, soft))
  const emblem = snowflakeEmblem()
  const popBumpers = PINBALL_POP_BUMPERS.map(bumper => makeBumper(parent, bumper, bumper.color, chrome, dark, soft, emblem))
  const jackpot = makeJackpot(parent, steel, soft)
  const targets = makeTargets(parent, steel, dark, soft)
  const slings = PINBALL_SLINGS.map((sling, index) => makeSling(parent, sling, index, steel, colors[index]))
  const flippers = colors.map(() => makeFlipper(parent, steel, '#ffcb35'))
  cylinder(parent, 20.25, 3.7, steel, 264, 9.5, 797)
  disk(parent, 17, new MeshBasicMaterial({ color: '#02050e' }), 264, 11.65, 797)
  const rim = mesh(parent, new TorusGeometry(17.5, 1.65, 6, 25), lamp('#50bfff'), 264, 12.1, 797)
  rim.rotation.x = Math.PI / 2
  for (const x of [-7, 0, 7]) for (const z of [-6, 2, 10]) {
    disk(parent, 1.34, new MeshBasicMaterial({ color: '#307897' }), 264 + x, 11.8, 796 + z)
  }
  const drawRaceDisplay = makeRaceDisplay(parent)
  const plunger = makePlunger(parent, steel, dark)
  const arrows = makeShotArrows(loops)
  const ballMaterial = new MeshPhysicalMaterial({ color: '#eaf5ff', metalness: .97, roughness: .14, clearcoat: .57 })
  const ballGeometry = new SphereGeometry(9.3, 20, 14)
  const balls = Array.from({ length: 3 }, () => {
    const ball = mesh(parent, ballGeometry, ballMaterial)
    ball.visible = false
    const shadow = flatPlane(parent, 32, 29, new MeshBasicMaterial({
      color: '#010b25', map: soft, transparent: true, opacity: .89, depthWrite: false,
    }), 0, 8.3, 0)
    const wake = Array.from({ length: 7 }, (_, index) => {
      const trail = lightOnDeck(parent, soft, 18 - index, 0, 0, '#9deaff', 0)
      trail.position.y = 8.37 + index * .001
      trail.visible = false
      return trail
    })
    const pool = lightOnDeck(parent, soft, 86, 0, 0, '#cfa1ff')
    pool.position.y = 8.18
    pool.visible = false
    return { ball, shadow, wake, pool, history: [], lastTrail: -Infinity, tracked: null }
  })
  return { cabinetLight, deck, lanes, loops, vortex: vortex.uniforms, rimLight, bumpers, popBumpers, jackpot, targets, slings, flippers, plunger, arrows, balls, drawRaceDisplay }
}
