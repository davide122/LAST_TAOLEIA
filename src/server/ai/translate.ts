import "server-only";
import { openAiConfig } from "../env";
import { recordOpenAi, type OpenAiUsage } from "../usage";
import type { Lang } from "@/lib/i18n";

const LANGUAGE_NAME: Record<Lang, string> = {
  it: "Italian",
  en: "English",
  fr: "French",
  es: "Spanish",
  de: "German",
};

/**
 * Translates a flat record of Italian strings into `target`, keeping the keys.
 * Uses a strict JSON schema, so the reply always has exactly the same keys.
 * Empty values are skipped and come back empty.
 */
export async function translateFields<K extends string>(
  fields: Record<K, string | null | undefined>,
  target: Lang,
  context: string,
): Promise<Record<K, string>> {
  const keys = Object.keys(fields) as K[];
  const source = Object.fromEntries(keys.map((k) => [k, fields[k] ?? ""])) as Record<K, string>;
  if (target === "it" || keys.every((k) => !source[k].trim())) return source;

  const { apiKey, model, baseUrl } = openAiConfig();
  const res = await fetch(`${baseUrl}/responses`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      instructions: [
        `You are a professional tourism translator. Translate every value from Italian into ${LANGUAGE_NAME[target]}.`,
        `Context: ${context}.`,
        "Keep proper names of places, venues and dishes as they are unless there is a well-known local equivalent.",
        "Keep line breaks, prices, times and numbers exactly. Keep empty strings empty. Do not add anything.",
      ].join(" "),
      input: JSON.stringify(source),
      text: {
        format: {
          type: "json_schema",
          name: "translation",
          strict: true,
          schema: {
            type: "object",
            properties: Object.fromEntries(keys.map((k) => [k, { type: "string" }])),
            required: keys,
            additionalProperties: false,
          },
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI translation failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);

  const data = (await res.json()) as { output?: { type: string; content?: { type: string; text?: string }[] }[]; usage?: OpenAiUsage };
  recordOpenAi("traduzioni", model, data.usage);
  const text = data.output
    ?.flatMap((o) => (o.type === "message" ? (o.content ?? []) : []))
    .find((c) => c.type === "output_text")?.text;
  if (!text) throw new Error("OpenAI translation returned no text");

  const parsed = JSON.parse(text) as Record<K, string>;
  // Never trust a model to keep empty fields empty.
  for (const k of keys) if (!source[k].trim()) parsed[k] = "";
  return parsed;
}
