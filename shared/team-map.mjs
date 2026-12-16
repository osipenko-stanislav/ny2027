export const decorativeEnvelopeId = '0:1819'

export function teamIdForMapObject(object) {
  if (!object?.asset || !object.placement) return undefined
  if (object.id === decorativeEnvelopeId) return undefined
  if (['11:114', '11:121', '11:128'].includes(object.id)) return object.id
  if (!/^(Карточка •|Конверт •)\s*/.test(object.name)) return undefined
  return object.id
}

export function isInfoOnlyTeam(id) {
  return id === '0:1747' || id === '0:1805' || id === '7:93'
}
