import "server-only";
import { query } from "../db";

export async function listCategories(includeDrafts = false): Promise<string[]> {
  const rows = await query<{ category: string }>(
    `SELECT DISTINCT category FROM activities WHERE ($1 OR published) AND category IS NOT NULL AND category <> ''
     UNION SELECT DISTINCT category FROM keywords WHERE category IS NOT NULL AND category <> ''
     ORDER BY 1`, [includeDrafts],
  );
  return rows.map((row) => row.category);
}
