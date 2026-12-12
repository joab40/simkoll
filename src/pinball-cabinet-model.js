import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  DodecahedronGeometry, DoubleSide, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_RAILS, PINBALL_SLINGS, PINBALL_TARGETS, PINBALL_WIDTH } from './pinball-engine.js'
import { paintRaceDisplay, PINBALL_BUMPER_LIGHTS, PINBALL_RAMPS } from './pinball-playfield.js'

const point = (x, y, z) => new Vector3(x, y, z)
const cabinetOutline = [[-16, -12], [0, -23], [560, -23], [576, -12], [576, 799], [554, 829], [6, 829], [-16, 799]]
export const PINBALL_CAMERA_POINTS = [
  ...cabinetOutline.flatMap(([x, z]) => [point(x, 22, z), point(x, -94, z)]),
  point(264, 75, 58), point(68, 131, 175), point(457, 131, 174),
  point(13, -88, 838), point(545, -88, 838),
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

function makeCabinetShell(parent, steel, dark, soft) {
  const hull = polygon(cabinetOutline)
  solid(parent, hull, 70, 5, dark, 0, -9, 0)
  solid(parent, hull, 11, 4, enamel('#080f1c', .34), 0, 2, 0)
  const light = new MeshBasicMaterial({ color: '#7deeff', toneMapped: false })
  const violet = new MeshBasicMaterial({ color: '#a18cff', toneMapped: false })
  const edge = [...cabinetOutline, cabinetOutline[0]]
  const trace = edge.map(([x, z]) => point(x, 8.6, z))
  tube(parent, trace, 4.4, steel, 104)
  tube(parent, trace.map(({ x, z }) => point(x, 11.6, z)), .95, light, 104)

  const livery = canvasTexture(640, 96, (ctx, w, h) => {
    const paint = ctx.createLinearGradient(0, 0, 0, h)
    paint.addColorStop(0, '#202d47')
    paint.addColorStop(.44, '#0f1422')
    paint.addColorStop(1, '#090b14')
    ctx.fillStyle = paint
    ctx.fillRect(0, 0, w, h)
    ctx.lineWidth = 1.5
    for (let x = -30; x < w; x += 8) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 33, h)
      ctx.strokeStyle = '#7a97cb1c'
      ctx.stroke()
    }
    const accent = ctx.createLinearGradient(0, 0, w, 0)
    accent.addColorStop(0, '#5e3fc9')
    accent.addColorStop(.48, '#2b52a7')
    accent.addColorStop(1, '#37bbd1')
    ctx.beginPath()
    ctx.moveTo(0, 65)
    ctx.lineTo(195, 65)
    ctx.lineTo(232, 44)
    ctx.lineTo(w, 44)
    ctx.strokeStyle = accent
    ctx.lineWidth = 6
    ctx.stroke()
  })
  const sidePanel = new MeshPhysicalMaterial({ map: livery, roughness: .48, metalness: .17, clearcoat: .55 })
  for (const side of [-1, 1]) {
    const x = 280 + side * 301.25
    mesh(parent, new PlaneGeometry(794, 56), sidePanel, x, -43, 398).rotation.y = side * Math.PI / 2
    for (const [front, back] of [[748, 520], [485, 236], [200, 46]]) {
      tube(parent, [point(x, -18, front), point(x, -18, back)], 1.6, side === -1 ? light : violet, 4, 6)
    }
  }

  roundedBox(parent, 554, 63, 14, 5, enamel('#0c1528', .28), 280, -40, 829)
  roundedBox(parent, 540, 17, 14, 5, steel, 280, 2, 821)
  roundedBox(parent, 468, 2.5, 2.4, 1, light, 280, -8, 837)
  const wordmark = new MeshBasicMaterial({ map: lettering([['SIMKOLL', .57, '#d7e9ff']]),
    transparent: true, toneMapped: false, depthWrite: false })
  mesh(parent, new PlaneGeometry(173, 25), wordmark, 280, -38, 836.5)
  for (const side of [-1, 1]) {
    const x = 280 + side * 185
    roundedBox(parent, 105, 3.2, 2.4, 1.1, side === -1 ? light : violet, x, -40, 837)
    const glow = new MeshBasicMaterial({ map: soft, color: side === -1 ? '#38c8ff' : '#985dff',
      blending: AdditiveBlending, opacity: .32, transparent: true, depthWrite: false, toneMapped: false })
    mesh(parent, new PlaneGeometry(176, 22), glow, x, -39, 839)
    roundedBox(parent, 43, 68, 34, 8, steel, 280 + side * 263, -34, 813)
  }
  const ground = flatPlane(parent, 740, 1000, new MeshBasicMaterial({
    map: soft, color: '#010510', opacity: .92, transparent: true, depthWrite: false,
  }), 280, -89, 422)
  ground.renderOrder = -1
  return light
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
  for (const x of [6, 554]) {
    screw(parent, chrome, x, 9.5, 805, 5.3)
    screw(parent, chrome, x, 9.5, 1, 5.3)
  }
  return light
}

