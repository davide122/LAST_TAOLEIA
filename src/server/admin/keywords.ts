import "server-only";
import { auditedTransaction } from "./audit";
import type { AdminSession } from "../auth/session";
import { LANGUAGES, type Lang } from "@/lib/i18n";
import { query } from "../db";
import { translateFields } from "../ai/translate";

export type KeywordGroup = {
  category: string;
  categoryTranslations: Partial<Record<Lang, string>>;
  keywords: { id: number; keyword: string; translations: Partial<Record<Lang, string>> }[];
};

export async function listKeywordGroups(category?: string): Promise<KeywordGroup[]> {
  const [keywords, kwTranslations, catTranslations] = await Promise.all([
    query<{ id: number; keyword: string; category: string }>(
      `SELECT id, keyword, category FROM keywords WHERE keyword <> '' AND category <> ''
        AND ($1::text IS NULL OR category = $1) ORDER BY category, keyword`,
      [category ?? null],
    ),
    query<{ keyword_id: number; language_code: Lang; keyword: string }>(
      `SELECT t.keyword_id, t.language_code, t.keyword
         FROM keyword_translations t JOIN keywords k ON k.id = t.keyword_id
        WHERE ($1::text IS NULL OR k.category = $1)`,
      [category ?? null],
    ),
    query<{ category_name: string; language_code: Lang; translated_name: string }>(
      `SELECT category_name, language_code, translated_name FROM category_translations
        WHERE ($1::text IS NULL OR category_name = $1)`,
      [category ?? null],
    ),
  ]);

  const kwT = new Map<number, Partial<Record<Lang, string>>>();
  for (const t of kwTranslations) kwT.set(t.keyword_id, { ...kwT.get(t.keyword_id), [t.language_code]: t.keyword });
  const catT = new Map<string, Partial<Record<Lang, string>>>();
  for (const t of catTranslations)
    catT.set(t.category_name, { ...catT.get(t.category_name), [t.language_code]: t.translated_name });

  const groups = new Map<string, KeywordGroup>();
  for (const k of keywords) {
    const g = groups.get(k.category) ?? {
      category: k.category,
      categoryTranslations: catT.get(k.category) ?? {},
      keywords: [],
    };
    g.keywords.push({ id: k.id, keyword: k.keyword, translations: kwT.get(k.id) ?? {} });
    groups.set(k.category, g);
  }
  return [...groups.values()];
}

export async function addKeywords(category: string, words: string[], actor?: AdminSession): Promise<number> {
  // Case-insensitive de-duplication: "Lido" and "lido" are the same keyword.
  const byLower = new Map<string, string>();
  for (const w of words.map((x) => x.trim())) {
    if (w.length > 0 && w.length <= 255 && !byLower.has(w.toLowerCase())) byLower.set(w.toLowerCase(), w);
  }
  const clean = [...byLower.values()];
  if (!clean.length) return 0;
  const rows = await auditedTransaction(actor, (tx) => tx.query<{ id: number }>(
    `INSERT INTO keywords (keyword, category)
     SELECT w, $1 FROM unnest($2::text[]) AS w
      WHERE NOT EXISTS (SELECT 1 FROM keywords k WHERE lower(k.keyword) = lower(w) AND k.category = $1)
     RETURNING id`,
    [category.trim(), clean],
  ));
  return rows.length;
}

export async function deleteKeyword(id: number, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    await tx.query(`DELETE FROM keyword_translations WHERE keyword_id = $1`, [id]);
    await tx.query(`DELETE FROM keywords WHERE id = $1`, [id]);
  });
}

export async function renameCategory(from: string, to: string, actor?: AdminSession): Promise<void> {
  await auditedTransaction(actor, async (tx) => {
    await tx.query(`UPDATE keywords SET category = $2 WHERE category = $1`, [from, to]);
    await tx.query(`UPDATE activities SET category = $2, updated_at = now() WHERE category = $1`, [from, to]);
    await tx.query(`UPDATE category_translations SET category_name = $2 WHERE category_name = $1`, [from, to]);
  });
}

/** Fills in missing translations for one category and its keywords. Existing ones are kept. */
export async function autoTranslateCategory(category: string, actor?: AdminSession): Promise<void> {
  const [group] = await listKeywordGroups(category);
  if (!group) return;

  for (const lang of LANGUAGES.filter((l) => l !== "it")) {
    const fields: Record<string, string> = {};
    if (!group.categoryTranslations[lang]) fields.__category = category;
    for (const k of group.keywords) if (!k.translations[lang]) fields[`k${k.id}`] = k.keyword;
    if (Object.keys(fields).length === 0) continue;

    const out = await translateFields(fields, lang, "short search keywords and category names of a Taormina tourist guide");
    await auditedTransaction(actor, async (tx) => {
      if (out.__category) {
        await tx.query(
          `INSERT INTO category_translations (category_name, language_code, translated_name) VALUES ($1, $2, $3)
           ON CONFLICT (category_name, language_code) DO NOTHING`,
          [category, lang, out.__category],
        );
      }
      const translations = group.keywords.flatMap(({ id }) => {
        const value = out[`k${id}`];
        return value ? [{ id, value }] : [];
      });
      if (translations.length) {
        await tx.query(
          `INSERT INTO keyword_translations (keyword_id, language_code, keyword)
           SELECT id, $2, word FROM unnest($1::int[], $3::text[]) AS translation(id, word)
           ON CONFLICT (keyword_id, language_code) DO NOTHING`,
          [translations.map((t) => t.id), lang, translations.map((t) => t.value)],
        );
      }
    });
  }
}
