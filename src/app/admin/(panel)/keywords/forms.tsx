"use client";

import { useActionState, useState } from "react";
import { ActionMessage, SubmitButton } from "@/features/admin/forms";
import { initialState } from "@/features/admin/action-state";
import { Field, inputClass } from "@/features/admin/ui";
import { addKeywordsAction, renameCategoryAction } from "./actions";

export function AddKeywordsForm({ categories }: { categories: string[] }) {
  const [state, action] = useActionState(addKeywordsAction, initialState);
  return (
    <form action={action} className="grid gap-4 md:grid-cols-[1fr_2fr_auto] md:items-end">
      <Field label="Categoria">
        <input name="category" list="kw-categories" required className={inputClass} placeholder="Es. Spiagge" />
        <datalist id="kw-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label="Parole chiave" hint="Separate da virgola o a capo">
        <input name="keywords" required className={inputClass} placeholder="spiaggia, mare, lido" />
      </Field>
      <SubmitButton>Aggiungi</SubmitButton>
      <div className="md:col-span-3">
        <ActionMessage state={state} />
      </div>
    </form>
  );
}

export function RenameCategory({ category }: { category: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(renameCategoryAction.bind(null, category), initialState);
  if (!editing) {
    return (
      <div>
        <h2 className="font-display text-xl">{category}</h2>
        <button type="button" onClick={() => setEditing(true)} className="text-xs text-lagoon-700 hover:underline">
          Rinomina
        </button>
        <ActionMessage state={state} />
      </div>
    );
  }
  return (
    <form action={async (fd) => { action(fd); setEditing(false); }} className="flex gap-2">
      <input name="name" defaultValue={category} autoFocus className={`${inputClass} h-9`} />
      <SubmitButton>OK</SubmitButton>
    </form>
  );
}
