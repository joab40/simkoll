// Coordinates use playfield x/y and the height of the rolling surface.
const leftRoute = [
  [50, 211, 91], [59, 174, 109], [97, 142, 123], [147, 123, 130],
  [186, 136, 129], [202, 162, 119], [181, 184, 107], [145, 182, 91],
  [131, 162, 79], [146, 148, 71], [174, 159, 61], [193, 203, 47],
  [214, 245, 24], [210, 277, 8],
]

function spline(a, b, c, d, t) {
  return b + .5 * t * ((c - a) + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - a - 3 * c + d)))
}

function makeRoute(id, label, color, points, bonus) {
  const samples = []
  for (let index = 0; index < points.length - 1; index += 1) {
    const b = points[index], c = points[index + 1]
    const a = points[index - 1] ?? b, d = points[index + 2] ?? c
    for (let part = 0; part < 6; part += 1) samples.push(b.map((value, axis) => spline(a[axis], value, c[axis], d[axis], part / 6)))
  }
  samples.push(points.at(-1))
  const [[x, y]] = samples
  return measureRoute({ id, label, color, points: samples, bonus, entry: { x, y } }, Math.hypot)
}

// Math.hypot may differ by a last bit between JS engines. Keep its original
// measurements only for old replays. The coordinates here are small and bounded.
function measureRoute(route, norm) {
  const samples = route.points
  const distances = [0]
  for (let index = 1; index < samples.length; index += 1) {
    const [x, y, height] = samples[index], [px, py, previousHeight] = samples[index - 1]
    distances.push(distances[index - 1] + norm(x - px, y - py, height - previousHeight))
  }
  const [endX, endY] = samples.at(-1), [beforeX, beforeY] = samples.at(-2)
  const endLength = norm(endX - beforeX, endY - beforeY)
  return {
    ...route, distances, length: distances.at(-1),
    exitX: (endX - beforeX) / endLength, exitY: (endY - beforeY) / endLength,
  }
}

// The same spline feeds the visible channel and the moving ball up to the orbit switch.
export const ORBIT_FEEDS = [0, 1].map(index => {
  const points = [
    [118, 482, 8], [91, 429, 10], [66, 388, 16], [61, 353, 23],
    [89, 313, 33], [73, 296, 44], [56, 264, 65], [50, 211, 91],
  ]
  const sections = index ? points.map(([x, y, h]) => [526 - x, y - 4, h]) : points
  return { ...makeRoute('feed', '', '', sections, 0), sections }
})

export const LEGACY_LOOPS = [
  makeRoute('isvarvet', 'Isvarvet', '#57e9ff', [
    [245, 616, 8], [228, 592, 28], [205, 568, 54], [220, 544, 76], [266, 525, 91],
    [313, 532, 93], [333, 555, 85], [309, 583, 72], [262, 589, 58], [233, 567, 48],
    [252, 549, 41], [286, 555, 34], [312, 578, 26], [323, 607, 15], [318, 642, 8],
  ], 38),
  makeRoute('norrsken', 'Norrskensloopen', '#88fcdf', leftRoute, 18),
  makeRoute('fjallsvang', 'Fjällsvängen', '#bf9eff', leftRoute.map(([x, y, height]) => [526 - x, y - 4, height]), 18),
]

const mountainPass = [
  [171, 558, 8], [155, 522, 22], [133, 476, 44], [154, 428, 68],
  [158, 385, 90], [133, 340, 97], [104, 292, 87], [101, 243, 67],
  [112, 196, 40], [142, 157, 22], [188, 124, 17], [225, 98, 25], [252, 95, 8],
]

function tableLoops(modern) {
  const pass = modern ? [[181, 558, 8], [158, 521, 24], ...mountainPass.slice(2)] : mountainPass
  return [
    makeRoute('isvarvet', 'Isvarvet', '#57e9ff', [
      ...(modern ? [[264, 616, 8], [234, 603, 22], [214, 572, 41], [211, 540, 62]]
        : [[245, 616, 8], [218, 597, 22], [198, 572, 41], [200, 540, 62]]),
      [227, 514, 79], [267, 505, 90], [308, 515, 94], [335, 540, 89],
      [336, 571, 80], [312, 594, 71], [275, 597, 62], [247, 582, 52],
      [247, 559, 43], [269, 548, 35], [293, 561, 27], [310, 596, 17],
      [318, 636, 8],
    ], 38),
    ...LEGACY_LOOPS.slice(1),
    { ...makeRoute('vastpasset', 'Västpasset', '#29f6d8', pass, 30), jackpot: true },
    { ...makeRoute('ostpasset', 'Östpasset', '#ffbc37', pass.map(([x, y, h]) => [528 - x, y, h]), 30), jackpot: true },
  ]
}

export const PINBALL_LOOPS = tableLoops(true)
export const PREVIOUS_LOOPS = tableLoops(false)

export const ICE_ROUTE = makeRoute('isfall', 'Isfallet', '#48ffec', [
  [264, 616, 8], [284, 603, 16], [313, 589, 29], [323, 565, 41],
  [310, 545, 50], [285, 542, 54], [248, 557, 52], [219, 553, 43],
  [205, 530, 34], [208, 501, 24], [228, 476, 18], [264, 465, 8],
], 100)
export const ICE_INDEX = PINBALL_LOOPS.length
export const PREVIOUS_ROUTES = [...PREVIOUS_LOOPS, ICE_ROUTE]
export const ALL_ROUTES = [...PINBALL_LOOPS, ICE_ROUTE]

const routeLength = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z)
export const REPLAY_ROUTES = ALL_ROUTES.map(route => measureRoute(route, routeLength))
export const REPLAY_FEEDS = ORBIT_FEEDS.map(route => measureRoute(route, routeLength))

export const PINBALL_POP_BUMPERS = [
  { x: 195, y: 329, radius: 23, label: '❄', color: '#58eaff' },
  { x: 264, y: 352, radius: 25, label: '❄', color: '#61cafa' },
  { x: 333, y: 329, radius: 23, label: '❄', color: '#c19bff' },
]

export function placeBallOnPinballLoop(ball, loop, distance) {
  let first = 0, last = loop.points.length - 1
  while (last - first > 1) {
    const mid = Math.floor((first + last) / 2)
    if (loop.distances[mid] <= distance) first = mid
    else last = mid
  }
  const ratio = (distance - loop.distances[first]) / (loop.distances[last] - loop.distances[first])
  const [x, y, height] = loop.points[first], [nextX, nextY, nextHeight] = loop.points[last]
  ball.x = x + (nextX - x) * ratio
  ball.y = y + (nextY - y) * ratio
  ball.loopHeight = height + (nextHeight - height) * ratio
}
