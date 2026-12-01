"use client";

import { useActionState, useState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { Button, Field, inputClass, Panel } from "@/features/admin/ui";

type Stop = { title: string; day_index: number; start_time: string; end_time: string; description: string | null };
type Values = { title: string; description: string | null; days: number; cover_image: string | null; stops: Stop[] };

const EMPTY: Values = { title: "", description: null, days: 1, cover_image: null, stops: [] };

export function ItineraryForm({
  initial,
  action,
}: {
  initial?: Values;
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [v, setV] = useState<Values>(initial ?? EMPTY);
  const [state, formAction] = useActionState(action, initialState);
  const err = (k: string) => state.fieldErrors?.[k];

  const payload = {
    ...v,
    description: v.description ?? "",
    cover_image: v.cover_image ?? "",
    stops: v.stops.map((s) => ({ ...s, description: s.description ?? "" })),
  };

  const updateStop = (index: number, patch: Partial<Stop>) =>
    setV((x) => ({ ...x, stops: x.stops.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));

  const addStop = (day: number) =>
    setV((x) => {
      const last = x.stops.filter((s) => s.day_index === day).at(-1);
      const start = last?.end_time ?? "09:00";
      return { ...x, stops: [...x.stops, { title: "", day_index: day, start_time: start, end_time: addHour(start), description: null }] };
    });

  const removeDay = (day: number) =>
    setV((x) => ({
      ...x,
      days: x.days - 1,
      stops: x.stops.filter((s) => s.day_index !== day).map((s) => (s.day_index > day ? { ...s, day_index: s.day_index - 1 } : s)),
    }));

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <ActionMessage state={state} />
      {err("stops") && <p className="text-sm text-red-700">{err("stops")}</p>}

      <Panel title="Itinerario">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Titolo *" error={err("title")}>
            <input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required className={inputClass} />
          </Field>
          <Field label="Immagine di copertina (URL)" error={err("cover_image")}>
            <input value={v.cover_image ?? ""} onChange={(e) => setV({ ...v, cover_image: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Descrizione" className="md:col-span-2">
            <textarea value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} rows={3} className={inputClass} />
          </Field>
        </div>
      </Panel>

      {Array.from({ length: v.days }, (_, day) => {
        const stops = v.stops.map((s, i) => ({ s, i })).filter(({ s }) => s.day_index === day).sort((a, b) => a.s.start_time.localeCompare(b.s.start_time));
        return (
          <Panel
            key={day}
            title={`Giorno ${day + 1}`}
            actions={
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => addStop(day)}>Aggiungi tappa</Button>
                {v.days > 1 && (
                  <Button size="sm" variant="danger" onClick={() => removeDay(day)}>Rimuovi giorno</Button>
                )}
              </div>
            }
          >
            {stops.length === 0 ? (
              <p className="text-sm text-lagoon-700/60">Nessuna tappa in questo giorno.</p>
            ) : (
              <ol className="space-y-3">
                {stops.map(({ s, i }) => (
                  <li key={i} className="grid gap-2 rounded-xl bg-sand-50 p-3 md:grid-cols-[110px_110px_1fr_auto]">
                    <Field label="Inizio" error={err(`stops.${i}.start_time`)}>
                      <input type="time" value={s.start_time} onChange={(e) => updateStop(i, { start_time: e.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Fine" error={err(`stops.${i}.end_time`)}>
                      <input type="time" value={s.end_time} onChange={(e) => updateStop(i, { end_time: e.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Tappa" error={err(`stops.${i}.title`)}>
                      <input value={s.title} onChange={(e) => updateStop(i, { title: e.target.value })} className={inputClass} placeholder="Teatro Antico" />
                    </Field>
                    <div className="flex items-end">
                      <Button size="sm" variant="danger" onClick={() => setV((x) => ({ ...x, stops: x.stops.filter((_, j) => j !== i) }))}>Rimuovi</Button>
                    </div>
                    <textarea
                      value={s.description ?? ""}
                      onChange={(e) => updateStop(i, { description: e.target.value })}
                      rows={2}
                      placeholder="Note per il visitatore"
                      className={`${inputClass} md:col-span-4`}
                    />
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        );
      })}

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="ghost" disabled={v.days >= 14} onClick={() => setV({ ...v, days: v.days + 1 })}>
          Aggiungi giorno
        </Button>
        <SubmitButton variant="accent">{initial ? "Salva itinerario" : "Crea itinerario"}</SubmitButton>
      </div>
    </form>
  );
}

function addHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${String(Math.min(23, (h ?? 9) + 1)).padStart(2, "0")}:${String(m ?? 0).padStart(2, "0")}`;
}
