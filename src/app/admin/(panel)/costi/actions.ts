"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAction } from "@/server/auth/guard";
import { AiCostSettingsInput, setAiCostSettings } from "@/server/admin/costs";
import type { ActionState } from "@/features/admin/action-state";

export async function saveAiCostSettingsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdminAction("admin");
  const number = (key: string) => String(form.get(key) ?? "").trim().replace(",", ".");
  const parsed = AiCostSettingsInput.safeParse({
    usdToEur: number("usdToEur"),
    elevenMonthlyEur: number("elevenMonthlyEur"),
    elevenIncludedCredits: number("elevenIncludedCredits").replace(/[.\s]/g, ""),
    elevenExtraEurPer1k: number("elevenExtraEurPer1k"),
    elevenRenewalDay: number("elevenRenewalDay"),
  });
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
    return { ok: false, message: "Controlla i valori evidenziati.", fieldErrors };
  }
  await setAiCostSettings(parsed.data);
  revalidatePath("/admin/costi");
  return { ok: true, message: "Prezzi salvati." };
}
