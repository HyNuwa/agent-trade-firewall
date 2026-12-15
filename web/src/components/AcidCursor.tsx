import { useEffect, useRef } from "react";

/**
 * Custom 32px circular mix-blend-difference cursor with 0.2 lerp follow
 * and 2.5x scale on interactive controls. Disabled on touch / reduced motion.
 */
export function AcidCursor() {
  const cursorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;

    const el = cursorRef.current;
    if (!el) return;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let scale = 1;
    let targetScale = 1;
    let visible = false;
    let rafId = 0;

    const isInteractive = (node: EventTarget | null): boolean => {
      if (!(node instanceof Element)) return false;
      return Boolean(
        node.closest('a, button, summary, input, [role="button"], [role="tab"]'),
      );
    };

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        visible = true;
        el.style.opacity = "1";
      }
      targetScale = isInteractive(e.target) ? 2.5 : 1;
    };

    const onLeave = () => {
      visible = false;
      el.style.opacity = "0";
    };

    const loop = () => {
      currentX += (targetX - currentX) * 0.2;
      currentY += (targetY - currentY) * 0.2;
      scale += (targetScale - scale) * 0.2;
      el.style.transform = `translate3d(${currentX - 16}px, ${currentY - 16}px, 0) scale(${scale})`;
      rafId = window.requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return <div ref={cursorRef} className="nb-custom-cursor" aria-hidden="true" />;
}
