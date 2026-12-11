import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, Color, DirectionalLight, EquirectangularReflectionMapping, HemisphereLight,
  Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, PointLight, RingGeometry, Scene, SRGBColorSpace, TextureLoader,
  Vector3, WebGLRenderer,
} from 'three'
import { createPinballRenderer, formatPinballScore, PINBALL_ART } from './pinball-art.js'
import { buildPinballCabinet, PINBALL_CABINET_LIMITS } from './pinball-cabinet-model.js'
import { buildFrostfjallArena } from './pinball-frostfjall.js'
import { PINBALL_BUMPERS, pinballCharge, pinballFlipperTip, pinballMode, pinballMultiplier } from './pinball-engine.js'

const colors = {
  aurora: new Color('#58ddff'),
  multiball: new Color('#b8adff'),
  midnight: new Color('#ffcf7e'),
  diamond: new Color('#d9a1ff'),
}
const gold = new Color('#ffc251')
const blue = new Color('#1c5fa6')
const ivory = new Color('#daefff')
const sky = new Color('#b9deff')
const ice = new Color('#52dfff')
const frost = new Color('#f2faff')
const blueHour = new Color('#5681bc')
const sunlight = new Color('#c0834a')
const violet = new Color('#31417f')
const dramatic = new Set(['combo', 'multiball', 'diamond', 'midnight', 'tilt', 'nudge'])
const bigHits = new Set(['combo', 'jackpot', 'orbit', 'multiball', 'diamond', 'midnight'])

function studioEnvironment(renderer) {
  const lights = document.createElement('canvas')
  lights.width = 768
  lights.height = 384
  const ctx = lights.getContext('2d')
  const room = ctx.createLinearGradient(0, 0, 0, lights.height)
  room.addColorStop(0, '#142438')
  room.addColorStop(.38, '#0f2c4b')
  room.addColorStop(.52, '#1b2533')
  room.addColorStop(.67, '#07090e')
  room.addColorStop(1, '#17213c')
  ctx.fillStyle = room
  ctx.fillRect(0, 0, 768, 384)
  for (const [x, y, w, h, light] of [
    [107, 92, 113, 44, '#fbf7f0'], [385, 83, 177, 24, '#f4fcff'], [589, 115, 47, 105, '#83e7ff'],
    [265, 126, 28, 94, '#ffc76d'], [731, 97, 36, 71, '#c6e4ff'], [113, 255, 91, 13, '#64a1dc'],
  ]) {
    ctx.shadowColor = light
    ctx.shadowBlur = 17
    ctx.fillStyle = light
    ctx.fillRect(x, y, w, h)
  }
  const texture = new CanvasTexture(lights)
  texture.colorSpace = SRGBColorSpace
  texture.mapping = EquirectangularReflectionMapping
  const filter = new PMREMGenerator(renderer)
  const environment = filter.fromEquirectangular(texture)
  texture.dispose()
  filter.dispose()
  return environment
}

function fitCamera(camera, width, height, showcase = 0, sway = 0) {
  const portrait = width / height < .94
  const { left, right, far, near, top, bottom } = PINBALL_CABINET_LIMITS
  const focus = new Vector3(280, 0, 405)
  camera.aspect = width / height
  camera.position.set(280 + showcase * (235 + sway), portrait ? 1660 : 1140 - showcase * 190, portrait ? 785 : 1650 + showcase * 95)
  camera.lookAt(focus)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const point = new Vector3()
  for (const x of [left, right]) for (const z of [far, near]) {
    for (const y of [bottom, top]) {
      point.set(x, y, z).project(camera)
      minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
      minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
    }
  }
  const scale = Math.min(1.97 / (maxX - minX), 1.97 / (maxY - minY))
  const verticalScale = portrait ? Math.min(scale * 1.21, 1.97 / (maxY - minY)) : scale
  const center = new Matrix4().makeTranslation(-(minX + maxX) / 2, -(minY + maxY) / 2, 0)
  camera.projectionMatrix.premultiply(center).premultiply(new Matrix4().makeScale(scale, verticalScale, 1))
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}

