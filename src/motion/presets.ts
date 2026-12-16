export const motionConfig = {
  pendulum: { mass: 0.8, stiffness: 35, damping: 1.98 },
  amplitude: 9,
  maxDeltaMs: 40,
  integrationSteps: 6,
} as const

export type SpringMotionType = 'envelope' | 'ornament' | 'rosette' | 'tilt'
export type MotionType = SpringMotionType | 'sparkle'

export type SpringMotionProfile = {
  type: SpringMotionType
  origin: string
}

export const springProfiles = {
  envelope: { type: 'envelope', origin: '50% 75%' },
  ornament: { type: 'ornament', origin: '50% 5%' },
  rosette: { type: 'rosette', origin: '50% 50%' },
  tilt: { type: 'tilt', origin: '50% 80%' },
} satisfies Record<SpringMotionType, SpringMotionProfile>

export type ObjectMotion = { type: MotionType; origin: string; delay?: number; duration?: number; scale?: number }

// Each pivot is a point on the 7680 × 4320 map. Keep the original stacking
// order even when the cord and the hanging decoration occupy different layers.
const suspensions = [
  { pivot: [5114, 2164], ids: ['0:1871', '0:1872'] }, // pearl and tassel
  { pivot: [4966, 1572], ids: ['0:2318', '0:2317'] }, // globe and star
  { pivot: [4540, 335], ids: ['0:2376', '0:2371'] }, // velvet bauble and star
  { pivot: [6614, 443], ids: ['0:1884', '0:1889'] },
  { pivot: [6827, 523], ids: ['0:1874', '0:1880'] },
  { pivot: [731, 42], ids: ['0:2014', '0:2004', '0:2015'] },
  { pivot: [7490, 0], ids: ['0:1678', '0:1690'] }, // large paper fans
  { pivot: [2843, 1674], ids: ['0:2399', '0:2411'] },
  { pivot: [6424, 2159], ids: ['0:1869', '0:1849', '0:2391'] },
  { pivot: [2386, 1212], ids: ['0:1731', '0:1724', '0:1730'] },
  { pivot: [847, 1787], ids: ['0:1782', '0:1762', '0:1770', '0:1781'] },
  { pivot: [2955, 1710], ids: ['0:1804', '0:1784', '0:1792', '0:1803'] },
  { pivot: [3840, 0], ids: ['0:2019', '0:2020'] },
  { pivot: [1976, 387], ids: ['0:1473', '0:1482'] }, // strings and end beads
  { pivot: [2784, 387], ids: ['0:1484', '0:1494'] },
  { pivot: [6157, 542], ids: ['0:1522', '0:1531'] },
  { pivot: [6965, 542], ids: ['0:1533', '0:1543'] },
] as const

export const suspensionById = new Map<string, typeof suspensions[number]>()
for (const group of suspensions) {
  for (const id of group.ids) suspensionById.set(id, group)
}

const hangingOrigins: Record<string, string> = {
  '0:1646': '31% 0%', // key
  '0:1662': '54% 0%',
  '0:1735': '42% 0%',
  '0:1820': '50% 50%',
  '0:1821': '50% 100%',
  '0:1893': '50% 0%',
  '0:1894': '50% 0%',
  '0:2021': '50% 100%',
  '0:2098': '54% 0%',
  '0:2377': '53% 63%',
}

export function motionForObject(object: { id: string; name: string; hover: boolean; asset?: { file: string } }): ObjectMotion | undefined {
  if (!object.hover || !object.asset) return undefined
  const { id, name } = object
  if (suspensionById.has(id)) return { type: 'ornament', origin: '50% 50%' }
  if (hangingOrigins[id] || /^Подвеска|^Карманные часы/.test(name)) {
    return { type: 'ornament', origin: hangingOrigins[id] ?? '50% 0%' }
  }
  if (id === '0:1895' || /^Бусы/.test(name)) return undefined
  if (/нит[ьи]|цепочка|дуги подвеса|дуга гирлянды|векторный контур/i.test(name) || id === '0:1908') return undefined
  if (/^Блик • контуры/.test(name)) {
    const index = Number(name.match(/(\d+)$/)?.[1] ?? 1) - 1
    return { type: 'sparkle', origin: '50% 50%', duration: 750 + (index % 3) * 90, scale: 1.12 + (index % 3) * 0.055 }
  }
  if (/^(Карточка|Конверт|Новогодняя открытка|Газета)/.test(name)) return { type: 'envelope', origin: '50% 75%' }
  if (/розетка/i.test(name)) return { type: 'rosette', origin: '50% 50%' }
  return { type: 'tilt', origin: '50% 85%' }
}
