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

// The canvas's zoom limits (same as minZoom / maxZoom on <ReactFlow>)
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

// One scroll gesture = wheel events with no gap longer than this (trackpad momentum included).
// A gesture stays with whatever it started on: the canvas keeps moving when you pass over a
// list, and a list keeps scrolling (without dragging the canvas along) when you slide off it.
const GESTURE_GAP = 200;
let gesture: { inNode: boolean; pinch: boolean; until: number } | null = null;

// Is there something between the pointer and this "nowheel" area that can actually scroll
// in the direction of the wheel? (A note with short text has nothing to scroll.)
function hasScrollbarFor(e: WheelEvent, boundary: Element) {
    for (let el = e.target as HTMLElement | null; el; el = el.parentElement) {
        const style = getComputedStyle(el);
        const canY = el.scrollHeight > el.clientHeight + 1 && (/(auto|scroll)/.test(style.overflowY) || el.tagName === "TEXTAREA");
        const canX = el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(style.overflowX);
        if ((canY && e.deltaY !== 0) || (canX && e.deltaX !== 0)) return true;
        if (el === boundary) break;
    }
    return false;
}

// Two-finger scrolling on a trackpad pans the canvas (like Figma), pinching zooms,
// and a mouse wheel zooms. "zoom" and "pan" force one behaviour for everything.
// Over a node: pinching always zooms the canvas, and scrolling scrolls the node only
// where there's actually a scrollbar; anywhere else it acts like the empty canvas.
export function useSmartWheel(target: RefObject<HTMLElement | null>, mode: Mode) {
    const { getViewport, setViewport } = useReactFlow();

    useEffect(() => {
        const el = target.current;
        if (!el) return;

        // Zoom around the pointer, the same amount React Flow would
        function zoomAt(e: WheelEvent, pinch: boolean) {
            const rect = el!.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const { x, y, zoom } = getViewport();
            // Exactly React Flow's step, so zooming feels the same over a node as on the canvas
            const step = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (pinch && isMac ? 10 : 1);
            const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * Math.pow(2, step)));
            if (next === zoom) return;
            void setViewport({ x: px - ((px - x) * next) / zoom, y: py - ((py - y) * next) / zoom, zoom: next });
        }

        function onWheel(e: WheelEvent) {
            const noWheel = (e.target as HTMLElement | null)?.closest(".nowheel");

            // Presenting: the camera stays on the slide. Scrolling inside a node still works.
            if (document.documentElement.classList.contains("tt-presenting")) {
                if (!noWheel || e.ctrlKey || e.metaKey || !hasScrollbarFor(e, noWheel)) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                return;
            }

            const pinch = e.ctrlKey || e.metaKey;
            const scrollable = !!noWheel && !pinch && hasScrollbarFor(e, noWheel);
            const now = performance.now();
            if (!gesture || now > gesture.until || gesture.pinch !== pinch) gesture = { inNode: scrollable, pinch, until: 0 };
            gesture.until = now + GESTURE_GAP;

            if (gesture.inNode) {
                // Started on something with a scrollbar: keep scrolling it, never the canvas
                if (scrollable) return;
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            if (noWheel) {
                // React Flow ignores wheels here, so do what the canvas would do
                e.preventDefault();
                e.stopPropagation();
                if (pinch) return zoomAt(e, true);
                const trackpad = mode === "pan" || (mode === "auto" && looksLikeTrackpad(e));
                if (mode === "zoom" || (!trackpad && !e.shiftKey)) return zoomAt(e, false);
                const dx = trackpad ? e.deltaX : e.deltaY || e.deltaX;
                const dy = trackpad ? e.deltaY : 0;
                const { x, y, zoom } = getViewport();
                void setViewport({ x: x - dx, y: y - dy, zoom });
                return;
            }

            if (pinch) return; // pinch, or Ctrl + scroll: React Flow zooms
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
