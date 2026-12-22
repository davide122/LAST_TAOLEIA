"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BOOKING, BOOKING_RESTRICTIONS, type Lang } from "@/lib/i18n";

type BookingInfo = { phone: string | null; maxParty: number | null; earliest: string | null; latest: string | null; noticeHours: number | null };

const romeDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", dateStyle: "short" });

const control = "mt-1 block w-full rounded-xl border border-lagoon-900/20 bg-white px-3 py-2 text-sm text-lagoon-900 focus-visible:outline-2 focus-visible:outline-terracotta-500";

export function BookingForm({ activityId, activityName, lang, onDone }: {
  activityId: number;
  activityName: string;
  lang: Lang;
  onDone: (status: "pending" | "emailUnavailable") => void;
}) {
  const titleId = useId();
  const request = useRef<{ activityId: number; key: string } | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "pending" | "emailUnavailable">("idle");
  const [error, setError] = useState("");
  const [date, setDate] = useState("");
  const [checked, setChecked] = useState<{ activityId: number; date: string; status: "closed" | "full" } | null>(null);
  const [info, setInfo] = useState<BookingInfo | null>(null);
  const copy = BOOKING[lang];

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/bookings?activityId=${activityId}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: BookingInfo | null) => { if (!controller.signal.aborted) setInfo(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [activityId]);

  const rules = info ? [
    info.maxParty && copy.rules.party(info.maxParty),
    (info.earliest || info.latest) && copy.rules.hours(info.earliest, info.latest),
    info.noticeHours && copy.rules.notice(info.noticeHours),
  ].filter((rule): rule is string => Boolean(rule)) : [];
  const phone = info?.phone ? <p className="text-sm">
    {copy.call} <a className="font-semibold text-terracotta-700 underline underline-offset-2" href={`tel:${info.phone.replace(/[^+\d]/g, "")}`}>{info.phone}</a>
  </p> : null;
  const blocked = checked?.activityId === activityId && checked.date === date ? checked.status : null;

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ activityId: String(activityId), date });
    void fetch(`/api/bookings?${params}`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      const { status } = await response.json();
      if (!controller.signal.aborted) {
        setChecked(status === "closed" || status === "full" ? { activityId, date, status } : null);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [activityId, date]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status !== "idle" || blocked) return;
    if (request.current?.activityId !== activityId) request.current = { activityId, key: crypto.randomUUID() };
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setStatus("sending");
    setError("");
    const response = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...fields, activityId, requestKey: request.current.key, partySize: Number(fields.partySize),
        consent: fields.consent === "on", language: lang,
      }),
    }).catch(() => null);

    if (response?.ok) {
      const result = await response.json().catch(() => null);
      const outcome = result?.emailDelivered === false ? "emailUnavailable" : "pending";
      setStatus(outcome);
      onDone(outcome);
      return;
    }
    setStatus("idle");
    const failure = response?.status === 409 ? await response.json().catch(() => null) : null;
    setError(typeof failure?.message === "string" ? failure.message : response?.status === 400 ? copy.invalid : response?.status === 404 ? copy.unavailable :
      response?.status === 429 ? copy.limited : copy.error);
  }

  return <section aria-labelledby={titleId} lang={lang} className="overflow-hidden rounded-3xl bg-sand-50 text-lagoon-900 shadow-xl shadow-black/20">
    <header className="bg-lagoon-900 p-5 text-sand-50">
      <h2 id={titleId} className="font-display text-2xl">{copy.title}</h2>
      <p className="mt-1 text-sm text-sand-100">{activityName}</p>
    </header>
    {status === "pending" || status === "emailUnavailable" ? (
      <div role="status" className="space-y-3 p-5 text-sm">
        <p className="font-semibold">{copy.pending}</p>
        {status === "emailUnavailable" && <p>{copy.emailUnavailable}</p>}
        <p>{copy.nextSteps}</p>
        {phone}
      </div>
    ) : <form onSubmit={submit} className="p-5">
      <div className="mb-4 space-y-2 rounded-2xl bg-sand-100 p-3 text-sm ring-1 ring-terracotta-500/30">
        <p><strong>{copy.notice}</strong></p>
        {phone}
        {rules.length > 0 && <ul className="list-disc pl-5 text-lagoon-800">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>}
      </div>
      <fieldset disabled={status === "sending"} className="grid gap-3 text-sm sm:grid-cols-2">
        <label className="sm:col-span-2">{copy.name}<input className={control} name="visitorName" autoComplete="name" required minLength={2} maxLength={120} /></label>
        <label>{copy.email}<input className={control} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
        <label>{copy.phone}<input className={control} name="phone" type="tel" autoComplete="tel" maxLength={35} /></label>
        <label>{copy.date}<input className={control} name="date" type="date" required min={romeDate.format(new Date())}
          aria-invalid={Boolean(blocked)} aria-describedby={blocked ? `${titleId}-availability` : undefined}
          value={date} onChange={(event) => {
            setDate(event.target.value);
            setChecked(null);
            setError("");
          }} /></label>
        {blocked && <p id={`${titleId}-availability`} role="status" className="text-red-700 sm:col-span-2">
          {BOOKING_RESTRICTIONS[lang][blocked]}
        </p>}
        <label>{copy.time}<input className={control} name="time" type="time" required
          min={info?.earliest ?? undefined} max={info?.latest ?? undefined} /></label>
        <label>{copy.party}<input className={control} name="partySize" type="number" defaultValue={2} min={1} max={info?.maxParty ?? 100} required /></label>
        <label className="sm:col-span-2">{copy.notes}<textarea className={control} name="notes" rows={3} maxLength={1000} /></label>
        <label hidden aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <label className="flex items-start gap-2 sm:col-span-2">
          <input className="mt-1" name="consent" type="checkbox" required />
          <span>{copy.privacy}</span>
        </label>
        {error && <p role="alert" className="text-red-700 sm:col-span-2">{error}</p>}
        <button type="submit" disabled={Boolean(blocked)} className="rounded-2xl bg-terracotta-600 px-4 py-3 font-semibold text-white hover:bg-terracotta-700 disabled:opacity-70 sm:col-span-2">
          {status === "sending" ? copy.sending : copy.send}
        </button>
      </fieldset>
    </form>}
  </section>;
}
