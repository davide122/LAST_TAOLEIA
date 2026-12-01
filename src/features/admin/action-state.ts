import type { z } from "zod";

/** The shape every form action returns to `useActionState`. */
export type ActionState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const initialState: ActionState = {};

/** Flattens zod issues into { "images.2.url": "message" } for inline field errors. */
export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}

export function invalid(error: z.ZodError): ActionState {
  return { ok: false, message: "Controlla i campi evidenziati.", fieldErrors: zodFieldErrors(error) };
}
