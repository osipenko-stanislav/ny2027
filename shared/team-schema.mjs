import { z } from 'zod'

const plainText = z.string().max(20000)
const user = z.string().trim().max(64)
const contactFields = {
  telegram: plainText.optional(),
  time: plainText.optional(),
  email: plainText.optional(),
  phone: plainText.optional(),
}
const contactSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().max(160),
  ...contactFields,
}).strict()
const leaderFields = {
  ...contactFields,
  leaderName: z.string().max(160),
  role: z.string().max(160),
  user,
}

export const teamNodeSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  category: z.string().max(160).optional(),
  description: plainText,
  ...leaderFields,
  children: z.lazy(() => z.array(teamNodeSchema).max(100)),
}).strict()

export const achievementSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().trim().min(1).max(240),
  description: plainText,
}).strict()

export const teamSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  ...leaderFields,
  about: plainText,
  outsideWork: plainText.optional(),
  inspiration: plainText.optional(),
  proudOf: plainText.optional(),
  nextYear: plainText.optional(),
  wish2027: plainText.optional(),
  requests: plainText,
  superpower: plainText,
  space: plainText,
  contacts: plainText,
  spaceUrl: plainText.optional(),
  contactPeople: z.array(contactSchema).max(100).optional(),
  children: z.array(teamNodeSchema).max(100),
  achievements: z.array(achievementSchema).max(250),
}).strict().superRefine((team, context) => {
  const visit = (nodes, level, path) => {
    for (const [index, node] of nodes.entries()) {
      const nodePath = [...path, index]
      if (level >= 3 && node.children.length > 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: [...nodePath, 'children'],
          message: 'Вложенность команд ограничена тремя уровнями',
        })
      } else if (node.children.length > 0) {
        visit(node.children, level + 1, [...nodePath, 'children'])
      }
    }
  }
  visit(team.children, 2, ['children'])
})

export const teamPatchSchema = z.object({
  revision: z.number().int().positive(),
  team: teamSchema,
}).strict()

export const loginSchema = z.object({ password: z.string().min(1).max(256) }).strict()
