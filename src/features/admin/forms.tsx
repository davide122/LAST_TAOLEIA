"use client";

import { confirmAdminNavigation } from "./unsaved";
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
 * A one-button form for destructive or slow actions, with a native confirm.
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
}: {
  action: () => Promise<void | ActionState>;
  children: React.ReactNode;
  confirm?: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  pendingLabel?: string;
  leavesPage?: boolean;
}) {
  return (
    <form
      action={async () => {
        await action();
      }}
      onSubmit={(e) => {
        if ((leavesPage && !confirmAdminNavigation()) || (confirm && !window.confirm(confirm))) e.preventDefault();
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
  if (!state.message) return null;
  return <Notice tone={state.ok ? "success" : "error"}>{state.message}</Notice>;
}
