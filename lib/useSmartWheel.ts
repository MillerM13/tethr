"use client";
import { useEffect, type RefObject } from "react";
import { useReactFlow } from "@xyflow/react";

type Mode = "auto" | "zoom" | "pan";

// Remember a real mouse wheel for a moment, so one slow notch isn't mistaken for a trackpad
let mouseUntil = 0;

// Trackpads send lots of small, smooth (often fractional or sideways) scroll steps.
// Mouse wheels send big even jumps of about 100.
function looksLikeTrackpad(e: WheelEvent) {
    if (e.deltaMode !== 0) return false; // scrolling by lines or pages is a mouse
    const now = performance.now();
    const big = Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY);
    if (big && e.deltaX === 0) {
        mouseUntil = now + 800;
        return false;
    }
    if (now < mouseUntil) return false;
    return e.deltaX !== 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 50;
}

// Two-finger scrolling on a trackpad pans the canvas (like Figma), pinching zooms,
// and a mouse wheel zooms. "zoom" and "pan" force one behaviour for everything.
export function useSmartWheel(target: RefObject<HTMLElement | null>, mode: Mode) {
    const { getViewport, setViewport } = useReactFlow();

    useEffect(() => {
        const el = target.current;
        if (!el) return;
        function onWheel(e: WheelEvent) {
            // Presenting: the camera stays on the slide. Scrolling inside a node still works.
            if (document.documentElement.classList.contains("tt-presenting")) {
                if (!(e.target as HTMLElement | null)?.closest(".nowheel")) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                return;
            }
            if (e.ctrlKey || e.metaKey) return; // pinch, or Ctrl + scroll: React Flow zooms
            if ((e.target as HTMLElement | null)?.closest(".nowheel")) return; // scrolling inside a node
            if (mode === "zoom") return;

            const mouse = mode === "auto" && !looksLikeTrackpad(e);
            if (mouse && !e.shiftKey) return; // plain mouse wheel: React Flow zooms

            // Pan ourselves so it follows the fingers exactly. Shift + wheel on a mouse pans sideways.
            e.preventDefault();
            e.stopPropagation();
            const dx = mouse ? e.deltaY || e.deltaX : e.deltaX;
            const dy = mouse ? 0 : e.deltaY;
            const { x, y, zoom } = getViewport();
            void setViewport({ x: x - dx, y: y - dy, zoom });
        }
        // Capture phase, and not passive, so this runs before React Flow and can stop the page scrolling
        el.addEventListener("wheel", onWheel, { capture: true, passive: false });
        return () => el.removeEventListener("wheel", onWheel, { capture: true });
    }, [target, mode, getViewport, setViewport]);
}
