"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ActionState } from "./action-state";
import { Notice } from "./ui";

const ToastContext = createContext<(state: ActionState) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ActionToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActionState | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((state: ActionState) => {
    if (!state.message) return;
    if (timeout.current) clearTimeout(timeout.current);
    setToast({ ...state });
    timeout.current = setTimeout(() => setToast(null), 6_000);
  }, []);
  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current); }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast?.message && <div className="fixed inset-x-4 bottom-20 z-50 flex items-center gap-2 rounded-xl bg-white p-2 shadow-lg sm:inset-x-auto sm:right-6 sm:max-w-sm">
        <Notice tone={toast.ok ? "success" : "error"}>{toast.message}</Notice>
        <button type="button" className="shrink-0 rounded px-2 py-1 text-lg" aria-label="Chiudi notifica" onClick={() => setToast(null)}>×</button>
      </div>}
    </ToastContext.Provider>
  );
}
