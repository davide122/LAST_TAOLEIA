export type Availability =
  | { status: "open" }
  | { status: "closed"; reason: string | null }
  | { status: "full" };

export const WEEKDAYS_IT = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"] as const;
