// Group labels on the new envelopes, keyed by persistent team ID.
const ticketGroups = [
  ['Обязательные дисциплины', ['0:1741', '0:1813']],
  ['Школа дизайна', ['0:2022', '0:1650', '0:2078']],
  ['Школа технологий', ['development-school', '0:1840', '0:1822', 'stem', 'industry', '0:2073']],
  ['Школа естественных наук', ['0:2083']],
  ['Education core', ['office-teachers', 'office-students', '0:2050']],
  ['Внеакадемический опыт', ['0:2034', '0:2040']],
  ['Треки развития студентов', ['11:128', '11:121', '11:114']],
  ['Бренд', ['0:2058', '0:2063', '0:1756', '0:2068', '0:1751']],
  ['HR', ['0:2508']],
  ['Back office', ['0:2088', '0:2093', '0:2103', '0:2108', '0:2113', '0:2118']],
] as const

export const ticketGroupById = new Map<string, string>(
  ticketGroups.flatMap(([group, ids]) => ids.map(id => [id, group] as const)),
)
