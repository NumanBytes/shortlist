import { z } from 'zod';
import { NON_EMPTY_UPDATE_MESSAGE, nonEmptyUpdate } from './common.schema.js';

// Mirrors the SkillCategory enum in the Prisma schema.
// Defined once here; the API, worker, and web app all import it.
export const SkillCategory = z.enum(['LANGUAGE', 'FRAMEWORK', 'LIBRARY', 'DATABASE', 'TOOL', 'PLATFORM', 'CONCEPT']);

export const CreateSkillSchema = z
  .object({
    name: z.string().trim().min(1, 'Skill name is required').max(60),
    category: SkillCategory,
  })
  .strict(); // reject unknown fields instead of silently dropping them

// The TypeScript type is derived from the schema — never written by hand.
export type CreateSkillInput = z.infer<typeof CreateSkillSchema>;

export const UpdateSkillSchema = CreateSkillSchema.partial()
  .strict()
  .refine(nonEmptyUpdate, { message: NON_EMPTY_UPDATE_MESSAGE });

export type UpdateSkillInput = z.infer<typeof UpdateSkillSchema>;

// One spelling-independent key per skill name, so a job's gap ("Node.js") finds the user's
// skill ("NodeJS", "node js"): lowercase, letters and digits only, but "+" and "#" kept so
// C, C++ and C# stay apart (docs/career-data.md §7.7).
export const skillKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9+#]/g, '')
    .trim();
