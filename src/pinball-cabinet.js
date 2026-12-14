import { buildGuardians } from './pinball-guardians.js'
import { paintWeather } from './pinball-weather.js'
import { GUARDIANS } from './pinball-engine.js'
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, Color, DirectionalLight, EquirectangularReflectionMapping, HemisphereLight,
  Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PMREMGenerator, PointLight, RingGeometry, Scene, SRGBColorSpace, TextureLoader,
  Vector3, WebGLRenderer,
} from 'three'
import { createPinballRenderer, formatPinballScore, PINBALL_PLAYFIELD_ART } from './pinball-art.js'
import { buildPinballCabinet, PINBALL_CAMERA_POINTS } from './pinball-cabinet-model.js'
import { PINBALL_BUMPERS, PINBALL_HEIGHT, PINBALL_WIDTH, doubleChance, pinballSight, rampProgress, iceJackpotLit, iceRampOpen, pinballCharge, pinballFlipperTip, pinballFrameFraction, pinballMode, pinballMultiplier } from './pinball-engine.js'
import { ORBIT_FEEDS, ICE_INDEX, PINBALL_POP_BUMPERS } from './pinball-loops.js'
import { samplePinballBall } from './pinball-playfield.js'

const colors = {
  aurora: new Color('#62ebff'),
  multiball: new Color('#ab92ff'),
  midnight: new Color('#ffcf7e'),
  diamond: new Color('#d9a1ff'),
}
const sun = new Color('#ffc251')
const gold = new Color('#ffb311')
const ivory = new Color('#daefff')
const sky = new Color('#b9deff')
const ice = new Color('#52dfff')
const frost = new Color('#f2faff')
const dramatic = new Set(['guardian', 'victory', 'strike', 'auroraDouble', 'ramp', 'iceOpen', 'isfall', 'combo', 'multiball', 'diamond', 'midnight', 'tilt', 'nudge'])
const bigHits = new Set(['auroraDouble', 'ramp', 'iceOpen', 'isfall', 'combo', 'jackpot', 'orbit', 'loop', 'multiball', 'diamond', 'midnight'])

