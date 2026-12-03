"use client";

import { useState } from "react";

export default function AdminLogin() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/admin/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    }).catch(() => null);
    setPending(false);

    if (res?.ok) {
      const next = new URLSearchParams(window.location.search).get("next");
      // Only same-site admin paths: never redirect to an attacker-supplied URL.
      window.location.assign(next?.startsWith("/admin") ? next : "/admin");
      return;
    }
    setError(
      res?.status === 429 ? "Troppi tentativi. Riprova tra qualche minuto." : "Email o password non corretti.",
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-lagoon-950 p-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5 rounded-3xl bg-sand-50 p-8 text-lagoon-900 shadow-2xl">
        <div>
          <h1 className="font-display text-3xl">Taoleia</h1>
          <p className="text-sm text-lagoon-700/70">Area riservata</p>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Email</span>
          <input name="email" type="email" required autoComplete="username" className="h-11 w-full rounded-xl border border-lagoon-900/15 px-3 focus:outline-none focus:ring-2 focus:ring-terracotta-400" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Password</span>
          <input name="password" type="password" required autoComplete="current-password" className="h-11 w-full rounded-xl border border-lagoon-900/15 px-3 focus:outline-none focus:ring-2 focus:ring-terracotta-400" />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={pending} className="h-11 w-full rounded-xl bg-lagoon-900 font-medium text-sand-50 transition hover:bg-lagoon-800 disabled:opacity-50">
          {pending ? "Accesso…" : "Accedi"}
        </button>
      </form>
    </main>
  );
}