function makeBumper(parent, bumper, color, steel, dark, soft) {
  const { x, y: z, radius } = bumper
  const glow = lightOnDeck(parent, soft, radius * 1.8, x, z, color, .36)
  glow.position.y = 8.3
  const base = cylinder(parent, radius, 7, dark, x, 11, z)
  base.castShadow = true
  cylinder(parent, radius - .5, 5, steel, x, 15.6, z)
  cylinder(parent, radius - 7, 17, dark, x, 24, z, radius - 4, 36)
  const band = lamp(color)
  const head = new Group()
  head.position.set(x, 0, z)
  parent.add(head)
  const lens = new MeshPhysicalMaterial({ color: '#18385e', metalness: .34, roughness: .19,
    clearcoat: .94, clearcoatRoughness: .13, emissive: color, emissiveIntensity: .12 })
  const corona = mesh(head, new TorusGeometry(radius - 2.9, 2.5, 8, 40), band, 0, 27, 0)
  corona.rotation.x = Math.PI / 2
  mesh(head, new LatheGeometry([
    [0, 0], [radius - 4.5, 0], [radius - 3.9, 3], [radius - 7, 9.5],
    [radius - 11, 13.7], [radius - 14, 15.5], [0, 15.5],
  ].map(([r, h]) => new Vector2(r, h)), 40), lens, 0, 27, 0)
  const inner = mesh(head, new TorusGeometry(radius - 13.6, 1.2, 6, 36), band, 0, 41.5, 0)
  inner.rotation.x = Math.PI / 2
  for (let index = 0; index < 3; index += 1) {
    const angle = index * Math.PI * 2 / 3 + .2
    const tab = roundedBox(head, 11, 4.2, 5.2, 1.4, steel,
      Math.sin(angle) * (radius - 3), 29.7, Math.cos(angle) * (radius - 3))
    tab.rotation.y = angle
  }
  sign(head, [[bumper.label === 'VÄNDNING' ? 'VÄND' : bumper.label, .63]], radius * 1.85, 17, 0, 42.8, 0)
  return { band, glow, head, lens, baseColor: new Color(color) }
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
        float shade = 0.23 + 0.30 * sin(uv.x * 3.14159);
        float streak = sin((uv.y - fract(flow * 0.59)) * 3.14159);
        float pulse = exp(-160.0 * streak * streak);
        float strip = pow(abs(uv.x * 2.0 - 1.0), 10.0);
        float nodes = strip * smoothstep(0.52, 0.8, 0.5 + 0.5 * sin(uv.y * 190.0));
        #ifdef BASIN
          vec2 centered = uv * 2.0 - 1.0;
          float radius = length(centered);
          p = centered * 12.0;
          shade = mix(0.14, 0.83, smoothstep(0.12, 0.99, radius));
          pulse = pow(0.5 + 0.5 * cos(radius * 28.0 - flow * 6.0), 11.0);
          strip = smoothstep(0.81, 0.99, radius);
          nodes = 0.0;
        #endif
        p.y -= flow * 4.0;
        float waves = sin(p.x + sin(p.y * 0.82)) + cos(p.y - cos(p.x * 1.27));
        float caustics = 1.0 - smoothstep(0.02, 0.26, abs(waves));
        vec3 color = vec3(0.004, 0.009, 0.031) + tint * shade * 0.34;
        color += tint * (0.34 * caustics + strip * 0.26 + nodes * 0.68 + pulse * (0.37 + 1.67 * surge));
        color += vec3(0.16, 0.28, 0.36) * pulse * surge;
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
    [-15, -33, 14, 29, 10], [1, -35, 13, 35, 9], [17, -34, 13, 24, 10],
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
  const marquee = sign(parent, [['KALLBADET', .39], ['ISVAK JACKPOT', .25, '#91eaff']], 124, 32, x, 41, z - 15,
    { fill: '#0a1429', border: '#49ace1' })
  marquee.rotation.x = -1.02
  return { ring, glow, water: water.uniforms, frost }
}

