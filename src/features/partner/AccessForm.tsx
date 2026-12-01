"use client";

import { useState } from "react";
import { Button, Field, inputClass } from "@/features/admin/ui";

export function AccessForm({ changing = false }: { changing?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch(`/api/partner/auth/${changing ? "password" : "login"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }).catch(() => null);
    if (response?.ok) {
      const result = await response.json();
      window.location.replace(result.mustChangePassword ? "/partner/password" : "/partner");
      return;
    }
    setPending(false);
    if (response?.status === 429) setError("Troppi tentativi. Riprova tra qualche minuto.");
    else if (!response || response.status >= 500) setError("Servizio non disponibile. Riprova tra poco.");
    else if (!changing) setError("Email o password non corretti.");
    else if (response.status === 400) setError("Le password devono coincidere e contenere almeno 12 caratteri e al massimo 72 byte.");
    else setError("Sessione scaduta. Chiedi allo staff di generare una nuova password temporanea.");
  }

  return <main className="grid min-h-dvh place-items-center bg-lagoon-950 p-6">
    <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-3xl bg-sand-50 p-8 text-lagoon-900 shadow-2xl">
      <div>
        <p className="text-sm font-semibold text-terracotta-700">Taoleia · Area partner</p>
        <h1 className="mt-1 font-display text-3xl">{changing ? "Scegli una password" : "Accedi"}</h1>
        {changing && <p className="mt-2 text-sm text-lagoon-700">Imposta la password per i prossimi accessi. Usa almeno 12 caratteri.</p>}
      </div>
      {!changing && <Field label="Email">
        <input name="email" type="email" autoComplete="username" required maxLength={254} className={inputClass} />
      </Field>}
      <Field label={changing ? "Nuova password" : "Password"}>
        <input name="password" type="password" autoComplete={changing ? "new-password" : "current-password"}
          required minLength={changing ? 12 : undefined} maxLength={72} className={inputClass} />
      </Field>
      {changing && <Field label="Ripeti la password">
        <input name="repeat" type="password" autoComplete="new-password" required minLength={12} maxLength={72} className={inputClass} />
      </Field>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Attendi…" : changing ? "Salva ed entra" : "Accedi"}
      </Button>
    </form>
  </main>;
}
