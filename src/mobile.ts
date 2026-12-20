import { useEffect } from "react";

// Leave vertical lists, editable fields, popovers and horizontal controls alone.
export function useDrawerGesture(
  enabled: boolean,
  collapsed: boolean,
  collapse: (b: boolean) => void,
) {
  useEffect(() => {
    if (!enabled) return;
    let start: Touch | null = null;
    const reset = () => {
      start = null;
    };
    function begin(e: TouchEvent) {
      reset();
      if (
        e.touches.length !== 1 ||
        document.querySelector("dialog[open],:popover-open")
      )
        return;
      const t = e.touches[0];
      if (
        !(e.target instanceof Element) ||
        e.target.closest(
          "input,textarea,select,[contenteditable],.resultAction[data-open=true],.segments,.searchFilters,.offerLine",
        )
      )
        return;
      if (
        collapsed
          ? t.clientX > Math.max(88, Math.min(170, innerWidth * 0.3))
          : !e.target.closest("nav,.dismissNav")
      )
        return;
      start = t;
    }
    function move(e: TouchEvent) {
      if (!start || e.touches.length !== 1) return reset();
      const dx = e.touches[0].clientX - start.clientX,
        dy = Math.abs(e.touches[0].clientY - start.clientY);
      if (dy > 14 && dy > Math.abs(dx)) return reset();
      if ((collapsed ? dx : -dx) > 54 && Math.abs(dx) > dy * 1.7) {
        reset();
        collapse(!collapsed);
      }
    }
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchcancel", reset);
    document.addEventListener("touchend", reset);
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchcancel", reset);
      document.removeEventListener("touchend", reset);
    };
  }, [enabled, collapsed, collapse]);
  useEffect(() => {
    if (!enabled) return;
    const size = matchMedia("(max-width:989px)");
    const change = () => collapse(size.matches);
    size.addEventListener("change", change);
    return () => size.removeEventListener("change", change);
  }, [enabled, collapse]);
}
