import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_JACKPOT, PINBALL_RAILS, PINBALL_SLINGS, PINBALL_TARGETS, PINBALL_WIDTH } from './pinball-engine.js'

export const PINBALL_CABINET_LIMITS = { left: -21, right: 581, far: -29, near: 833, top: 37, bottom: -59 }

const metal = (color, roughness = .24) => new MeshStandardMaterial({ color, metalness: .88, roughness })
const enamel = (color, roughness = .31) => new MeshPhysicalMaterial({ color, metalness: .28, roughness, clearcoat: .65, clearcoatRoughness: .18 })
const lamp = color => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .85, roughness: .29 })
const point = (x, y, z) => new Vector3(x, y, z)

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

function makeDeck(parent, texture, chrome, gold, dark) {
  const outline = [[-15, -12], [0, -23], [560, -23], [575, -12], [575, 800], [557, 828], [3, 828], [-15, 800]]
  const hull = polygon(outline)
  solid(parent, hull, 48, 4.5, dark, 0, -5, 0)
  solid(parent, hull, 10, 3.6, dark, 0, 3, 0)
  const seal = new MeshStandardMaterial({ color: '#80bdde', metalness: .64, roughness: .4, emissive: '#307bb1', emissiveIntensity: .12 })
  tube(parent, [...outline, outline[0]].map(([x, z]) => point(x, 6, z)), 3.5, seal, 72)
  const felt = box(parent, 567, 5, 818, enamel('#102b4c'), 280, 5, 405)
  felt.receiveShadow = true
  const material = new MeshPhysicalMaterial({
    map: texture, color: '#a5d8ff', emissiveMap: texture, emissive: '#b3e4ff', emissiveIntensity: .35,
    metalness: .05, roughness: .47, clearcoat: .35, clearcoatRoughness: .32,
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
  box(parent, 558, 27, 4, enamel('#153753'), 280, -19, 827)
  box(parent, 548, 3, 2.4, gold, 280, -8, 830)
  const apron = new MeshBasicMaterial({
    map: lettering([['SIMKOLL', .71, '#eaf4fc']]), transparent: true, depthWrite: false, toneMapped: false,
  })
  mesh(parent, new PlaneGeometry(208, 22), apron, 280, -21, 830.5)
  for (const x of [68, 490]) {
    const trim = box(parent, 82, 2.3, 1, gold, x, -18, 831)
    trim.rotation.z = .1
  }
  for (const x of [6, 554]) {
    screw(parent, chrome, x, 9.5, 805, 5.3)
    screw(parent, chrome, x, 9.5, 1, 5.3)
  }
  return light
}

function makeBumper(parent, bumper, index, chrome, gold, dark, soft) {
  const { x, y: z, radius } = bumper
  const hues = ['#fa4365', '#ffc846', '#64cbff']
  const glow = lightOnDeck(parent, soft, radius * 1.48, x, z, hues[index], .33)
  glow.position.y = 8.3
  const base = cylinder(parent, radius, 7, dark, x, 11, z)
  base.castShadow = true
  cylinder(parent, radius, 5, chrome, x, 15, z)
  const band = lamp(hues[index])
  cylinder(parent, radius - 1, 3.5, band, x, 19.7, z)
  cylinder(parent, radius - 2.8, 2.4, gold, x, 22.8, z)
  const cap = cylinder(parent, radius - 5, 6, enamel(hues[index]), x, 26, z, radius - 2.8)
  cap.castShadow = true
  cylinder(parent, radius - 10, 1.3, enamel('#f8dfc7'), x, 29.5, z, radius - 9.5)
  cylinder(parent, radius - 11.6, 1.2, enamel(hues[index]), x, 30.3, z)
  screw(parent, chrome, x - 1, 30, z - radius * .44, 3.1)
  sign(parent, [[bumper.label === 'VÄNDNING' ? 'VÄND' : bumper.label, .62]], radius * 1.83, 16, x, 31.25, z + 4)
  return { band, glow, baseColor: new Color(hues[index]) }
}

function makeJackpot(parent, chrome, blue, soft) {
  const { x, y: z, radius } = PINBALL_JACKPOT
  const glow = lightOnDeck(parent, soft, 60, x, z, '#43dfff', .72)
  glow.position.y = 8.4
  cylinder(parent, radius + 1.2, 4, chrome, x, 10.1, z, radius + 2.1, 32)
  cylinder(parent, radius - 4, 2, enamel('#07516d'), x, 12.6, z)
  const ring = lamp('#36dfed')
  const lip = mesh(parent, new TorusGeometry(radius - 1.4, 2.5, 8, 32), ring, x, 15.6, z)
  lip.rotation.x = Math.PI / 2
  const frost = new MeshPhysicalMaterial({
    color: '#80dbfc', roughness: .31, metalness: .26, clearcoat: .63, flatShading: true,
    emissive: '#148dbc', emissiveIntensity: .44,
  })
  for (let index = 0; index < 11; index += 1) {
    const angle = Math.PI * (.95 + index * .106)
    const height = 13 + Math.sin(Math.PI * index / 10) * 31 + (index % 3) * 4
    const rock = mesh(parent, new CylinderGeometry(1.7, 7.4 + (index % 2) * 2, height, 5), index % 4 === 2 ? blue : frost,
      x + Math.cos(angle) * (radius - 5), 10 + height / 2, z + Math.sin(angle) * (radius - 5))
    rock.rotation.set(-.22 + index * .035, index, .25 * Math.sin(index))
    rock.castShadow = true
  }
  sign(parent, [['ISVAK', .48], ['JACKPOT', .25, '#ffd67b']], 75, 35, x, 13, z + 38, { fill: '#071a37', border: '#59b8c5' })
  return { ring, glow }
}

function makeTargets(parent, gold, dark, soft) {
  const print = (text, color) => lettering([[text, .7]], { color })
  return PINBALL_TARGETS.map(target => {
    const anchor = new Group()
    anchor.position.set(target.x, 8, target.y)
    anchor.rotation.y = -Math.atan2(target.slope, 44)
    parent.add(anchor)
    const base = cylinder(anchor, 1, 4.5, dark, 0, 1.9, 0, 1, 28)
    base.scale.set(29, 1, 14)
    const bezel = cylinder(anchor, 1, 3.1, gold, 0, 4.3, 0, 1, 28)
    bezel.scale.set(26.5, 1, 12.7)
    const bulb = lamp('#368bc6')
    const insert = cylinder(anchor, 1, 2.2, bulb, 0, 6.05, 0, 1, 28)
    insert.scale.set(23.6, 1, 10.4)
    const label = flatPlane(anchor, 48, 17.8, new MeshBasicMaterial({
      map: print(target.label, '#f2fbff'), transparent: true, depthWrite: false, toneMapped: false,
    }), 0, 7.4, .4)
    return { bulb, label, glow: lightOnDeck(parent, soft, 42, target.x, target.y, '#ffc55f', 0) }
  })
}

function orbitLane(parent, path, direction, chrome, gold, glass, soft, label) {
  const led = lamp('#35d7fb')
  const laneEdge = path.map(([x, z], index) => point(x + direction * 4, 17 + Math.sin(Math.PI * index / (path.length - 1)) * 13, z))
  const outside = laneEdge.map(vertex => point(vertex.x + direction * 21, vertex.y + 2.5, vertex.z))
  const groove = new BufferGeometry()
  const position = [], indices = []
  for (let index = 0; index < laneEdge.length; index += 1) {
    const inner = laneEdge[index], outer = outside[index]
    position.push(inner.x, inner.y - 7, inner.z, outer.x, outer.y - 7, outer.z)
    if (index > 0) {
      const start = index * 2 - 2
      indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3)
    }
  }
  groove.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  groove.setIndex(direction < 0 ? indices : indices.reverse())
  groove.computeVertexNormals()
  mesh(parent, groove, glass)
  tube(parent, laneEdge, 2.9, chrome)
  tube(parent, outside, 2.2, chrome)
  const glowPipe = tube(parent, laneEdge.map(vertex => point(vertex.x + direction * 10, 9.5, vertex.z)), 3.1, led)
  tube(parent, laneEdge.map(vertex => point(vertex.x + direction * 10, vertex.y - 5.8, vertex.z)), 8.3, glass, 42, 10)
  for (let index = 0; index < laneEdge.length; index += 2) {
    for (const vertex of [laneEdge[index], outside[index]]) {
      cylinder(parent, 1.7, vertex.y - 7, gold, vertex.x, (vertex.y + 7) / 2, vertex.z, 1.7, 8)
      cylinder(parent, 3.4, 2.7, chrome, vertex.x, 9.4, vertex.z, 3.4, 10)
    }
  }
  const signTarget = path[0]
  sign(parent, label, 98, 36, signTarget[0] + direction * 7, 10, signTarget[1] + 28,
    { fill: '#071c36', border: '#6dbfe7' })
  const runner = lightOnDeck(parent, soft, 38, signTarget[0], signTarget[1], '#68eafa', .9)
  runner.position.y = 8.6
  return { led, runner, curve: glowPipe.curve }
}

function makeRails(parent, chrome, gold, blue, soft) {
  const guard = new MeshPhysicalMaterial({ color: '#52bded', transparent: true, opacity: .46, roughness: .21, metalness: .31, clearcoat: .7, depthWrite: false })
  const light = lamp('#49c9ee')
  for (const index of [0, 1, 2, 3, 6]) {
    const path = PINBALL_RAILS[index]
    tube(parent, path.map(([x, z]) => point(x, 12, z)), index === 0 ? 6.7 : 4.8, blue)
    const points = path.map(([x, z]) => point(x, index < 2 ? 19 : 15, z))
    tube(parent, points, index === 0 ? 3.8 : 2.8, chrome)
    if (index < 2) tube(parent, path.map(([x, z]) => point(x, 21, z)), 1.35, light)
  }
  for (const [x, z] of [[11, 121], [20, 241], [16, 402], [16, 538], [24, 658], [520, 67], [547, 170],
    [549, 272], [549, 400], [548, 532], [547, 660], [472, 25], [76, 62]]) {
    const base = cylinder(parent, 5.2, 4.7, chrome, x, 10, z)
    base.castShadow = true
    cylinder(parent, 3.5, 11, gold, x, 17, z, 3.7, 9)
    cylinder(parent, 4.7, 8.1, lamp('#ffd38e'), x, 26.1, z, 4.8, 11)
    cylinder(parent, 4.8, 1.5, chrome, x, 31, z, 4.5, 11)
  }
  return [
    orbitLane(parent, PINBALL_RAILS[4], -1, chrome, gold, guard, soft, [['AURORA', .31], ['MULTIBALL', .36, '#ffd868']]),
    orbitLane(parent, PINBALL_RAILS[5], 1, chrome, gold, guard, soft, [['FJÄLLRUSH', .51]]),
  ]
}

function makeSling(parent, vertices, index, chrome, gold, blue) {
  const shape = polygon(vertices)
  const plate = solid(parent, shape, 8, 1.65, chrome, 0, 19.3, 0)
  plate.castShadow = true
  solid(parent, shape, 1.3, .7, blue, 0, 21.3, 0)
  tube(parent, vertices.map(([x, z]) => point(x, 22, z)), 1.5, gold, 22)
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
  for (const [x, z] of vertices.slice(0, 3)) screw(parent, chrome, x, 22.3, z, 3.2)
}

function makeFlipper(parent, chrome, gold) {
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
  solid(group, shape, 11, 1.25, gold, 0, 0, 0).castShadow = true
  const highlight = new MeshBasicMaterial({ color: '#fff0bd', toneMapped: false })
  tube(group, [point(12, 1.6, -7.4), point(52, 1.6, -5.7), point(77, 1.55, -4.7)], .85, highlight, 12, 6)
  screw(group, chrome, 1, 1.3, 0, 5.4)
  return group
}

function makePlunger(parent, gold, chrome, dark) {
  box(parent, 35, 3, 135, dark, 518, 9.8, 737)
  box(parent, 26, 2.4, 125, metal('#1b4661', .4), 518, 12.3, 737)
  const springPath = Array.from({ length: 68 }, (_, index) => {
    const angle = index * Math.PI * 14 / 67
    return point(Math.cos(angle) * 5, Math.sin(angle) * 5, index * .58)
  })
  const spring = tube(parent, springPath, 1.05, chrome, 85, 6).pipe
  spring.position.set(518, 18, 764)
  const handle = cylinder(parent, 9.5, 19, gold, 518, 17, 809, 9.5, 22)
  handle.rotation.x = Math.PI / 2
  const tip = cylinder(parent, 8.5, 4, chrome, 518, 17, 798)
  tip.rotation.x = Math.PI / 2
  return { spring, handle, tip }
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
  const materials = ['#4ce3ff', '#ffcb6b'].map(color => new MeshBasicMaterial({
    color, map, transparent: true, toneMapped: false, depthWrite: false,
  }))
  for (const x of [72, 462]) for (let count = 0; count < 3; count += 1) {
    const z = 452 + count * 29
    flatPlane(parent, 35, 31, materials[count === 0 ? 1 : 0], x, 8.18, z)
  }
  return materials[0]
}

export function buildPinballCabinet(parent, printTexture) {
  const chrome = metal('#bdd9e7', .22), brass = metal('#ffb233', .26)
  const dark = new MeshPhysicalMaterial({ color: '#06203a', metalness: .55, roughness: .34, clearcoat: .8 })
  const navy = enamel('#134a81'), soft = radialTexture()
  const deck = makeDeck(parent, printTexture, chrome, brass, dark)
  const lanes = makeRails(parent, chrome, brass, navy, soft)
  const bumpers = PINBALL_BUMPERS.map((bumper, index) => makeBumper(parent, bumper, index, chrome, brass, dark, soft))
  const jackpot = makeJackpot(parent, chrome, navy, soft)
  const targets = makeTargets(parent, brass, dark, soft)
  PINBALL_SLINGS.forEach((sling, index) => makeSling(parent, sling, index, chrome, brass, navy))
  const flippers = [makeFlipper(parent, chrome, brass), makeFlipper(parent, chrome, brass)]
  cylinder(parent, 20.25, 3.7, chrome, 264, 9.5, 797)
  disk(parent, 17, new MeshBasicMaterial({ color: '#02050e' }), 264, 11.65, 797)
  const rim = mesh(parent, new TorusGeometry(17.5, 1.5, 6, 25), metal('#4d8bac'), 264, 12.1, 797)
  rim.rotation.x = Math.PI / 2
  for (const x of [-7, 0, 7]) for (const z of [-6, 2, 10]) {
    disk(parent, 1.34, new MeshBasicMaterial({ color: '#274661' }), 264 + x, 11.8, 796 + z)
  }
  sign(parent, [['FINALHEAT', .61, '#dff8ff']], 136, 23, 264, 8.1, 682, { fill: '#082037', border: '#c2a159' })
  const plunger = makePlunger(parent, brass, chrome, dark)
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
    return { ball, shadow, wake, pool, history: [], tracked: null }
  })
  return { deck, lanes, bumpers, jackpot, targets, flippers, plunger, arrows, balls }
}
