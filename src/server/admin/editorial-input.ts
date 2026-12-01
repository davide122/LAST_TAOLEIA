import { z } from "zod";
import { LANGUAGES } from "@/lib/i18n";
import { EntityId } from "./validation";

export const shortText = z.string().trim().min(1, "Compila questo campo.").max(200);
export const optionalText = (limit: number) => z.string().trim().max(limit).transform((value) => value || null);
export const optionalEntity = z.union([z.literal("").transform(() => null), z.coerce.number().pipe(EntityId)]);
export const localDateTime = z.string().regex(/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Inserisci una data e un orario.")
  .pipe(z.iso.datetime({ local: true, precision: -1 }));
export const optionalLocalDateTime = z.union([z.literal("").transform(() => null), localDateTime]);
export const editorialTranslations = z.partialRecord(z.enum(LANGUAGES.filter((lang) => lang !== "it")), z.object({
  title: shortText,
  description: optionalText(12_000).nullable(),
}));

export type EditorialTranslations = z.infer<typeof editorialTranslations>;

export function localizeEditorial<T extends { title: string; description: string | null; translations: EditorialTranslations | null }>(
  row: T, lang: (typeof LANGUAGES)[number],
) {
  const { translations, ...content } = row;
  const translation = lang === "it" ? null : translations?.[lang];
  return { ...content, title: translation?.title || row.title, description: translation?.description || row.description };
}
