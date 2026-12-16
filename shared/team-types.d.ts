export interface TeamLeader {
  leaderName: string
  role: string
  user: string
}

export interface TeamNode extends TeamLeader {
  id: string
  name: string
  description: string
  children: TeamNode[]
}

export interface Achievement {
  id: string
  title: string
  description: string
}

export interface Team extends TeamLeader {
  id: string
  name: string
  category?: string
  about: string
  requests: string
  superpower: string
  space: string
  contacts: string
  children: TeamNode[]
  achievements: Achievement[]
}

export interface TeamRecord {
  team: Team
  revision: number
  updatedAt: string
}

export interface TeamSummary {
  id: string
  name: string
  revision: number
}
