"use client";

import { useActionState, useState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { useUnsavedChanges } from "@/features/admin/unsaved";
import { askConfirm } from "@/features/admin/confirm";
import { initialState, type ActionState } from "@/features/admin/action-state";
import { Button, Field, inputClass, Panel } from "@/features/admin/ui";

import type { ItineraryInput } from "@/server/admin/itineraries";

type Stop = ItineraryInput["stops"][number];

const EMPTY: ItineraryInput = { title: "", description: null, days: 1, cover_image: null, published: false, audience: null, duration_label: null, stops: [] };

export function ItineraryForm({
  initial,
  places,
  action,
}: {
  initial?: ItineraryInput;
  places: { id: number; name: string }[];
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [v, setV] = useState<ItineraryInput>(initial ?? EMPTY);
  const [saved, setSaved] = useState(() => JSON.stringify(initial ?? EMPTY));
  const dirty = saved !== JSON.stringify(v);
  useUnsavedChanges(dirty);
  const [state, formAction] = useActionState(async (previous: ActionState, data: FormData) => {
    const snapshot = JSON.stringify(v);
    const outcome = await action(previous, data);
    if (outcome.ok) setSaved(snapshot);
    return outcome;
  }, initialState);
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
      return { ...x, stops: [...x.stops, { title: "", day_index: day, start_time: start, end_time: addHour(start), description: null, activity_id: null, activity_link_manual: false }] };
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
          <Field label="Pubblico" hint="Ad esempio famiglie o coppie" error={err("audience")}>
            <input maxLength={120} value={v.audience ?? ""} onChange={(e) => setV({ ...v, audience: e.target.value })} className={inputClass} />
          </Field>
          <Field label="Durata da mostrare" hint="Ad esempio mezza giornata" error={err("duration_label")}>
            <input maxLength={120} value={v.duration_label ?? ""} onChange={(e) => setV({ ...v, duration_label: e.target.value })} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-sm font-medium md:col-span-2">
            <input type="checkbox" checked={v.published} onChange={(e) => setV({ ...v, published: e.target.checked })} />
            Pubblica su mappa e assistente
          </label>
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
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => addStop(day)}>Aggiungi tappa</Button>
                {v.days > 1 && (
                  <Button size="sm" variant="danger" onClick={async () => {
                    if (!stops.length || await askConfirm(`Rimuovere il giorno ${day + 1} e tutte le sue tappe?`)) removeDay(day);
                  }}>Rimuovi giorno</Button>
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
                      <Button size="sm" variant="danger" onClick={async () => {
                        if (!s.title.trim() || await askConfirm(`Rimuovere la tappa “${s.title}”?`)) {
                          setV((x) => ({ ...x, stops: x.stops.filter((_, j) => j !== i) }));
                        }
                      }}>Rimuovi</Button>
                    </div>
                    <Field label="Attività collegata" error={err(`stops.${i}.activity_id`)} className="md:col-span-4">
                      <select className={inputClass} value={s.activity_link_manual ? s.activity_id ?? "none" : "auto"}
                        onChange={(e) => {
                          const value = e.target.value;
                          updateStop(i, { activity_link_manual: value !== "auto", activity_id: Number(value) || null });
                        }}>
                        <option value="auto">Automatica per titolo{s.activity_id && !s.activity_link_manual ? ` · ${places.find(({ id }) => id === s.activity_id)?.name ?? ""}` : ""}</option>
                        <option value="none">Nessun collegamento</option>
                        {places.map(({ id, name }) => <option key={id} value={id}>{name} · #{id}</option>)}
                      </select>
                    </Field>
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

      <Button variant="ghost" disabled={v.days >= 14} onClick={() => setV({ ...v, days: v.days + 1 })}>
        Aggiungi giorno
      </Button>
      <div className="sticky bottom-2 z-10 flex justify-end sm:bottom-4">
        <div className="flex items-center gap-3 rounded-2xl bg-white/90 p-2 shadow-lg ring-1 ring-lagoon-900/10 backdrop-blur">
          {dirty && <span className="text-xs text-amber-900">Modifiche da salvare</span>}
          <SubmitButton variant="accent">{initial ? "Salva itinerario" : "Crea itinerario"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function addHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${String(Math.min(23, (h ?? 9) + 1)).padStart(2, "0")}:${String(m ?? 0).padStart(2, "0")}`;
}
