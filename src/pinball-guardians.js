import { CanvasTexture, PlaneGeometry, AdditiveBlending, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, IcosahedronGeometry, ConeGeometry, RingGeometry, Shape, ExtrudeGeometry, DoubleSide } from 'three'
import { GUARDIANS, guardianPosition } from './pinball-engine.js'

// Local +Z points towards the player. The upper two guardians guard the
// existing ice well. The other two share their centre with the moving collider.
export function buildGuardians(scene) {
  const orb = new IcosahedronGeometry(1, 1)
  const spike = new ConeGeometry(1, 2, 6)
  const sail = new Shape()
  sail.moveTo(0, 0)
  sail.lineTo(1, .84)
  sail.lineTo(.79, .18)
  sail.quadraticCurveTo(.52, .26, .56, -.18)
  sail.quadraticCurveTo(.32, .03, .28, -.41)
  sail.lineTo(0, -.2)
  const fin = new ExtrudeGeometry(sail, { depth: .06, bevelEnabled: false })
  const models = GUARDIANS.map(({ color }, index) => {
    const bear = index === 0, giant = index === 1, dragon = index === 3
    const root = new Group(), jaw = new Group(), wings = []
    scene.add(root)
    root.add(jaw)
    const hide = new MeshStandardMaterial({ color: ['#582821','#597591','#03696e','#3d216f'][index], flatShading: true, metalness: .36, roughness: .43 })
    const bright = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .33, flatShading: true, side: DoubleSide })
    const dark = new MeshStandardMaterial({ color: '#110d22', metalness: .57 })
    const tooth = new MeshStandardMaterial({ color: '#ffeece', emissive: '#473953' })
    const light = new MeshBasicMaterial({ color, toneMapped: false })
    function part(parent, geo, mat, x, y, z, w, h, d, angle = 0) {
      const obj = new Mesh(geo, mat)
      obj.position.set(x, y, z)
      obj.scale.set(w, h, d)
      obj.rotation.z = angle
      parent.add(obj)
      return obj
    }
    part(root, orb, hide, 0, .1, 0, giant ? 1.07 : .92, giant ? 1.08 : .86, .67)
    if (giant) {
      for (let i = -3; i <= 3; i++) {
        const height = 1 - Math.abs(i) * .15
        part(root, spike, i % 2 ? hide : bright, i * .29, -.83, .21, .22, height, .24, Math.PI)
        part(root, spike, i % 2 ? bright : hide, i * .26, .79, -.23, .29, height, .35, -i * .17)
      }
    }
    if (bear) {
      for (let i = -2; i <= 2; i++) part(root, spike, hide, i * .26, .62, -.08, .28, .53, .28, .55)
      for (let i = 0; i < 3; i++) part(root, spike, bright, -.54 + i * .11, .57, .56, .022, .35, .02, -.48)
    }
    part(root, orb, dark, 0, -.39, .45, .57, .49, .25)
    part(root, orb, hide, 0, -.12, .72, .52, .29, .42)
    if (bear) part(root, orb, dark, 0, -.08, 1.06, .28, .17, .15)
    if (giant) part(root, spike, hide, 0, .1, .84, .26, .41, .26)
    if (index >= 2) {
      part(root, orb, hide, 0, -.11, 1.04, .39, .22, .58)
      for (const sign of [-1, 1]) {
        part(root, orb, light, sign * .18, -.07, 1.53, .053, .049, .095)
        part(root, spike, tooth, sign * .26, -.38, 1.29, .065, .18, .07, Math.PI)
        part(root, spike, bright, sign * .44, .78, .09, .16, dragon ? .93 : .58, .22, -sign * .19)
      }
    }
    jaw.position.set(0, -.35, .29)
    part(jaw, orb, hide, 0, -.29, .21, .53, .2, index >= 2 ? 1.02 : .53)
    for (const sign of [-1, 1]) {
      const x = n => sign * n
      part(root, orb, light, x(.37), .21, .63, .22, .084, .1, x(.34))
      part(root, orb, giant ? bright : hide, x(.42), .4, .58, .48, .15, .16, x(.42))
      part(root, spike, tooth, x(.37), -.41, .83, .092, .24, .12, Math.PI + x(.18))
      part(jaw, spike, tooth, x(.29), -.13, .57, .08, .16, .08)
      part(root, bear ? orb : spike, bear ? hide : bright, x(.7), .78, -.13, .28, bear ? .32 : .63, .28, x(-.43))
      for (let n = 0; n < 4; n++) {
        part(root, spike, n % 2 || bear ? hide : bright, x(.78 - n * .075), .19 - n * .29, .03, .32, .55, .28, x(giant ? -2.94 : -1.65 - n * .24))
      }
      if (index >= 2) {
        const wing = new Group()
        root.add(wing)
        wing.position.set(x(.61), .14, -.25)
        wing.scale.set(x(dragon ? 1.75 : .75), dragon ? 1.58 : .94, 1)
        part(wing, fin, dragon ? hide : bright, 0, 0, 0, 1, 1, 1)
        if (dragon) {
          part(wing, spike, bright, .53, .44, .12, .042, .71, .04, -.87)
          part(wing, spike, bright, .5, .15, .12, .031, .37, .04, -1.45)
          part(wing, spike, bright, .48, .3, .12, .023, .51, .04, -2.93)
        }
        part(wing, spike, dark, .51, .42, .08, .068, .73, .06, -.87)
        part(wing, spike, hide, .29, -.09, .06, .06, .34, .05, -1.87)
        wings.push(wing)
      }
    }
    const heart = part(root, orb, light, 0, giant ? -1.04 : .65, .48, .16, .23, .14)
    return { root, jaw, wings, heart, bright }
  })
  const foam = new Group()
  scene.add(foam)
  // Bake broken spiral crests once. They turn and expand with the splash.
  const surface = document.createElement('canvas')
  surface.width = surface.height = 384
  const water = surface.getContext('2d')
  water.translate(192, 192)
  const gradient = water.createRadialGradient(0, 0, 18, 0, 0, 185)
  gradient.addColorStop(0, '#00406500')
  gradient.addColorStop(.42, '#009aeace')
  gradient.addColorStop(.53, '#42efffbb')
  gradient.addColorStop(1, '#0048bb00')
  water.fillStyle = gradient
  water.fillRect(-192, -192, 384, 384)
  water.lineCap = 'round'
  for (let i = 0; i < 420; i++) {
    const theta = i * 2.4
    const radius = 65 + i % 45 + 26 * Math.sin(theta * 5)
    water.strokeStyle = i % 3 ? '#65faff90' : '#ffffffca'
    water.lineWidth = 1 + i % 4
    water.beginPath()
    water.arc(0, 0, radius, theta, theta + .012 + .22 * (i % 7) / 7)
    water.stroke()
  }
  const whirl = new Mesh(new PlaneGeometry(190, 190), new MeshBasicMaterial({
    map: new CanvasTexture(surface), transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
  }))
  whirl.rotation.x = -Math.PI / 2
  foam.add(whirl)
  const rings = [0, 1, 2].map(() => {
    const ring = new Mesh(new RingGeometry(.95, 1, 72), new MeshBasicMaterial({
      color: '#b8ffff', transparent: true, depthWrite: false, side: DoubleSide,
    }))
    ring.rotation.x = -Math.PI / 2
    foam.add(ring)
    return ring
  })
  const spray = new MeshBasicMaterial({ color: '#77faff', toneMapped: false })
  const drops = Array.from({ length: 32 }, () => {
    const drop = new Mesh(orb, spray)
    foam.add(drop)
    return drop
  })
  foam.position.set(264, 10, 482)
  return (game, motion) => {
    const age = game.boss ? (game.liveTicks - game.boss.start) / 120 : Infinity
    foam.visible = motion && age < 1.65
    if (foam.visible) {
      whirl.rotation.z = age * 3.8
      whirl.scale.setScalar(Math.min(1.3, .15 + age * 1.9))
      whirl.material.opacity = Math.min(1, (1.65 - age) * 1.6)
      rings.forEach((ring, i) => {
        const f = Math.max(0, Math.min(1, (age - i * .24) / 1.16))
        ring.scale.setScalar(16 + f * 101)
        ring.material.opacity = (1 - f) * .86
      })
      drops.forEach((drop, i) => {
        const f = (age - (i % 5) * .06) / (.74 + i % 4 * .15)
        drop.visible = f > 0 && f < 1
        const angle = i * 2.4 + f * .6
        const r = 28 + f * (43 + i % 6 * 6)
        drop.position.set(Math.sin(angle) * r, f * (1 - f) * (190 + i % 5 * 54), Math.cos(angle) * r)
        drop.scale.set(2.4, 4 + i % 5, 2.4)
      })
    }
    const position = guardianPosition(game)
    for (const [index, model] of models.entries()) {
      const { root, jaw, wings, heart, bright } = model
      root.visible = game.boss?.index === index
      if (!root.visible) continue
      const { x, y, radius } = position
      const t = motion ? age : 0
      const rise = motion ? Math.min(1, age / .72) : 1
      const pulse = Math.sin(t * 4)
      root.position.set(x, 26 + pulse * 2 - 88 * (1 - rise) ** 2, y + 9)
      root.rotation.set(-1.06 + .08 * pulse, .24 * Math.sin(t * 2), 0)
      const near = game.balls.some(ball => Math.hypot(ball.x - x, ball.y - y) < radius + 16)
      root.scale.setScalar(radius * (near || (game.tick < game.boss.immuneUntil && age > .75) ? .57 : 1 + .48 * Math.sin(Math.PI * Math.min(1, t / 1.5))))
      jaw.rotation.x = .18 + .33 * Math.max(0, pulse)
      heart.scale.setScalar((index === 1 ? .31 : .12) + .06 * pulse)
      bright.emissiveIntensity = .38 + pulse * .21
      wings.forEach((wing, i) => { wing.rotation.y = (i ? 1 : -1) * (.24 + .48 * Math.sin(t * 5)) })
    }
  }
}
