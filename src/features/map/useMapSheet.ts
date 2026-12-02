import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";

const peekHeight = 148;
const mapStrip = 130;
const snaps = ["peek", "half", "full"] as const;
type Snap = (typeof snaps)[number];
function snapHeights(height: number) {
  const available = Math.max(0, height - 80);
  const peek = Math.min(peekHeight, available);
  const half = Math.min(available, Math.max(peek, height / 2));
  const full = Math.min(available, Math.max(half, height - mapStrip));
  return { peek, half, full };
}

export function useMapSheet(scene: RefObject<HTMLDivElement | null>, sheet: RefObject<HTMLElement | null>) {
  const [snap, setSnap] = useState<Snap>("peek");
  const [sceneHeight, setSceneHeight] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointer: number; start: number; initial: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const element = scene.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSceneHeight(element.clientHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [scene]);

  function beginDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || !sheet.current) return;
    suppressClick.current = false;
    const initial = sheet.current.offsetHeight + parseFloat(getComputedStyle(sheet.current).marginTop);
    drag.current = { pointer: event.pointerId, start: event.clientY, initial, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.pointer || !scene.current) return;
    const movement = gesture.start - event.clientY;
    if (!gesture.moved && Math.abs(movement) < 6) return;
    if (!gesture.moved) setDragging(true);
    gesture.moved = true;
    const { peek, full } = snapHeights(scene.current.clientHeight);
    const height = Math.max(peek, Math.min(full, gesture.initial + movement));
    scene.current.style.setProperty("--drag-height", `${height}px`);
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.pointer) return;
    drag.current = null;
    suppressClick.current = gesture.moved;
    setDragging(false);
    scene.current?.style.removeProperty("--drag-height");
    if (!gesture.moved || event.type !== "pointerup" || !scene.current) return;

    const { peek, half, full } = snapHeights(scene.current.clientHeight);
    const final = gesture.initial + gesture.start - event.clientY;
    setSnap(final < (peek + half) / 2 ? "peek" : final < (half + full) / 2 ? "half" : "full");
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = snaps.indexOf(snap);
    switch (event.key) {
      case "ArrowUp": setSnap(snaps[Math.min(2, index + 1)]); break;
      case "ArrowDown": setSnap(snaps[Math.max(0, index - 1)]); break;
      case "Home": setSnap("peek"); break;
      case "End": setSnap("full"); break;
      default: return;
    }
    event.preventDefault();
  }

  return {
    snap, setSnap, dragging,
    height: sceneHeight ? snapHeights(sceneHeight)[snap] : peekHeight,
    handle: {
      onPointerDown: beginDrag, onPointerMove: moveDrag, onPointerUp: finishDrag,
      onPointerCancel: finishDrag, onLostPointerCapture: finishDrag, onKeyDown,
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (!suppressClick.current || event.detail === 0) setSnap(snaps[(snaps.indexOf(snap) + 1) % snaps.length]);
        suppressClick.current = false;
      },
    },
  };
}
