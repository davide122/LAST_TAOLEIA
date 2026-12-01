import { z } from "zod";

export const EntityId = z.number().int().positive().max(2_147_483_647);
export const CategoryName = z.string().trim().min(1).max(100);

export const italianValidation = { error: z.locales.it().localeError };
