import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, PointsMaterial, Vector3,
} from 'three'
import { createPineGeometry } from './winter-pine.js'
import { snowNoise } from './snow-rider-engine.js'

const frozen = new Color('#0b496a')
const packed = new Color('#779eb5')
const powder = new Color('#c3e1ef')
const ice = new Color('#a6d9f4')
const tint = new Color()

function bankDistance(x, z) {
  return Math.hypot(Math.max(-32 - x, x - 594, 0), Math.max(-65 - z, z - 847, 0))
}

function snowHeight(x, z) {
  const ramp = Math.min(1, bankDistance(x, z) / 210)
  const ripples = Math.sin(z / 53 + x / 43) * 7 + Math.sin(x / 31 - z / 48) * 9
  return -72 + ramp * (33 + ripples)
}

function snowBasin(scene) {
  const columns = 34, rows = 40
  const vertices = new Float32Array(columns * rows * 3)
  const colors = new Float32Array(vertices.length)
  const indices = []
  for (let row = 0; row < rows; row += 1) {
    const z = -348 + row * 38
    for (let column = 0; column < columns; column += 1) {
      const x = -355 + column * 39, index = row * columns + column
      const slope = Math.min(1, bankDistance(x, z) / 150)
      vertices.set([x, snowHeight(x, z), z], index * 3)
      tint.copy(frozen).lerp(packed, slope).lerp(powder, slope * snowNoise(index + 395) * .63)
      tint.toArray(colors, index * 3)
      if (row && column) {
        indices.push(index - columns - 1, index - 1, index - columns, index - columns, index - 1, index)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, metalness: .12, roughness: .63 })
  const ground = new Mesh(geometry, material)
  ground.receiveShadow = true
  scene.add(ground)
  return ground
}

function mountainRidges(scene) {
  const rock = new MeshStandardMaterial({ color: '#457188', flatShading: true, roughness: .84 })
  const snow = new MeshStandardMaterial({ color: '#c4e3f0', flatShading: true, roughness: .72 })
  // The snow caps follow the same two overlapping cones as the Frostfjäll ski courses.
  const peaks = [
    [-112, -77, 95, 160, .7], [669, -67, 96, 142, -.6],
    [-166, 94, 91, 108, .9], [717, 101, 109, 119, -.5],
    [-160, 462, 82, 91, .3], [701, 420, 73, 102, .65],
    [-79, 615, 36, 68, 1.1], [650, 645, 42, 70, .3],
  ]
  for (const [x, z, width, height, turn] of peaks) {
    const bottom = snowHeight(x, z)
    const peak = new Mesh(new ConeGeometry(width, height, 5), rock)
    peak.position.set(x, bottom + height / 2, z)
    peak.rotation.y = turn
    peak.castShadow = true
    const cap = new Mesh(new ConeGeometry(width * .43, height * .44, 5), snow)
    cap.position.set(x, bottom + height * .79 + 1, z)
    cap.rotation.y = turn
    cap.castShadow = true
    scene.add(peak, cap)
  }
}

function frostedForest(scene) {
  const pine = createPineGeometry()
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .84, metalness: .05 })
  const forest = new InstancedMesh(pine, material, 56)
  const model = new Matrix4(), scale = new Vector3()
  const heroTrees = [
    [-45, 99, 17], [-73, 166, 22], [-50, 263, 21], [-69, 313, 15], [-66, 514, 28],
    [607, 69, 19], [604, 163, 16], [628, 270, 24], [613, 364, 16], [633, 551, 23], [609, 644, 17],
  ]
  for (let index = 0; index < forest.count; index += 1) {
    const side = index % 2 === 0
    const [x, z, size] = heroTrees[index] ?? [
      (side ? -106 : 666) + (side ? -1 : 1) * snowNoise(index * 9 + 12) * 148,
      -195 + snowNoise(index * 11 + 421) * 1125, 10 + snowNoise(index * 3 + 50) * 17,
    ]
    model.makeRotationY(snowNoise(index * 37 + 3) * Math.PI * 2).scale(scale.setScalar(size))
    model.setPosition(x, snowHeight(x, z) + 2.5, z)
    forest.setMatrixAt(index, model)
  }
  forest.castShadow = true
  forest.receiveShadow = true
  scene.add(forest)
}

function frozenRocks(scene) {
  const geometry = new IcosahedronGeometry(1, 0)
  const rocks = new InstancedMesh(geometry, new MeshStandardMaterial({ color: '#6ca6c0', roughness: .62, metalness: .3, flatShading: true }), 26)
  const model = new Matrix4(), scale = new Vector3()
  for (let index = 0; index < rocks.count; index += 1) {
    const left = index % 2 === 0
    const x = (left ? -31 : 592) + (left ? -1 : 1) * snowNoise(index * 21 + 5) * 52
    const z = -16 + snowNoise(index * 15 + 3) * 810
    const width = 8 + snowNoise(index * 43 + 22) * 20, height = width * .8
    model.makeRotationY(snowNoise(index) * Math.PI * 2).scale(scale.set(width, height, width))
    model.setPosition(x, snowHeight(x, z) + height * .42, z)
    rocks.setMatrixAt(index, model)
    rocks.setColorAt(index, tint.copy(packed).lerp(ice, snowNoise(index * 91 + 6)))
  }
  rocks.castShadow = true
  scene.add(rocks)
}

function skiLights(scene) {
  const frames = new MeshStandardMaterial({ color: '#254665', metalness: .65, roughness: .4 })
  const glow = new MeshBasicMaterial({ color: '#fff3ce', toneMapped: false })
  const pole = new CylinderGeometry(2.2, 4.7, 94, 7)
  const fixture = new BoxGeometry(16, 5.2, 14)
  const lens = new BoxGeometry(12, 1.2, 10)
  for (const [x, z] of [[-26, 35], [586, 35], [-34, 431], [595, 423], [-25, 731], [589, 771]]) {
    const ground = snowHeight(x, z)
    const mast = new Mesh(pole, frames)
    mast.position.set(x, ground + 47, z)
    mast.castShadow = true
    scene.add(mast)
    for (const offset of [-6.5, 6.5]) {
      const head = new Mesh(fixture, frames)
      const lamp = new Mesh(lens, glow)
      head.position.set(x - offset * .28, ground + 96, z + offset)
      lamp.position.set(x - offset * .28, ground + 93, z + offset)
      scene.add(head, lamp)
    }
  }
}

export function buildFrostfjallArena(scene) {
  const ground = snowBasin(scene)
  mountainRidges(scene)
  frostedForest(scene)
  frozenRocks(scene)
  skiLights(scene)
  const flakes = new Float32Array(126 * 3)
  for (let index = 0; index < flakes.length / 3; index += 1) {
    const axis = (index % 2 === 0 ? -1 : 1) * (327 + snowNoise(index * 5 + 11) * 154)
    flakes.set([280 + axis, -49 + snowNoise(index * 17 + 27) * 182, -148 + snowNoise(index * 11 + 801) * 1057], index * 3)
  }
  const snow = new Points(new BufferGeometry(), new PointsMaterial({ size: 2.75, color: '#dff6ff', opacity: .73, transparent: true, depthWrite: false }))
  snow.geometry.setAttribute('position', new BufferAttribute(flakes, 3))
  scene.add(snow)
  return { ground, snow }
}
