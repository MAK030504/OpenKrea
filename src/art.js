// Editable examples in a fixed 1024 × 1024 document.
const path = (data, fill) => ({ type: 'Path', data, fill })
const line = (points, stroke, strokeWidth) => ({ type: 'Line', points, stroke, strokeWidth })
const circle = (x, y, radius, fill) => ({ type: 'Circle', x, y, radius, fill })
const leaf = '#155344',
  ink = '#22202b',
  red = '#ef492d',
  blue = '#2255b9'
function flower(x, y, r, fill) {
  const petals = Array.from({ length: 6 }, (_, i) => {
    const angle = (i * Math.PI) / 3
    return circle(
      x + Math.cos(angle) * r * 0.54,
      y + Math.sin(angle) * r * 0.54,
      r * (0.51 + 0.04 * Math.cos(i)),
      fill,
    )
  })
  return [...petals, circle(x, y, r * 0.38, ink), circle(x - r * 0.045, y - r * 0.04, r * 0.15, '#f7b94b')]
}
export const examples = [
  {
    name: 'Poppies',
    prompt: 'Three red poppies in a striped cobalt vase, warm light on a wooden table',
    strength: 55,
    paper: '#f8e9c5',
    nodes: [
      path('M0 748 Q410 704 1024 732 V1024 H0 Z', '#edaf68'),
      path('M272 877 Q506 779 916 826 Q1001 850 883 867 L483 929 Z', '#b75b44'),
      path('M495 661 C423 532 420 347 315 280 L333 265 C425 321 447 541 517 647 Z', leaf),
      path('M477 617 Q578 319 711 196 L725 213 Q590 340 499 617 Z', leaf),
      path('M484 599 Q681 524 778 447 L788 461 Q658 558 481 619 Z', leaf),
      path('M448 527 Q255 551 145 390 Q356 360 448 527', leaf),
      path('M544 447 Q407 332 483 111 Q590 253 544 447', leaf),
      path('M650 519 Q818 515 927 597 Q765 647 650 519', leaf),
      ...flower(672, 224, 123, '#fc8731'),
      ...flower(295, 277, 156, red),
      ...flower(786, 429, 97, red),
      path(
        'M364 550 H594 L585 606 C713 638 744 781 620 899 Q477 945 341 900 C232 818 233 658 379 605 Z',
        blue,
      ),
      path('M389 631 Q358 763 404 900 Q311 785 389 631', '#ebe7dc'),
      path('M474 625 Q464 747 479 904 Q515 790 474 625', '#ebe7dc'),
      path('M564 626 Q619 759 553 901 Q655 793 564 626', '#ebe7dc'),
      line([384, 574, 576, 574], '#ebe7dc', 13),
      circle(776, 823, 74, '#ffdb38'),
      path('M771 754 Q795 695 881 714 Q849 775 771 754', leaf),
    ],
  },
  {
    name: 'Dunes',
    prompt: 'Wind-swept dunes at sunset, deep violet shadows and a vermilion sun, gouache',
    strength: 65,
    paper: '#f9dbaa',
    nodes: [
      circle(687, 341, 211, '#f65532'),
      path('M0 620 Q254 542 336 331 Q517 554 1024 561 V1024 H0 Z', '#af5f49'),
      path('M0 610 Q548 672 1024 444 V1024 H0 Z', '#6c436b'),
      path('M0 675 Q480 621 1024 864 V1024 H0 Z', '#34365f'),
      path('M0 934 Q528 870 1024 658 V1024 H0 Z', '#22314c'),
    ],
  },
  {
    name: 'Orbit',
    prompt: 'Ringed amber planet and tiny moons, dark indigo sky, screen printed poster',
    strength: 45,
    paper: '#182340',
    nodes: [
      circle(197, 203, 67, '#e66147'),
      circle(842, 723, 123, '#4e6fbc'),
      circle(496, 532, 278, '#f1b249'),
      path('M334 300 Q314 678 766 600 Q690 850 423 805 Q81 676 334 300', '#db6956'),
      line([100, 727, 916, 340], '#fbefd0', 18),
      circle(806, 199, 26, '#fbefd0'),
      circle(286, 861, 13, '#fbefd0'),
    ],
  },
]
export const looks = {
  Riso: ['#f75537', '#203ec4'],
  Cyanotype: ['#122975', '#85ccff'],
  Mono: ['#282c36', '#d4daf1'],
  Original: ['#eeae69', '#f5e8c8'],
}
// The same deterministic print effects run in the preview and at export resolution.
export function render(source, destination, look, mix) {
  const ctx = destination.getContext('2d', { willReadFrequently: true })
  const size = destination.width
  ctx.drawImage(source, 0, 0, size, size)
  if (look === 'Original' || !mix) return
  const pixels = ctx.getImageData(0, 0, size, size)
  const p = pixels.data,
    scale = 1024 / size
  let state = 311
  for (let i = 0; i < p.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const r = p[i],
      g = p[i + 1],
      b = p[i + 2],
      l = (r * 0.24 + g * 0.66 + b * 0.1) / 255
    const x = ((i / 4) % size) * scale,
      y = Math.floor(i / 4 / size) * scale
    const noise = (state / 4294967296 - 0.5) * 49
    let a, d, c
    if (look === 'Riso') {
      const stipple = x % 6 < 2 && y % 6 < 2 ? -28 : 0
      const warm = Math.max(0, r - b)
      a = r * 1.23 - g * 0.19 + stipple
      d = g * 1.07 - warm * 0.32 + stipple
      c = b * 1.14 + warm * 0.13 + stipple
    } else if (look === 'Cyanotype') {
      a = 10 + 225 * l * l * l
      d = 26 + 223 * l * l
      c = 79 + 171 * l
    } else {
      a = d = c = Math.round(l * 6) * 42
    }
    p[i] = r + (a + noise - r) * mix
    p[i + 1] = g + (d + noise - g) * mix
    p[i + 2] = b + (c + noise - b) * mix
  }
  ctx.putImageData(pixels, 0, 0)
}
