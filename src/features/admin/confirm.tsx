"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Our own confirmation dialog: never the browser's alert/confirm/prompt.
 * Call `await askConfirm("Eliminare …?")` from anywhere on the client; the dialog
 * mounts itself the first time, so no provider is needed in the layouts.
 */

export type ConfirmOptions = {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button and focus on "Annulla" first. Guessed from the wording when omitted. */
  danger?: boolean;
};

type Request = ConfirmOptions & { id: number; resolve: (ok: boolean) => void };

const DANGER = /^(eliminar|rimuover|revocar|disabilitar|terminar|annullar|sostituir|perder|uscir)/i;

let queue: Request[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
let root: Root | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function mount() {
  if (root || typeof document === "undefined") return;
  const host = document.createElement("div");
  host.setAttribute("data-taoleia-confirm", "");
  document.body.appendChild(host);
  root = createRoot(host);
  root.render(<ConfirmHost />);
}

export function askConfirm(options: ConfirmOptions | string): Promise<boolean> {
  const opts = typeof options === "string" ? { message: options } : options;
  if (typeof document === "undefined") return Promise.resolve(false);
  mount();
  return new Promise((resolve) => {
    queue = [...queue, { ...opts, danger: opts.danger ?? DANGER.test(opts.message.trim()), id: nextId++, resolve }];
    emit();
  });
}

function settle(id: number, ok: boolean) {
  const request = queue.find((r) => r.id === id);
  queue = queue.filter((r) => r.id !== id);
  emit();
  request?.resolve(ok);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function ConfirmHost() {
  const current = useSyncExternalStore(subscribe, () => queue[0] ?? null, () => null);
  if (!current) return null;
  return <ConfirmDialog key={current.id} request={current} />;
}

function ConfirmDialog({ request }: { request: Request }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    (request.danger ? cancelButton : confirmButton).current?.focus();
  }, [request.danger]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`confirm-${request.id}-title`}
      aria-describedby={`confirm-${request.id}-message`}
      onCancel={(event) => { event.preventDefault(); settle(request.id, false); }}
      onClick={(event) => { if (event.target === dialog.current) settle(request.id, false); }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl bg-sand-50 p-0 text-lagoon-900 shadow-2xl ring-1 ring-lagoon-900/10 backdrop:bg-lagoon-950/40 backdrop:backdrop-blur-sm"
    >
      <div className="space-y-3 p-6">
        <h2 id={`confirm-${request.id}-title`} className="font-display text-xl">
          {request.title ?? (request.danger ? "Sei sicuro?" : "Confermi?")}
        </h2>
        <p id={`confirm-${request.id}-message`} className="whitespace-pre-line text-sm leading-relaxed text-lagoon-800">{request.message}</p>
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-lagoon-900/10 bg-white/60 p-4 sm:flex-row sm:justify-end">
        <button ref={cancelButton} type="button" onClick={() => settle(request.id, false)}
          className="rounded-xl px-4 py-2 text-sm font-semibold text-lagoon-800 ring-1 ring-lagoon-900/15 hover:bg-sand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lagoon-700">
          {request.cancelLabel ?? "Annulla"}
        </button>
        <button ref={confirmButton} type="button" onClick={() => settle(request.id, true)}
          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 ${request.danger ? "bg-red-700 hover:bg-red-800 focus-visible:outline-red-700" : "bg-lagoon-800 hover:bg-lagoon-900 focus-visible:outline-lagoon-800"}`}>
          {request.confirmLabel ?? (request.danger ? "Sì, procedi" : "Conferma")}
        </button>
      </div>
    </dialog>
  );
}
