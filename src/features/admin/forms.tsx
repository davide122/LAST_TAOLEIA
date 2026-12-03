"use client";

import { confirmAdminNavigation } from "./unsaved";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef } from "react";
import { askConfirm } from "./confirm";
import { useToast } from "./ActionToast";
import { useFormStatus } from "react-dom";
import { buttonClass, Notice, type ButtonVariant } from "./ui";
import type { ActionState } from "./action-state";

export function SubmitButton({ children, pendingLabel, variant = "primary" }: { children: React.ReactNode; pendingLabel?: string; variant?: ButtonVariant }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant)}>
      {pending ? (pendingLabel ?? "Salvataggio…") : children}
    </button>
  );
}

/**
 * A one-button form for destructive or slow actions, confirmed with our own dialog.
 * `action` is a server action bound to its arguments.
 */
export function ActionButton({
  action,
  children,
  confirm,
  variant = "ghost",
  size = "sm",
  pendingLabel,
  leavesPage,
  successMessage,
}: {
  action: () => Promise<void | ActionState>;
  children: React.ReactNode;
  confirm?: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  pendingLabel?: string;
  leavesPage?: boolean;
  successMessage?: string;
}) {
  const toast = useToast();
  // Set once the dialogs said yes, so the re-submitted form goes through.
  const approved = useRef(false);
  return (
    <form
      action={async () => {
        try {
          const outcome = await action();
          if (outcome) toast(outcome);
          else if (successMessage) toast({ ok: true, message: successMessage });
        } catch (error) {
          unstable_rethrow(error);
          toast({ ok: false, message: "Operazione non riuscita. Riprova." });
        }
      }}
      onSubmit={(e) => {
        if (approved.current) {
          approved.current = false;
          return;
        }
        if (!leavesPage && !confirm) return;
        e.preventDefault();
        const form = e.currentTarget;
        void (async () => {
          if (leavesPage && !(await confirmAdminNavigation())) return;
          if (confirm && !(await askConfirm(confirm))) return;
          approved.current = true;
          form.requestSubmit();
        })();
      }}
      className="inline"
    >
      <InlineSubmit variant={variant} size={size} pendingLabel={pendingLabel}>
        {children}
      </InlineSubmit>
    </form>
  );
}

function InlineSubmit({ children, variant, size, pendingLabel }: { children: React.ReactNode; variant: ButtonVariant; size: "sm" | "md"; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, size)}>
      {pending ? (pendingLabel ?? "…") : children}
    </button>
  );
}

export function ActionMessage({ state }: { state: ActionState }) {
  const toast = useToast();
  useEffect(() => { toast(state); }, [state, toast]);
  if (!state.message) return null;
  return <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>;
}