function placeLight(scene) {
  const ambient = new HemisphereLight('#b9deff', '#072642', 2)
  const main = new DirectionalLight('#e4f5ff', 2.8)
  main.position.set(-260, 850, 330)
  main.target.position.set(267, 0, 365)
  main.castShadow = true
  Object.assign(main.shadow.camera, { left: -460, right: 460, top: 530, bottom: -510, near: 120, far: 1360 })
  main.shadow.mapSize.set(1024, 1024)
  main.shadow.bias = -.001
  main.shadow.normalBias = 2
  const rim = new DirectionalLight('#2fc5ff', 2.2)
  rim.position.set(680, 380, -430)
  rim.target.position.set(280, 0, 330)
  const practical = new PointLight('#ff9a3e', 52000, 380, 2)
  practical.position.set(270, 122, 102)
  const follow = new PointLight('#b0a7ff', 0, 235, 2)
  scene.add(ambient, main, main.target, rim, rim.target, practical, follow)
  return { ambient, main, rim, practical, follow }
}

function disposeScene(scene) {
  const textures = new Set(), materials = new Set(), geometries = new Set()
  scene.traverse(object => {
    if (object.geometry) geometries.add(object.geometry)
    if (object.material) materials.add(object.material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
    material.dispose()
  }
  for (const geometry of geometries) geometry.dispose()
  for (const texture of textures) texture.dispose()
}

function addWaves(scene) {
  const ring = new RingGeometry(.93, 1, 64)
  return [0, 1].map(() => {
    const wave = new Mesh(ring, new MeshBasicMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    }))
    wave.rotation.x = -Math.PI / 2
    wave.visible = false
    scene.add(wave)
    return wave
  })
}

