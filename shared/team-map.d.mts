export interface MapTeamObject {
  id: string
  name: string
  teamId?: string
  envelope?: string
  asset?: { file: string }
  placement?: { x: number; y: number; width: number; height: number }
}

export function teamIdForMapObject(object: MapTeamObject | undefined): string | undefined
export const decorativeEnvelopeId: string
export function isInfoOnlyTeam(id: string): boolean
