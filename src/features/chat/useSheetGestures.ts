"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Native-feeling dismissal for a full-screen sheet:
 * - the phone's Back gesture/button (iOS edge swipe, Android back) closes the
 *   sheet instead of leaving Taoleia: opening pushes a history entry;
 * - dragging the sheet down (when its content is scrolled to the top) or
 *   sideways (outside the photo gallery) closes it, following the finger.
 */
export function useSheetGestures(
  sheetRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  ignoreRef?: RefObject<HTMLElement | null>,
) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  // Back gesture closes the sheet.
  useEffect(() => {
    const marker = { taoleiaSheet: Date.now() };
    let pushed = false;
    let poppedByBack = false;
    const onPop = () => {
      if ((history.state as typeof marker | null)?.taoleiaSheet === marker.taoleiaSheet) return;
      poppedByBack = true;
      closeRef.current();
    };
    // Deferred, so a mount that is immediately undone (React dev double-mount) never touches history.
    const timer = setTimeout(() => {
      history.pushState(marker, "");
      pushed = true;
      window.addEventListener("popstate", onPop);
    }, 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", onPop);
      // Closed with the X, the backdrop or a swipe: drop our history entry too.
      if (pushed && !poppedByBack && (history.state as typeof marker | null)?.taoleiaSheet === marker.taoleiaSheet) history.back();
    };
  }, []);

  // Swipe down / sideways to dismiss.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    let start: { x: number; y: number; t: number } | null = null;
    let axis: "x" | "y" | null = null;
    let delta = 0;

    const reset = () => {
      sheet.style.transition = "transform .25s ease-out, opacity .25s ease-out";
      sheet.style.transform = "";
      sheet.style.opacity = "";
    };
    const onStart = (e: TouchEvent) => {
      const target = e.target as Node;
      if (e.touches.length !== 1 || ignoreRef?.current?.contains(target)) { start = null; return; }
      const touch = e.touches[0]!;
      start = { x: touch.clientX, y: touch.clientY, t: performance.now() };
      axis = null;
      delta = 0;
      sheet.style.transition = "none";
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const touch = e.touches[0]!;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!axis) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        const scroller = (e.target as Element).closest?.("[data-sheet-scroll]");
        if (Math.abs(dy) > Math.abs(dx) * 1.2 && dy > 0 && (!scroller || scroller.scrollTop <= 0)) axis = "y";
        else if (Math.abs(dx) > Math.abs(dy) * 1.5) axis = "x";
        else { start = null; return; }
      }
      e.preventDefault();
      delta = axis === "y" ? Math.max(0, dy) : dx;
      sheet.style.transform = axis === "y" ? `translateY(${delta}px)` : `translateX(${delta}px)`;
      sheet.style.opacity = String(1 - Math.min(0.5, Math.abs(delta) / 600));
    };
    const onEnd = () => {
      if (!start || !axis) { start = null; return; }
      const speed = Math.abs(delta) / Math.max(1, performance.now() - start.t);
      start = null;
      if (Math.abs(delta) > 110 || speed > 0.6) {
        sheet.style.transition = "transform .2s ease-in, opacity .2s ease-in";
        sheet.style.transform = axis === "y" ? "translateY(100%)" : `translateX(${delta > 0 ? 100 : -100}%)`;
        sheet.style.opacity = "0";
        setTimeout(() => closeRef.current(), 180);
      } else reset();
    };

    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd);
    sheet.addEventListener("touchcancel", reset);
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", reset);
    };
  }, [sheetRef, ignoreRef]);
}
