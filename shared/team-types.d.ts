export interface ContactFields {
  telegram?: string
  time?: string
  email?: string
  phone?: string
}
export interface ContactPerson extends ContactFields {
  id: string
  name: string
}
export interface TeamLeader extends ContactFields {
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
  outsideWork?: string
  inspiration?: string
  proudOf?: string
  nextYear?: string
  wish2027?: string
  requests: string
  superpower: string
  space: string
  contacts: string
  spaceUrl?: string
  contactPeople?: ContactPerson[]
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
