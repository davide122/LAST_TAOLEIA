"use client";

import { useActionState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { Field, inputClass } from "@/features/admin/ui";
import { changePasswordAction, createAdminAction } from "./actions";

export function NewAdminForm() {
  const [state, action] = useActionState(createAdminAction, initialState);
  const err = (k: string) => state.fieldErrors?.[k];
  return (
    <form action={action} className="space-y-3" key={state.ok ? state.message : "form"}>
      <Field label="Nome" error={err("name")}>
        <input name="name" required className={inputClass} />
      </Field>
      <Field label="Email" error={err("email")}>
        <input name="email" type="email" required autoComplete="off" className={inputClass} />
      </Field>
      <Field label="Password iniziale" hint="Almeno 12 caratteri, con lettere e numeri" error={err("password")}>
        <input name="password" type="password" required minLength={12} autoComplete="new-password" className={inputClass} />
      </Field>
      <Field label="Ruolo">
        <select name="role" className={inputClass} defaultValue="editor">
          <option value="editor">Redattore</option>
          <option value="admin">Amministratore</option>
        </select>
      </Field>
      <SubmitButton>Crea accesso</SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, initialState);
  return (
    <form action={action} className="space-y-3" key={state.ok ? "done" : "form"}>
      <Field label="Password attuale">
        <input name="current" type="password" required autoComplete="current-password" className={inputClass} />
      </Field>
      <Field label="Nuova password" error={state.fieldErrors?._form}>
        <input name="next" type="password" required minLength={12} autoComplete="new-password" className={inputClass} />
      </Field>
      <Field label="Ripeti la nuova password">
        <input name="confirm" type="password" required minLength={12} autoComplete="new-password" className={inputClass} />
      </Field>
      <SubmitButton>Aggiorna password</SubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
