"use client";

import { useState } from "react";

const TYPES: [string, string][] = [
  ["restaurant", "Ristorante, pizzeria, trattoria"],
  ["bar", "Bar, caffetteria, gelateria"],
  ["hotel", "Hotel, B&B, casa vacanze"],
  ["tour", "Tour, escursioni, esperienze"],
  ["shop", "Negozio, artigianato"],
  ["wellness", "Benessere, spa, sport"],
  ["culture", "Museo, galleria, cultura"],
  ["other", "Altro"],
];

const input =
  "mt-1 block w-full rounded-xl border border-lagoon-900/15 bg-white px-4 py-3 text-[16px] text-lagoon-900 focus:border-terracotta-400 focus:outline-none focus:ring-2 focus:ring-terracotta-400/30";

export function LeadForm({ businessType }: { businessType?: "hotel" | "tour" }) {
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error" | "limit">("idle");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setStatus("sending");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName: f.get("businessName"),
        contactName: f.get("contactName"),
        email: f.get("email"),
        phone: f.get("phone") || undefined,
        businessType: f.get("businessType"),
        message: f.get("message") || undefined,
        consent: f.get("consent") === "on",
        website: f.get("website") || undefined,
        language: "it",
      }),
    }).catch(() => null);
    setStatus(res?.ok ? "done" : res?.status === 429 ? "limit" : "error");
  }

  if (status === "done") {
    return (
      <p role="status" className="rounded-3xl bg-emerald-50 p-6 text-lg text-emerald-900">
        Grazie! Abbiamo ricevuto la tua richiesta: ti ricontattiamo a breve.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-lagoon-900/5 sm:grid-cols-2 sm:p-8">
      <label className="sm:col-span-2">
        <span className="text-sm font-medium">Nome dell&apos;attività</span>
        <input name="businessName" required minLength={2} maxLength={200} className={input} autoComplete="organization" />
      </label>
      <label>
        <span className="text-sm font-medium">Il tuo nome</span>
        <input name="contactName" required minLength={2} maxLength={200} className={input} autoComplete="name" />
      </label>
      <label>
        <span className="text-sm font-medium">Tipo di attività</span>
        <select name="businessType" required defaultValue={businessType ?? ""} className={input}>
          <option value="" disabled>Scegli…</option>
          {TYPES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="text-sm font-medium">Email</span>
        <input name="email" type="email" required maxLength={254} className={input} autoComplete="email" />
      </label>
      <label>
        <span className="text-sm font-medium">Telefono <span className="text-lagoon-700">(facoltativo)</span></span>
        <input name="phone" type="tel" maxLength={50} className={input} autoComplete="tel" />
      </label>
      <label className="sm:col-span-2">
        <span className="text-sm font-medium">Raccontaci qualcosa <span className="text-lagoon-700">(facoltativo)</span></span>
        <textarea name="message" rows={4} maxLength={2000} className={input} />
      </label>
      {/* Honeypot for bots: hidden from people and assistive tech. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label className="flex items-start gap-3 text-sm sm:col-span-2">
        <input name="consent" type="checkbox" required className="mt-1 size-4" />
        <span>
          Acconsento a essere ricontattato da Taoleia per questa richiesta. I dati non saranno usati per altri scopi.{" "}
          <a href="/privacy" className="text-terracotta-600 underline">Informativa privacy</a>
        </span>
      </label>
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={status === "sending"}
          className="w-full rounded-full bg-terracotta-600 px-6 py-4 font-medium text-white transition hover:bg-terracotta-700 disabled:opacity-50 sm:w-auto"
        >
          {status === "sending" ? "Invio…" : "Contattatemi"}
        </button>
        {status === "error" && <p role="alert" className="mt-3 text-sm text-red-700">Invio non riuscito. Riprova tra poco.</p>}
        {status === "limit" && <p role="alert" className="mt-3 text-sm text-red-700">Hai già inviato una richiesta: ti ricontattiamo presto.</p>}
      </div>
    </form>
  );
}