function cabinetView(surface, canvas, gl) {
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  // The moving steel balls and flippers have small contact shadows of their own.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const scene = new Scene()
  const environment = studioEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 1.1
  const print = new TextureLoader().load(PINBALL_ART + '/pool-print.jpg')
  print.colorSpace = SRGBColorSpace
  print.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const arena = buildFrostfjallArena(scene)
  const cabinet = buildPinballCabinet(scene, print)
  const waves = addWaves(scene)
  const lights = placeLight(scene)
  const camera = new PerspectiveCamera(35, 1, 25, 3180)
  const overlay = document.createElement('canvas')
  overlay.className = 'pinball-sparks'
  const ctx = overlay.getContext('2d')
  const sample = new Vector3(), projected = new Vector3()
  const tone = new Color('#58ddff'), targetColor = new Color()
  let width = 0, height = 0, ratio = 1, mode = 'aurora', fade = 0, opening = 0, renderedOpening = -1
  let hits = [], lastHits = [], shakeAt = -Infinity
  surface.replaceChildren(canvas, overlay)

  function resize() {
    const w = Math.round(surface.clientWidth), h = Math.round(surface.clientHeight)
    if (!w || !h || (w === width && h === height)) return
    width = w
    height = h
    ratio = Math.min(window.devicePixelRatio || 1, width < 550 ? 1.5 : 1.75)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    overlay.width = Math.round(width * ratio)
    overlay.height = Math.round(height * ratio)
    fitCamera(camera, width, height, opening)
  }

  function effects(events, time) {
    hits = hits.concat(events.filter(event => event.points > 0).map(event => ({ ...event, at: time }))).slice(-16)
    lastHits = lastHits.concat(events.filter(event => event.type !== 'flip' && event.type !== 'launch')
      .map(event => ({ ...event, at: time }))).slice(-32)
    if (events.some(event => dramatic.has(event.type))) shakeAt = time
  }

  function hitGlow(type, now, x) {
    const hit = lastHits.findLast(item => item.type === type && (x == null || item.x === x))
    return hit ? Math.max(0, 1 - (now - hit.at) / 440) : 0
  }

  function drawBanners(time, motion) {
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    hits = hits.filter(event => time - event.at < 910)
    ctx.font = '800 ' + (width < 490 ? 12 : 14) + 'px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const event of hits) {
      const age = (time - event.at) / 910
      projected.set(event.x, 33, event.y).project(camera)
      const x = Math.max(39, Math.min(width - 39, (projected.x / 2 + .5) * width))
      const y = Math.max(15, (.5 - projected.y / 2) * height - (motion ? age * 29 : 7))
      const value = '+' + formatPinballScore(event.points)
      const labelWidth = ctx.measureText(value).width + 16
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.5)
      ctx.beginPath()
      ctx.roundRect(x - labelWidth / 2, y - 10, labelWidth, 20, 6)
      ctx.fillStyle = '#061329e9'
      ctx.fill()
      ctx.fillStyle = event.type === 'jackpot' ? '#ffd37f' : '#f3fcff'
      ctx.fillText(value, x, y)
    }
    ctx.globalAlpha = 1
  }

  function draw(game, time, motion, phase) {
    if (!width || !height) return
    const preview = phase === 'intro' && width / height >= .94
    const targetView = preview ? 1 : 0
    opening = motion && renderedOpening >= 0 ? opening + (targetView - opening) * .19 : targetView
    if (preview || Math.abs(opening - renderedOpening) > .004) {
      renderedOpening = opening
      fitCamera(camera, width, height, opening, motion ? Math.sin(time / 3400) * 55 : 0)
    }
    const next = pinballMode(game)
    if (mode !== next) { mode = next; fade = 1 }
    const variant = mode === 'aurora' && pinballMultiplier(game) >= 4 ? colors.multiball : colors[mode]
    tone.lerp(variant, motion ? .09 : 1)
    fade *= .9
    const midnight = mode === 'midnight', diamond = mode === 'diamond', multiball = mode === 'multiball'
    const deck = cabinet.deck
    deck.summer.value += ((midnight ? 1 : 0) - deck.summer.value) * .13
    deck.night.value += ((diamond ? 1 : 0) - deck.night.value) * .13
    if (!motion) {
      deck.summer.value = Number(midnight)
      deck.night.value = Number(diamond)
    }
    lights.ambient.intensity = 1.65 - deck.night.value * 1.11
    lights.ambient.color.copy(sky).lerp(gold, deck.summer.value * .64)
    lights.main.intensity = 2.72 - deck.night.value * 1.97
    lights.main.color.copy(ivory).lerp(gold, deck.summer.value * .62)
    lights.rim.color.copy(tone)
    lights.rim.intensity = 1.7 + pinballMultiplier(game) * .17 + fade
    lights.practical.color.copy(gold).lerp(tone, deck.night.value)
    lights.practical.intensity = diamond ? 30000 : 72000
    cabinet.arrows.color.copy(tone).lerp(ivory, Math.min(.38, pinballMultiplier(game) * .038 + fade * .24))
    arena.ground.material.color.copy(blueHour).lerp(sunlight, deck.summer.value * .82).lerp(violet, deck.night.value * .86)
    arena.snow.visible = motion && !midnight
    arena.snow.position.x = Math.sin(time / 3300) * 16
    arena.snow.position.y = Math.sin(time / 1910) * 11
    const dramaticHit = lastHits.findLast(event => bigHits.has(event.type))
    for (const [index, wave] of waves.entries()) {
      const age = dramaticHit ? (time - dramaticHit.at - index * 106) / 760 : -1
      wave.visible = motion && age >= 0 && age < 1
      if (!wave.visible) continue
      wave.position.set(dramaticHit.x, 8.49 + index * .01, dramaticHit.y)
      wave.scale.setScalar(20 + 135 * (1 - (1 - age) ** 2))
      wave.material.color.copy(tone).lerp(frost, .42)
      wave.material.opacity = (1 - age) * (.79 - index * .22)
    }

    for (const [index, bumper] of cabinet.bumpers.entries()) {
      const flash = hitGlow('ice', time, PINBALL_BUMPERS[index].x)
      const lit = Number(Boolean(game.bumperMask & (1 << index)))
      bumper.band.emissive.copy(bumper.baseColor).lerp(tone, diamond ? .72 : .17)
      bumper.band.emissiveIntensity = .37 + lit * .88 + (motion ? flash * 1.4 : 0)
      bumper.glow.material.opacity = .24 + lit * .39 + (motion ? flash * .4 : 0)
    }
    const jackpotFlash = hitGlow('jackpot', time)
    cabinet.jackpot.ring.emissive.copy(tone)
    cabinet.jackpot.ring.emissiveIntensity = .93 + (motion ? jackpotFlash : 0) + (multiball ? .7 : 0)
    cabinet.jackpot.glow.material.color.copy(tone)
    cabinet.jackpot.glow.material.opacity = .67 + (motion ? jackpotFlash * .28 : 0)
    for (const [index, target] of cabinet.targets.entries()) {
      const lit = Boolean(game.targetMask & (1 << index))
      target.bulb.color.copy(lit ? gold : blue)
      target.bulb.emissive.copy(lit ? gold : tone)
      target.bulb.emissiveIntensity = lit ? 1 : .16
      target.label.material.color.set(lit ? '#65421c' : '#ffffff')
      target.glow.material.opacity = lit ? .74 : 0
    }
    for (const [index, lane] of cabinet.lanes.entries()) {
      const hit = hitGlow('orbit', time)
      const lit = Boolean(game.orbitMask & (1 << index))
      lane.led.emissive.copy(tone)
      lane.led.emissiveIntensity = .85 + (lit ? .65 : 0) + (multiball ? .51 : 0) + (motion ? hit : 0)
      const progress = motion ? (time / (multiball ? 560 : 1440) + index * .51) % 1 : .48
      lane.curve.getPointAt(progress, sample)
      lane.runner.position.x = sample.x
      lane.runner.position.z = sample.z
      lane.runner.material.color.copy(tone)
      lane.runner.material.opacity = motion ? .52 + hit * .4 : .44
    }
    for (const [index, flipper] of game.flippers.entries()) {
      const model = cabinet.flippers[index]
      const tip = pinballFlipperTip(flipper)
      model.position.set(flipper.x, 20.5, flipper.y)
      model.rotation.y = -Math.atan2(tip.y - flipper.y, tip.x - flipper.x)
    }
    const charge = pinballCharge(game)
    cabinet.plunger.spring.position.z = 764 + charge * 11.5
    cabinet.plunger.spring.scale.z = 1 - charge * .26
    cabinet.plunger.tip.position.z = 798 + charge * 7
    cabinet.plunger.handle.position.z = 809 + charge * 7
    const first = game.balls[0]
    lights.follow.intensity = diamond && first ? 183000 : 0
    if (first) lights.follow.position.set(first.x, 96, first.y)
    const wakeColor = targetColor.copy(ice).lerp(tone, .63)
    for (const [index, model] of cabinet.balls.entries()) {
      const state = game.balls[index]
      const visible = Boolean(state && state.x > -15 && state.x < 575 && state.y < 823)
      model.ball.visible = visible
      model.shadow.visible = visible
      model.pool.visible = visible && diamond
      if (state !== model.tracked) { model.tracked = state; model.history.length = 0 }
      if (visible) {
        model.ball.position.set(state.x, state.parked ? 28 : 19, state.y)
        model.ball.rotation.x = state.angle * .65
        model.shadow.position.x = state.x + 2.1
        model.shadow.position.z = state.y + 2.9
        model.pool.position.x = state.x
        model.pool.position.z = state.y
        if (motion && !state.parked) {
          model.history.unshift([state.x, state.y])
          if (model.history.length > model.wake.length + 1) model.history.pop()
        }
      }
      for (const [trailIndex, wake] of model.wake.entries()) {
        const trail = model.history[trailIndex + 1]
        wake.visible = Boolean(visible && motion && trail && !state.parked && state.vx * state.vx + state.vy * state.vy > 46000)
        if (!wake.visible) continue
        wake.position.x = trail[0]
        wake.position.z = trail[1]
        wake.material.color.copy(wakeColor)
        wake.material.opacity = .78 - trailIndex * .1
      }
    }
    const shake = motion ? Math.max(0, 1 - (time - shakeAt) / 185) : 0
    canvas.style.transform = shake > 0 ? 'translate(' + Math.sin(time / 13) * shake * 3.2 + 'px,' + Math.cos(time / 17) * shake * 2 + 'px)' : ''
    renderer.render(scene, camera)
    drawBanners(time, motion)
  }

  return {
    resize, effects, draw,
    reset() { hits = []; lastHits = []; shakeAt = -Infinity },
    dispose() {
      disposeScene(scene)
      lights.main.shadow.dispose()
      environment.dispose()
      renderer.dispose()
      if (!gl.isContextLost()) renderer.forceContextLoss()
    },
  }
}

export function createPinballCabinet(surface) {
  let view, canvas, lost
  const useCanvas = () => {
    if (lost) canvas.removeEventListener('webglcontextlost', lost)
    view?.dispose?.()
    canvas = document.createElement('canvas')
    surface.dataset.renderer = 'flat'
    surface.replaceChildren(canvas)
    view = createPinballRenderer(canvas)
    view.resize()
  }
  try {
    canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
    if (gl) {
      view = cabinetView(surface, canvas, gl)
      surface.dataset.renderer = 'cabinet'
      lost = event => {
        event.preventDefault()
        useCanvas()
      }
      canvas.addEventListener('webglcontextlost', lost)
    } else useCanvas()
  } catch {
    useCanvas()
  }
  return {
    resize() { view.resize() },
    effects(events, time) { view.effects(events, time) },
    reset() { view.reset() },
    draw(game, time, motion, phase) { view.draw(game, time, motion, phase) },
    dispose() {
      if (lost) canvas.removeEventListener('webglcontextlost', lost)
      view.dispose?.()
      surface.replaceChildren()
    },
  }
}