function studioEnvironment(renderer) {
  const lights = document.createElement('canvas')
  lights.width = 768
  lights.height = 384
  const ctx = lights.getContext('2d')
  const room = ctx.createLinearGradient(0, 0, 0, lights.height)
  room.addColorStop(0, '#142438')
  room.addColorStop(.38, '#17213f')
  room.addColorStop(.52, '#152742')
  room.addColorStop(.67, '#07090e')
  room.addColorStop(1, '#17213c')
  ctx.fillStyle = room
  ctx.fillRect(0, 0, 768, 384)
  for (const [x, y, w, h, light] of [
    [107, 92, 113, 44, '#dedbff'], [385, 83, 177, 24, '#f4fcff'], [589, 115, 47, 105, '#83e7ff'],
    [265, 126, 27, 98, '#a384ff'], [731, 97, 36, 71, '#c6e4ff'], [113, 255, 91, 13, '#399ddd'],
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

function fitCamera(camera, width, height) {
  const portrait = width / height < .94
  const centerX = PINBALL_WIDTH / 2
  camera.aspect = width / height
  camera.position.set(centerX, portrait ? 1510 : 1360, portrait ? 960 : 1320)
  camera.lookAt(centerX, -12, PINBALL_HEIGHT / 2)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const point = new Vector3()
  for (const anchor of PINBALL_CAMERA_POINTS) {
    point.copy(anchor).project(camera)
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y)
  }
  const scale = Math.min(1.91 / (maxX - minX), 1.94 / (maxY - minY))
  const verticalScale = portrait ? Math.min(scale * 1.11, 1.94 / (maxY - minY)) : scale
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
  const practical = new PointLight('#67c8ff', 48500, 380, 2)
  practical.position.set(253, 117, 91)
  const apron = new DirectionalLight('#7288e3', 1.7)
  apron.position.set(610, 100, 985)
  apron.target.position.set(280, -46, 825)
  const follow = new PointLight('#b0a7ff', 0, 235, 2)
  scene.add(ambient, main, main.target, rim, rim.target, apron, apron.target, practical, follow)
  return { ambient, main, rim, practical, follow }
}

function disposeScene(scene) {
  const textures = new Set(), materials = new Set(), geometries = new Set()
  scene.traverse(object => {
    if (object.isInstancedMesh) object.dispose()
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
  const animateGuardians = buildGuardians(scene)
  const hues = GUARDIANS.map(item => new Color(item.color))
  const environment = studioEnvironment(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 1.1
  const print = new TextureLoader().load(PINBALL_PLAYFIELD_ART)
  print.colorSpace = SRGBColorSpace
  print.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const cabinet = buildPinballCabinet(scene, print)
  const bumpers = [
    ...cabinet.bumpers.map((model, index) => ({ model, type: 'ice', x: PINBALL_BUMPERS[index].x, bit: 1 << index })),
    ...cabinet.popBumpers.map((model, index) => ({ model, type: 'pop', x: PINBALL_POP_BUMPERS[index].x, bit: 0 })),
  ]
  const waves = addWaves(scene)
  const lights = placeLight(scene)
  const camera = new PerspectiveCamera(35, 1, 25, 3180)
  const overlay = document.createElement('canvas')
  overlay.className = 'pinball-sparks'
  const ctx = overlay.getContext('2d')
  const projected = new Vector3()
  const pose = { x: 0, y: 0, angle: 0 }
  const tone = new Color('#58ddff'), targetColor = new Color()
  const rampLiftAt = (x, z) => Math.max(cabinet.lanes[0].liftAt(x, z), cabinet.lanes[1].liftAt(x, z))
  let width = 0, height = 0, ratio = 1, mode = 'aurora', fade = 0
  let hits = [], lastHits = [], shakeAt = -Infinity
  surface.replaceChildren(canvas, overlay)

  function resize() {
    const w = Math.round(surface.clientWidth), h = Math.round(surface.clientHeight)
    if (!w || !h || (w === width && h === height)) return
    width = w
    height = h
    ratio = Math.min(window.devicePixelRatio || 1, width < 550 ? 1.5 : 1.75)
    // Keep fullscreen and high-DPI screens within a predictable fill-rate budget.
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(1_250_000 / (w * h))))
    renderer.setSize(width, height, false)
    overlay.width = Math.round(width * ratio)
    overlay.height = Math.round(height * ratio)
    fitCamera(camera, width, height)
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

  function drawBanners(time, motion, game) {
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    paintWeather(ctx, game, width, height, motion)
    for (const ball of game.balls) {
      const sight = pinballSight(game, ball)
      if (!sight) continue
      ctx.save()
      ctx.shadowColor = '#18faff'
      ctx.shadowBlur = 7
      for (let i = 1; i <= 7; i++) {
        const d = 13 + 13 * i
        projected.set(ball.x + sight.dx * d, 19, ball.y + sight.dy * d).project(camera)
        ctx.beginPath()
        ctx.arc((projected.x / 2 + .5) * width, (.5 - projected.y / 2) * height, Math.max(1.35, height / 330), 0, Math.PI * 2)
        ctx.fillStyle = i === 7 ? '#ffda65' : '#efffff'
        ctx.fill()
      }
      ctx.restore()
    }
    hits = hits.filter(event => time - event.at < 910)
    ctx.font = '800 ' + (width < 490 ? 12 : 14) + 'px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const event of hits) {
      const age = (time - event.at) / 910
      projected.set(event.x, 33 + rampLiftAt(event.x, event.y), event.y).project(camera)
      const x = Math.max(39, Math.min(width - 39, (projected.x / 2 + .5) * width))
      const y = Math.max(15, (.5 - projected.y / 2) * height - (motion ? age * 29 : 7))
      if (motion && age < .43 && ['pop', 'ice', 'sling', 'jackpot'].includes(event.type)) {
        ctx.save()
        ctx.globalAlpha = 1 - age / .43
        ctx.strokeStyle = event.type === 'ice' ? '#ffd65e' : '#84faff'
        ctx.lineWidth = 2
        ctx.translate(x, y + age * 29)
        for (let i = 0; i < 12; i++) {
          const r = height * (.032 + age * .12) * (i % 2 ? 1 : .86)
          ctx.rotate(Math.PI / 6)
          ctx.beginPath()
          ctx.moveTo(r, 0)
          ctx.lineTo(r + 7, 0)
          ctx.stroke()
        }
        ctx.restore()
      }
      const value = '+' + formatPinballScore(event.points)
      const labelWidth = ctx.measureText(value).width + 16
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.5)
      ctx.beginPath()
      ctx.roundRect(x - labelWidth / 2, y - 10, labelWidth, 20, 6)
      ctx.fillStyle = '#0b1528ed'
      ctx.fill()
      ctx.fillStyle = event.type === 'jackpot' ? '#99f7ff' : '#f3fcff'
      ctx.fillText(value, x, y)
    }
    ctx.globalAlpha = 1
  }

  function draw(game, time, motion, phase) {
    if (!width || !height) return
    const next = pinballMode(game)
    if (mode !== next) { mode = next; fade = 1 }
    animateGuardians(game, motion)
    const hue = hues[game.boss?.index ?? game.victories - 1]
    const variant = hue ?? (game.tick < game.rushUntil ? ice : mode === 'aurora' && pinballMultiplier(game) >= 4 ? colors.multiball : colors[mode])
    tone.lerp(variant, motion ? .09 : 1)
    fade *= .9
    const midnight = mode === 'midnight', diamond = mode === 'diamond' || game.boss?.index === 3, multiball = mode === 'multiball'
    const deck = cabinet.deck
    deck.summer.value += ((midnight ? 1 : 0) - deck.summer.value) * .13
    deck.night.value += ((diamond ? 1 : 0) - deck.night.value) * .13
    if (game.boss?.index === 3) deck.night.value = 1
    if (!motion) {
      deck.summer.value = Number(midnight)
      deck.night.value = Number(diamond)
    }
    if (motion && phase === 'playing') deck.rippleTime.value = game.tick / 95
    deck.reflection.opacity = .85 * (1 - deck.night.value) * (1 - deck.summer.value)
    lights.ambient.intensity = 1.09 - deck.night.value * .66
    lights.ambient.color.copy(sky).lerp(sun, deck.summer.value * .64)
    lights.main.intensity = 2.59 - deck.night.value * 1.69
    lights.main.color.copy(ivory).lerp(sun, deck.summer.value * .62)
    lights.rim.color.copy(tone)
    lights.rim.intensity = 1.7 + Math.min(6, pinballMultiplier(game)) * .17 + fade
    lights.practical.color.copy(tone)
    const jackpotFlash = motion ? hitGlow('jackpot', time) : 0
    lights.practical.intensity = (diamond ? 32000 : 47000) + 58000 * jackpotFlash
    cabinet.arrows.color.copy(tone).lerp(ivory, Math.min(.38, pinballMultiplier(game) * .038 + fade * .24))
    cabinet.cabinetLight.color.copy(tone).lerp(ivory, .29)
    const targetMask = game.boss?.index === 0 ? game.boss.mask : game.targetMask
    cabinet.drawRaceDisplay(mode, targetMask)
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

    for (const { model: bumper, type, x, bit } of bumpers) {
      const flash = motion ? hitGlow(type, time, x) : 0
      const lit = Number(Boolean(game.bumperMask & bit))
      const strike = Math.max(0, (flash - .72) / .28)
      bumper.head.position.y = -4.8 * strike * strike
      const altered = type === 'pop' && game.boss?.index < 2
      bumper.lens.emissive.copy(altered ? hue : bumper.baseColor)
      bumper.lens.emissiveIntensity = (altered ? .95 : .12) + lit * .11 + flash * .38
      bumper.band.emissive.copy(bumper.baseColor).lerp(tone, diamond ? .72 : .17)
      if (altered) bumper.band.emissive.copy(hue)
      bumper.band.emissiveIntensity = (altered ? 1.65 : .52) + lit * .92 + flash * 1.65
      bumper.glow.material.color.copy(bumper.band.emissive)
      bumper.glow.material.opacity = .29 + lit * .38 + flash * .4
    }
    const litWell = iceJackpotLit(game)
    cabinet.jackpot.ring.emissive.copy(litWell ? gold : tone)
    cabinet.jackpot.ring.emissiveIntensity = litWell ? 2.4 : .93 + jackpotFlash + (multiball ? .7 : 0)
    cabinet.jackpot.glow.material.color.copy(litWell ? gold : tone)
    cabinet.jackpot.glow.material.opacity = litWell ? .96 : .67 + jackpotFlash * .28
    cabinet.jackpot.water.tint.value.copy(ice).lerp(tone, .65)
    cabinet.jackpot.water.flow.value = motion ? time / 1150 : 0
    cabinet.jackpot.water.surge.value = jackpotFlash
    const splash = cabinet.jackpot.splash
    splash.visible = jackpotFlash > 0
    if (splash.visible) {
      splash.position.y = 14 + 52 * Math.sin(Math.PI * jackpotFlash)
      splash.scale.set(1.6 - jackpotFlash, Math.min(1, jackpotFlash * 4), 1.6 - jackpotFlash)
    }
    cabinet.jackpot.frost.emissiveIntensity = .42 + jackpotFlash * .85
    for (const [index, target] of cabinet.targets.entries()) {
      const lit = Boolean(targetMask & (1 << index))
      target.bulb.color.copy(lit ? gold : target.tint)
      target.bulb.emissive.copy(lit ? gold : target.tint)
      target.bulb.emissiveIntensity = lit ? 1.4 : .15
      target.glow.material.color.copy(gold)
      target.glow.material.opacity = lit ? .82 : 0
    }
    const chance = doubleChance(game)
    const celebration = motion ? hitGlow('auroraDouble', time) : 0
    if (celebration) {
      cabinet.cabinetLight.color.lerp(gold, celebration)
      lights.rim.intensity += 4 * celebration
    }
    for (const [index, lane] of cabinet.lanes.entries()) {
      const wanted = chance?.next === index + 1
      const runner = game.balls.find(ball => ball.loop?.id === index + 1)
      const chase = wanted && motion ? .5 + .5 * Math.sin(time / 160) : 0
      const hit = motion ? hitGlow('orbit', time, lane.gate.x) : 0
      const lit = Boolean(game.orbitMask & (1 << index))
      lane.led.emissive.copy(lane.color).lerp(tone, mode === 'aurora' ? .12 : .73)
      if (wanted || celebration) lane.led.emissive.lerp(gold, wanted ? .9 : celebration)
      lane.led.emissiveIntensity = .55 + (lit ? .72 : 0) + (multiball ? .46 : 0) + hit * 1.7
      const water = lane.water.uniforms
      water.tint.value.copy(lane.led.emissive)
      water.flow.value = motion ? time / (multiball ? 740 : 1410) + index * .51 : index * .5
      if (motion && runner) {
        const feed = ORBIT_FEEDS[index]
        const d = runner.loop.distance
        const share = (feed.points.length - 1) / (feed.points.length + game.routes[index + 1].points.length - 2)
        const progress = d < 0 ? share * (1 + d / feed.length) : share + (1 - share) * d / game.routes[index + 1].length
        water.flow.value = progress / .59
      }
      water.surge.value = Math.max(hit, runner ? .85 : chase, celebration * 1.6)
      lane.glow.material.color.copy(lane.led.emissive)
      lane.glow.material.opacity = Math.min(1, .45 + hit * .36 + chase * .55 + celebration)
    }
    const open = iceRampOpen(game)
    deck.decal.opacity = (1 - .85 * deck.night.value) * (1 - .90 * Math.max(rampProgress(game, 0), rampProgress(game, ICE_INDEX)))
    if (open) {
      cabinet.vortex.flow.value = motion ? time / 480 : 0
      cabinet.vortex.surge.value = .95
      cabinet.rimLight.emissiveIntensity = 1.5 + (motion ? Math.sin(time / 95) * .65 : 0)
    }
    for (const [index, loop] of cabinet.loops.entries()) {
      const progress = rampProgress(game, index)
      const visible = progress > 0
      if (visible !== loop.group.visible || (progress > 0 && progress < 1)) renderer.shadowMap.needsUpdate = true
      loop.group.visible = visible
      if (!visible) continue
      // Raise the channel from the deck, keeping its entry lip anchored.
      const rise = motion ? progress * progress * (3 - 2 * progress) : 1
      loop.group.scale.y = Math.max(.001, rise)
      loop.group.position.y = 8 * (1 - rise)
      const reach = 1 - (1 - rise) ** 2
      const mouth = game.routes[index]?.entry
      loop.group.scale.z = Math.max(.001, reach)
      loop.group.position.z = (mouth?.y ?? 0) * (1 - reach)
      const running = game.balls.find(ball => ball.loop?.id === index)
      const completion = motion && lastHits.findLast(event => event.type === 'loop' && event.loopId === loop.id)
      const flash = progress < 1 && motion ? Math.sin(progress * Math.PI) : completion ? Math.max(0, 1 - (time - completion.at) / 650) : 0
      for (let i = 0; i < loop.beacons.length; i++) {
        const wave = motion ? Math.max(0, Math.cos(time * .006 - i * .9)) : 0
        loop.beacons[i].material.opacity = running ? 1 : .35 + .6 * wave
      }
      if (!loop.sharesRamp) {
        loop.water.tint.value.copy(loop.color).lerp(tone, mode === 'aurora' ? .07 : .46)
        loop.water.flow.value = motion && running ? running.loop.distance / (loop.length * .59) : .42 + index * .39
      }
      loop.water.surge.value = Math.max(loop.sharesRamp ? loop.water.surge.value : 0, (running ? .85 : 0) + flash * .7)
      loop.glow.material.opacity = Math.min(1, .32 + (running ? .54 : 0) + flash * .24)
    }
    const slingHit = motion && lastHits.findLast(event => event.type === 'sling')
    for (const sling of cabinet.slings) {
      const recent = slingHit && ((slingHit.x < 264) === (sling.x < 264)) ? Math.max(0, 1 - (time - slingHit.at) / 270) : 0
      sling.led.emissive.copy(sling.color).lerp(tone, mode === 'aurora' ? .16 : .62)
      sling.led.emissiveIntensity = .28 + recent * 2
    }
    for (const [index, flipper] of game.flippers.entries()) {
      const model = cabinet.flippers[index]
      const tip = pinballFlipperTip(flipper)
      model.group.scale.x = flipper.length / 79
      model.group.position.set(flipper.x, 20.5, flipper.y)
      model.group.rotation.y = -Math.atan2(tip.y - flipper.y, tip.x - flipper.x)
      model.led.color.copy(model.color).lerp(tone, mode === 'aurora' ? .11 : .48).lerp(ivory, flipper.lift * .65)
    }
    const charge = pinballCharge(game)
    const { meter, tip, handle } = cabinet.plunger
    meter.visible = charge > 0
    meter.scale.z = Math.max(.001, charge)
    meter.position.z = 791 - charge * 43
    tip.position.z = 798 + charge * 7
    handle.position.z = 809 + charge * 7
    const first = game.balls[0]
    const fraction = pinballFrameFraction(game)
    lights.follow.color.set(diamond ? '#b0a7ff' : '#68eaff')
    lights.follow.intensity = first && !first.parked ? (diamond ? 183000 : 23500) : 0
    if (first) {
      samplePinballBall(first, fraction, pose)
      lights.follow.position.set(pose.x, 96, pose.y)
    }
    const wakeColor = targetColor.copy(ice).lerp(tone, .63)
    for (const [index, model] of cabinet.balls.entries()) {
      const state = game.balls[index]
      const visible = Boolean(state && state.x > -15 && state.x < 575 && state.y < 823)
      model.ball.visible = visible
      model.shadow.visible = visible
      model.pool.visible = visible && diamond
      if (state !== model.tracked) { model.tracked = state; model.history.length = 0; model.lastTrail = -Infinity }
      if (visible) {
        const { x, y, angle } = samplePinballBall(state, fraction, pose)
        const height = state.loopHeight
        const lift = height == null ? rampLiftAt(x, y) : (state.previousLoopHeight ?? height) * (1 - fraction) + height * fraction - 8
        model.ball.position.set(x, state.parked ? 28 : 19 + lift, y)
        model.ball.rotation.x = angle * .65
        model.shadow.position.x = x + 2.1
        model.shadow.position.y = 8.3 + lift
        model.shadow.position.z = y + 2.9
        model.pool.position.x = x
        model.pool.position.z = y
        if (motion && !state.parked && phase === 'playing' && time - model.lastTrail >= 15) {
          model.lastTrail = time
          model.history.unshift([x, y, lift, time])
          if (model.history.length > model.wake.length + 1) model.history.pop()
        }
      }
      for (const [trailIndex, wake] of model.wake.entries()) {
        const trail = model.history[trailIndex + 1]
        wake.visible = Boolean(visible && motion && trail && time - trail[3] < 145 && !state.parked && state.vx * state.vx + state.vy * state.vy > 46000)
        if (!wake.visible) continue
        wake.position.x = trail[0]
        wake.position.y = 8.5 + trail[2]
        wake.position.z = trail[1]
        wake.material.color.copy(wakeColor)
        wake.material.opacity = .78 - trailIndex * .1
      }
    }
    const shake = motion ? Math.max(0, 1 - (time - shakeAt) / 185) : 0
    canvas.style.transform = shake > 0 ? 'translate(' + Math.sin(time / 13) * shake * 3.2 + 'px,' + Math.cos(time / 17) * shake * 2 + 'px)' : ''
    renderer.render(scene, camera)
    drawBanners(time, motion, game)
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
