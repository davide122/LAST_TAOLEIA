"use client";

import { useState, useTransition } from "react";
import { NEWSLETTER, type Lang } from "@/lib/i18n";
import { confirmAction } from "./actions";

type Status = "idle" | "sending" | "sent" | "already" | "failed";

export function NewsletterForm({ lang }: { lang: Lang }) {
  const t = NEWSLETTER[lang];
  const [status, setStatus] = useState<Status>("idle");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatus("sending");
    const res = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), website: form.get("website") || undefined, lang }),
    }).catch(() => null);
    const data = res?.ok ? ((await res.json()) as { status: "sent" | "already" }) : null;
    setStatus(data?.status ?? "failed");
  }

  if (status === "sent" || status === "already") {
    return <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-emerald-800">{status === "sent" ? t.sent : t.already}</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        <span className="sr-only">{t.email}</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={t.email}
          className="h-12 w-full rounded-full border border-lagoon-900/15 bg-white px-5 text-[16px] focus:outline-none focus:ring-2 focus:ring-terracotta-400"
        />
      </label>
      {/* Honeypot for bots: hidden from people and assistive tech. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <button
        type="submit"
        disabled={status === "sending"}
        className="h-12 w-full rounded-full bg-terracotta-600 font-medium text-white transition hover:bg-terracotta-700 disabled:opacity-50"
      >
        {status === "sending" ? t.sending : t.subscribe}
      </button>
      {status === "failed" && <p role="alert" className="text-sm text-red-700">{t.failed}</p>}
    </form>
  );
}

export function ConfirmButton({ token, lang }: { token: string; lang: Lang }) {
  const t = NEWSLETTER[lang];
  const [result, setResult] = useState<"ok" | "invalid" | null>(null);
  const [pending, startTransition] = useTransition();

  if (result) {
    return (
      <p role="status" className={`rounded-2xl p-4 ${result === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
        {result === "ok" ? t.confirmed : t.invalid}
      </p>
    );
  }
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(async () => setResult(await confirmAction(token)))}
      className="h-12 w-full rounded-full bg-terracotta-600 font-medium text-white transition hover:bg-terracotta-700 disabled:opacity-50"
    >
      {pending ? "…" : t.confirm}
    </button>
  );
}
