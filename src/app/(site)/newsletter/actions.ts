"use server";

import { confirmSubscription } from "@/server/newsletter";

export async function confirmAction(token: string): Promise<"ok" | "invalid"> {
  try {
    return (await confirmSubscription(token)) ? "ok" : "invalid";
  } catch (err) {
    console.error("[newsletter] confirm failed", err);
    return "invalid";
  }
}
