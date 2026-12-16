import type { z } from 'zod'
import type { Achievement, Team, TeamNode } from './team-types.js'

export const teamNodeSchema: z.ZodType<TeamNode>
export const achievementSchema: z.ZodType<Achievement>
export const teamSchema: z.ZodType<Team>
export const teamPatchSchema: z.ZodType<{ revision: number; team: Team }>
export const loginSchema: z.ZodType<{ password: string }>
