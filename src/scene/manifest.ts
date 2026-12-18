type Matrix = [number, number, number, number, number, number]
export type World = { width: number; height: number; background: string }

type SceneObject = {
  id: string
  name: string
  teamId?: string
  envelope?: string
  openVariant?: Pick<SceneObject, 'transform' | 'clipIds' | 'placement' | 'asset'>
  hover: boolean
  transform: Matrix
  transformOrigin: [number, number]
  clipIds: string[]
  placement?: { x: number; y: number; width: number; height: number }
  asset?: { file: string; pixels?: [number, number] }
}

export type SceneManifest = {
  world: World
  grid: {
    x: number; y: number; tileWidth: number; tileHeight: number
    tilesAcross: number; tilesDown: number; firstCenter: [number, number]
    step: number; radius: number; color: string
  }
  clips: Record<string, { transform: Matrix; width: number; height: number }>
  objects: SceneObject[]
}

export const assetBase = import.meta.env.BASE_URL + 'assets/ny2027/'

let manifestRequest: Promise<SceneManifest> | undefined
export function loadManifest() {
  return manifestRequest ??= fetch(assetBase + 'manifest.json').then(response => {
    if (!response.ok) throw new Error('Scene manifest could not be loaded')
    return response.json() as Promise<SceneManifest>
  }).catch(error => {
    manifestRequest = undefined
    throw error
  })
}
