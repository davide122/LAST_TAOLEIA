"use client";

import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import type { DragItem, DropTarget } from "./builder-model";

function hitTarget(x: number, y: number): DropTarget | null {
  const element = document.elementFromPoint(x, y);
  const day = element?.closest<HTMLElement>("[data-drop-day]");
  if (!day) return null;
  const stop = element?.closest<HTMLElement>("[data-drop-stop]");
  const key = stop?.dataset.dropStop;
  const bounds = stop?.getBoundingClientRect();
  return { day: Number(day.dataset.dropDay), key, after: bounds ? y > bounds.top + bounds.height / 2 : undefined };
}

export function useBuilderDrag(
  onDrop: (item: DragItem, target: DropTarget, keyboard: boolean) => void,
  keyboardContext: (item: DragItem) => { days: string[][]; day: number; index: number },
) {
  const active = useRef<DragItem | null>(null);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const keyboard = useRef<{ day: number; index: number } | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const [announcement, setAnnouncement] = useState("");

  function finish(destination?: DropTarget | null) {
    if (active.current && destination) onDrop(active.current, destination, !!keyboard.current);
    active.current = null;
    touch.current = null;
    keyboard.current = null;
    setTarget(null);
    setAnnouncement("");
  }

  function keyboardMove(event: KeyboardEvent<HTMLButtonElement>, item: DragItem) {
    const key = event.key;
    const toggle = key === " " || key === "Enter";
    const pending = keyboard.current;
    if (!pending && !toggle) return;
    if (key === "Escape") {
      event.preventDefault();
      finish();
      setAnnouncement("Spostamento annullato.");
      return;
    }
    const arrows = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (!toggle && !arrows.includes(key)) return;
    event.preventDefault();
    const context = keyboardContext(item);
    const cursor = { day: pending?.day ?? context.day, index: pending?.index ?? context.index };
    if (key === "ArrowLeft") cursor.day = Math.max(0, cursor.day - 1);
    if (key === "ArrowRight") cursor.day = Math.min(context.days.length - 1, cursor.day + 1);
    if (pending && cursor.day !== pending.day) cursor.index = context.days[cursor.day].length;
    if (key === "ArrowUp") cursor.index = Math.max(0, cursor.index - 1);
    if (key === "ArrowDown") cursor.index = Math.min(context.days[cursor.day].length, cursor.index + 1);
    const destination = { day: cursor.day, key: context.days[cursor.day][cursor.index] };

    if (toggle && pending) {
      finish(destination);
      return;
    }
    active.current = item;
    keyboard.current = cursor;
    setTarget(destination);
    setAnnouncement(`Giorno ${cursor.day + 1}, posizione ${cursor.index + 1}. Premi Invio per confermare.`);
  }

  return {
    target, announcement,
    handle(item: DragItem) {
      return {
        draggable: true,
        onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => keyboardMove(event, item),
        onBlur: () => { if (keyboard.current) finish(); },
        onDragStart(event: DragEvent<HTMLButtonElement>) {
          active.current = item;
          event.dataTransfer.effectAllowed = item.kind === "stop" ? "move" : "copy";
          event.dataTransfer.setData("text/plain", "Tappa itinerario");
          const card = event.currentTarget.closest<HTMLElement>("[data-drag-card]");
          if (card) event.dataTransfer.setDragImage(card, 16, 20);
        },
        onDragEnd: () => finish(),
        onPointerDown(event: PointerEvent<HTMLButtonElement>) {
          if (keyboard.current) finish();
          if (event.pointerType === "mouse" || !event.isPrimary) return;
          touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        },
        onPointerMove(event: PointerEvent<HTMLButtonElement>) {
          const start = touch.current;
          if (!start || start.id !== event.pointerId) return;
          if (!active.current && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
          active.current = item;
          setTarget(hitTarget(event.clientX, event.clientY));
          if (event.clientY < 60) window.scrollBy(0, -18);
          if (event.clientY > window.innerHeight - 80) window.scrollBy(0, 18);
        },
        onPointerUp(event: PointerEvent<HTMLButtonElement>) {
          if (touch.current?.id !== event.pointerId) return;
          finish(hitTarget(event.clientX, event.clientY));
        },
        onPointerCancel: () => finish(),
        onLostPointerCapture: () => {
          if (touch.current) finish();
        },
      };
    },
    zone: {
      onDragOver(event: DragEvent) {
        if (!active.current || keyboard.current) return;
        const destination = hitTarget(event.clientX, event.clientY);
        if (!destination) {
          setTarget(null);
          return;
        }
        event.preventDefault();
        event.dataTransfer.dropEffect = active.current.kind === "stop" ? "move" : "copy";
        setTarget(destination);
      },
      onDrop(event: DragEvent) {
        if (!active.current) return;
        event.preventDefault();
        finish(hitTarget(event.clientX, event.clientY));
      },
      onDragLeave(event: DragEvent) {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setTarget(null);
      },
    },
  };
}

export type DragHandleProps = ReturnType<ReturnType<typeof useBuilderDrag>["handle"]>;

export function DragHandle({ label, drag }: { label: string; drag: DragHandleProps }) {
  return (
    <button type="button" data-drag-handle aria-label={label} aria-describedby="builder-drag-help" title={label} {...drag}
      className="grid min-h-10 w-7 shrink-0 touch-none cursor-grab place-items-center rounded-lg text-lagoon-700 hover:bg-lagoon-900/5 active:cursor-grabbing">
      <svg viewBox="0 0 16 22" width="12" height="17" aria-hidden fill="currentColor">
        <circle cx="4" cy="4" r="1.5" /><circle cx="12" cy="4" r="1.5" />
        <circle cx="4" cy="11" r="1.5" /><circle cx="12" cy="11" r="1.5" />
        <circle cx="4" cy="18" r="1.5" /><circle cx="12" cy="18" r="1.5" />
      </svg>
    </button>
  );
}
