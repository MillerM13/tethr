"use client";
import { useEffect } from "react";

const TEXT_FIELD = "textarea, input:not([type]), input[type='text'], input[type='search']";

// Text boxes inside nodes are marked "nodrag" so you can select text while editing.
// That made most of a node impossible to grab. This lets a press on a text box
// that isn't being edited start a drag; a plain click still puts you in the box,
// and once you're editing it behaves like a normal text box again.
export function useDragAnywhere() {
    useEffect(() => {
        function onPointerDown(e: PointerEvent) {
            if (e.button !== 0) return;
            const field = (e.target as HTMLElement | null)?.closest<HTMLElement>(TEXT_FIELD);
            if (!field || !field.closest(".react-flow__node") || document.activeElement === field) return;
            if (!field.classList.contains("nodrag")) return;

            // React Flow checks for "nodrag" when the press starts, so remove it just for this press
            field.classList.remove("nodrag");
            const restore = () => field.classList.add("nodrag");
            field.addEventListener("focus", restore, { once: true });
            window.addEventListener("pointerup", restore, { once: true });
        }
        // Capture phase so this runs before React Flow sees the press
        document.addEventListener("pointerdown", onPointerDown, true);
        return () => document.removeEventListener("pointerdown", onPointerDown, true);
    }, []);
}

// When a drag starts from a text box, drop the text cursor so it doesn't look like you're typing
export function blurIfEditingNode() {
    const el = document.activeElement as HTMLElement | null;
    if (el && el.closest(".react-flow__node") && el.matches(TEXT_FIELD)) el.blur();
}