function makeTargets(parent, steel, dark, soft) {
  return PINBALL_TARGETS.map(target => {
    const anchor = new Group()
    anchor.position.set(target.x, 8, target.y)
    anchor.rotation.y = -Math.atan2(target.slope, 44)
    parent.add(anchor)
    roundedBox(anchor, 58, 4.7, 26, 2, steel, 0, 1.65, 0)
    const bulb = lamp('#388ce0')
    roundedBox(anchor, 55, 2.6, 23, 1.25, bulb, 0, 4, 0)
    roundedBox(anchor, 50, 2.6, 18, 1.25, dark, 0, 5.3, 0)
    sign(anchor, [[target.label, .71]], 50, 17.8, 0, 6.68, 0)
    return { bulb, glow: lightOnDeck(parent, soft, 44, target.x, target.y, '#91daff', 0) }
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

function orbitLane(parent, { sections, color, gate }, steel, glass, soft, label) {
  const led = lamp(color)
  const curve = new CatmullRomCurve3(sections.map(([x, z, y]) => point(x, y, z)))
  const samples = curve.getSpacedPoints(70)
  const widthAt = z => 19 - Math.max(0, z - 400) * .075
  const railHeight = y => 4 + Math.min(13, (y - 8) * .4)
  const deckEdge = side => samples.map(({ x, y, z }) => point(x + side * widthAt(z), y, z))
  const left = deckEdge(-1), right = deckEdge(1)
  const water = waterLight(color)
  const returnStart = samples.findIndex(sample => sample.z <= gate.y - 28)
  rampStrip(parent, left.slice(0, returnStart + 1), right.slice(0, returnStart + 1), water.material)
  for (const [index, edge] of [left, right].entries()) {
    const upper = edge.map(({ x, y, z }) => point(x, y + railHeight(y), z))
    const entry = edge.slice(0, returnStart + 1)
    const lip = entry.map(({ x, y, z }) => point(x, y - 5, z))
    rampStrip(parent, index === 0 ? lip : entry, index === 0 ? entry : lip, steel)
    rampStrip(parent, entry, upper.slice(0, returnStart + 1), glass)
    tube(parent, edge, 1.85, led, 88, 6)
    tube(parent, upper, 2.1, steel, 88, 7).pipe.castShadow = true
    const side = index === 0 ? -1 : 1
    const runners = samples.slice(returnStart).map(({ x, y, z }) => point(x + side * 7.6, y - 1.8, z))
    tube(parent, runners, 2.55, steel, 40, 8)
  }
  for (let index = returnStart; index < samples.length - 2; index += 6) {
    const { x, y, z } = samples[index]
    const width = widthAt(z)
    const guard = [point(x - width, y + railHeight(y), z), point(x - width + 2, y + 23, z),
      point(x, y + 29, z), point(x + width - 2, y + 23, z), point(x + width, y + railHeight(y), z)]
    tube(parent, guard, 1.8, steel, 15, 6)
    box(parent, width * 2 + 1, 3, 5, steel, x, y - 2.8, z)
  }

  for (const progress of [.21, .35, .50, .64, .75, .86]) {
    const { x, y, z } = curve.getPointAt(progress)
    const width = widthAt(z)
    box(parent, width * 2 + 5.2, 4.4, 6.7, steel, x, y - 3.3, z)
    for (const side of [-1, 1]) {
      const leg = x + side * (width - 1.4)
      cylinder(parent, 3, y - 8, steel, leg, (8 + y) / 2, z, 3.5, 9)
      cylinder(parent, 6.4, 3.2, steel, leg, 9.7, z, 7.2, 12)
      cylinder(parent, 3.9, 3.8, led, leg, y - 8, z, 3.9, 9)
    }
  }

  const [approachX, approachZ] = sections[0]
  sign(parent, label, 106, 33, approachX + (approachX < 264 ? 11 : -11), 8.16, approachZ + 30,
    { fill: '#0b1329', border: color })
  const glow = lightOnDeck(parent, soft, 41, approachX, approachZ, color, .57)
  for (const progress of [.04, .10, .16]) {
    const { x, y, z } = curve.getPointAt(progress)
    tube(parent, [point(x - 9, y + .85, z + 4.8), point(x, y + .85, z - 4.8), point(x + 9, y + .85, z + 4.8)],
      1.9, led, 13, 6)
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
  return { led, color: new Color(color), water: water.uniforms, glow, liftAt, gate }
}

function makeRails(parent, steel, dark, soft) {
  const guard = new MeshPhysicalMaterial({ color: '#83baff', transparent: true, opacity: .28, side: DoubleSide,
    roughness: .18, metalness: .17, clearcoat: .83, depthWrite: false })
  const light = lamp('#3a9dce')
  for (const index of [0, 1, 2, 3, 6]) {
    const path = PINBALL_RAILS[index]
    tube(parent, path.map(([x, z]) => point(x, 12, z)), index === 0 ? 6.7 : 4.8, dark)
    const points = path.map(([x, z]) => point(x, index < 2 ? 19 : 15, z))
    tube(parent, points, index === 0 ? 3.8 : 2.8, steel)
    tube(parent, points.map(({ x, y, z }) => point(x, y + 2.8, z)), 1.05, light)
  }
  for (const [x, z] of [[11, 121], [20, 241], [16, 402], [16, 538], [24, 658], [520, 67], [547, 170],
    [549, 272], [549, 400], [548, 532], [547, 660], [472, 25], [76, 62]]) {
    cylinder(parent, 5.2, 4.7, steel, x, 10, z).castShadow = true
    cylinder(parent, 3, 10, steel, x, 16, z, 3.2, 9)
    cylinder(parent, 4.2, 4, light, x, 23, z, 4.3, 11)
  }
  const signs = [[['AURORA', .40], ['MULTIBALL', .27, '#9edcff']], [['FJÄLLRUSH', .52]]]
  return PINBALL_RAMPS.map((ramp, index) => orbitLane(parent, ramp, steel, guard, soft, signs[index]))
}

function makeSling(parent, vertices, index, steel, color) {
  const shape = polygon(vertices)
  const plate = solid(parent, shape, 8, 1.65, steel, 0, 19.3, 0)
  plate.castShadow = true
  solid(parent, shape, 1.3, .7, enamel('#15304d', .27), 0, 21.3, 0)
  const led = lamp(color)
  tube(parent, vertices.map(([x, z]) => point(x, 22, z)), 1.35, led, 22)
  const mark = canvasTexture(192, 132, (ctx, width) => {
    ctx.strokeStyle = '#dff8ff'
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
    ctx.fillStyle = '#f3fcff'
    ctx.fill()
  })
  flatPlane(parent, 48, 30, new MeshBasicMaterial({ map: mark, transparent: true, toneMapped: false, depthWrite: false }),
    index === 0 ? 99 : 427, 23.2, 591).rotation.z = index === 0 ? -.66 : .66
  for (const [x, z] of vertices.slice(0, 3)) screw(parent, steel, x, 22.3, z, 3.2)
  return { led, color: new Color(color), x: index === 0 ? 99 : 427 }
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
  solid(group, shape, 11, 2.1, steel, 0, 0, 0).castShadow = true
  solid(group, shape, 3, 1.3, enamel('#163457', .21), 0, 2.2, 0)
  const led = new MeshBasicMaterial({ color, toneMapped: false })
  tube(group, [point(11, 2.8, -8.8), point(51, 2.8, -7.2), point(77, 2.8, -5.5)], 1.85, led, 16, 8)
  tube(group, [point(15, 3, 7.7), point(51, 3, 6.4), point(78, 3, 4.8)], .93, led, 14, 6)
  screw(group, steel, 1, 3, 0, 5.4)
  return { group, led, color: new Color(color) }
}

function makePlunger(parent, steel, dark) {
  roundedBox(parent, 34, 3, 137, 1.4, dark, 518, 9.2, 737)
  const light = new MeshBasicMaterial({ color: '#76e5ff', toneMapped: false })
  const housing = enamel('#233b54', .26)
  roundedBox(parent, 21, 12, 51, 3.4, housing, 518, 15, 783)
  for (const x of [506.5, 529.5]) {
    roundedBox(parent, 1.8, 2.2, 88, .8, steel, x, 11.6, 747)
  }
  const meter = roundedBox(parent, 2.9, 2.3, 86, .8, light, 529.2, 12.8, 748)
  meter.visible = false
  const handle = cylinder(parent, 9, 14, steel, 518, 17, 809, 9, 22)
  handle.rotation.x = Math.PI / 2
  const tip = cylinder(parent, 7.6, 3.6, light, 518, 17, 798)
  tip.rotation.x = Math.PI / 2
  return { meter, handle, tip }
}

function makeShotArrows(parent) {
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
  const materials = ['#70e1ff', '#9c98ff'].map(color => new MeshBasicMaterial({
    color, map, transparent: true, toneMapped: false, depthWrite: false,
  }))
  for (const x of [162, 366]) for (let count = 0; count < 2; count += 1) {
    flatPlane(parent, 28, 27, materials[count === 0 ? 1 : 0], x, 8.18, 535 + count * 26)
  }
  return materials[0]
}

function makeRaceDisplay(parent) {
  const texture = canvasTexture(424, 96, ctx => paintRaceDisplay(ctx, 'aurora', 0))
  const panel = new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false })
  flatPlane(parent, 201, 49, panel, 264, 8.19, 651)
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
  const dark = new MeshPhysicalMaterial({ color: '#0b1425', metalness: .43, roughness: .38, clearcoat: .68 })
  const soft = radialTexture()
  const colors = PINBALL_RAMPS.map(ramp => ramp.color)
  const cabinetLight = makeCabinetShell(parent, steel, dark, soft)
  const deck = makeDeck(parent, printTexture, steel)
  const lanes = makeRails(parent, steel, dark, soft)
  const bumpers = PINBALL_BUMPERS.map((bumper, index) => makeBumper(parent, bumper, PINBALL_BUMPER_LIGHTS[index], steel, dark, soft))
  const jackpot = makeJackpot(parent, steel, soft)
  const targets = makeTargets(parent, steel, dark, soft)
  const slings = PINBALL_SLINGS.map((sling, index) => makeSling(parent, sling, index, steel, colors[index]))
  const flippers = colors.map(color => makeFlipper(parent, steel, color))
  cylinder(parent, 20.25, 3.7, steel, 264, 9.5, 797)
  disk(parent, 17, new MeshBasicMaterial({ color: '#02050e' }), 264, 11.65, 797)
  const rim = mesh(parent, new TorusGeometry(17.5, 1.65, 6, 25), lamp('#50bfff'), 264, 12.1, 797)
  rim.rotation.x = Math.PI / 2
  for (const x of [-7, 0, 7]) for (const z of [-6, 2, 10]) {
    disk(parent, 1.34, new MeshBasicMaterial({ color: '#307897' }), 264 + x, 11.8, 796 + z)
  }
  const drawRaceDisplay = makeRaceDisplay(parent)
  const plunger = makePlunger(parent, steel, dark)
  const arrows = makeShotArrows(parent)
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
  return { cabinetLight, deck, lanes, bumpers, jackpot, targets, slings, flippers, plunger, arrows, balls, drawRaceDisplay }
}
