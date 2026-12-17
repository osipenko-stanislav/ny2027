export const decorativeEnvelopeId = '0:1819'

export function teamIdForMapObject(object) {
  if (!object?.asset || !object.placement) return undefined
  return object.teamId
}

export function isInfoOnlyTeam(id) {
  return id === '0:1747' || id === '0:1805' || id === '7:93'
}
