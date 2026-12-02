"use client";

import { useActionState } from "react";
import { WEEKDAYS_IT, type Availability } from "@/lib/availability";
import { availabilityLabel } from "@/lib/i18n";
import type { Closure } from "@/server/availability/repository";
import { initialState, type ActionState } from "./action-state";
import { ActionButton, ActionMessage, SubmitButton } from "./forms";
import { Badge, Field, formatCalendarDate, inputClass, Panel } from "./ui";

type Save = (previous: ActionState, form: FormData) => Promise<ActionState>;

export function AvailabilityPanel({ closures, today, availability, save, remove }: {
  closures: Closure[];
  today: string;
  availability: Availability;
  save: Save;
  remove: (id: number) => Promise<ActionState>;
}) {
  const [weeklyState, weeklyAction] = useActionState(save, initialState);
  const [rangeState, rangeAction] = useActionState(save, initialState);
  const [fullState, fullAction] = useActionState(save, initialState);
  const [tonightState, tonightAction] = useActionState(save, initialState);
  const weekly = closures.filter((closure) => closure.kind === "weekly");
  const exceptions = closures.filter((closure) => closure.kind !== "weekly");

  return <section id="disponibilita" className="scroll-mt-4">
    <Panel title="Disponibilità" actions={<Badge tone={availability.status === "open" ? "neutral" : "warn"}>
      {availabilityLabel(availability, "it") ?? "Nessuna limitazione oggi"}
    </Badge>}>
      <div className="space-y-5">
        <form action={weeklyAction} className="space-y-2">
          <input type="hidden" name="kind" value="weekly" />
          <fieldset key={weekly.map(({ weekday }) => weekday).join(",")}>
            <legend className="mb-2 text-sm font-semibold">Giorni di chiusura settimanale</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {WEEKDAYS_IT.map((label, index) => <label key={label} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="weekdays" value={index + 1}
                  defaultChecked={weekly.some((closure) => closure.weekday === index + 1)} />{label}
              </label>)}
            </div>
          </fieldset>
          <SubmitButton>Salva chiusure settimanali</SubmitButton>
          <ActionMessage state={weeklyState} />
        </form>

        <div className="grid gap-4 md:grid-cols-2">
          <form action={rangeAction} className="space-y-3 rounded-xl bg-sand-50 p-4">
            <input type="hidden" name="kind" value="closed" />
            <h3 className="text-sm font-semibold">Chiusura per ferie o altri motivi</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Dal" error={rangeState.fieldErrors?.starts_on}>
                <input type="date" name="starts_on" min={today} required className={inputClass} />
              </Field>
              <Field label="Al (incluso)" error={rangeState.fieldErrors?.ends_on}>
                <input type="date" name="ends_on" min={today} required className={inputClass} />
              </Field>
            </div>
            <Field label="Motivo pubblico (facoltativo)" error={rangeState.fieldErrors?.reason}>
              <input name="reason" maxLength={160} className={inputClass} />
            </Field>
            <SubmitButton>Aggiungi chiusura</SubmitButton>
            <ActionMessage state={rangeState} />
          </form>

          <div className="space-y-4 rounded-xl bg-sand-50 p-4">
            <form action={fullAction} className="space-y-3">
              <input type="hidden" name="kind" value="full" />
              <Field label="Data al completo" error={fullState.fieldErrors?.starts_on}>
                <input type="date" name="starts_on" min={today} required className={inputClass} />
              </Field>
              <SubmitButton>Blocca prenotazioni per la data</SubmitButton>
              <ActionMessage state={fullState} />
            </form>
            <form action={tonightAction}>
              <input type="hidden" name="kind" value="tonight" />
              <SubmitButton variant="ghost">Segna completo stasera</SubmitButton>
              <ActionMessage state={tonightState} />
            </form>
          </div>
        </div>

        {exceptions.length > 0 && <ul className="divide-y divide-lagoon-900/10">
          {exceptions.map((closure) => <li key={closure.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span>
              <strong>{closure.kind === "closed" ? "Chiuso" : "Al completo"}</strong>
              {closure.starts_on && ` · ${formatCalendarDate(closure.starts_on)}`}
              {closure.ends_on && closure.ends_on !== closure.starts_on && ` – ${formatCalendarDate(closure.ends_on)}`}
              {closure.reason && ` · ${closure.reason}`}
            </span>
            <ActionButton action={remove.bind(null, closure.id)} confirm="Rimuovere questa limitazione?" variant="ghost">Rimuovi</ActionButton>
          </li>)}
        </ul>}
      </div>
    </Panel>
  </section>;
}
