"use client";
import { useEffect } from "react";

const TEXT_FIELD = "textarea, input:not([type]), input[type='text'], input[type='search']";

// Things that must keep their own press-and-drag behaviour
const KEEP =
    "[draggable='true'], select, input[type='range'], .react-flow__handle, .react-flow__resize-control, .tt-keep-nodrag";

// Set while a node drag is happening, so the click that ends it doesn't also
// press whatever button the pointer was over (like a calendar day)
let justDragged = false;

function onScrollbar(el: HTMLElement, e: PointerEvent) {
    const r = el.getBoundingClientRect();
    return e.clientX > r.left + el.clientWidth || e.clientY > r.top + el.clientHeight;
}

// Parts of a node are marked "nodrag" so you can type, click buttons, and scroll.
// That made big nodes like the calendar and kanban only draggable by their edges.
// This lets a press on any of those parts start a node drag once the pointer moves,
// while a plain click still types, checks, or presses the button like before.
export function useDragAnywhere() {
    useEffect(() => {
        function onPointerDown(e: PointerEvent) {
            justDragged = false;
            if (e.button !== 0) return;
            const target = e.target as HTMLElement | null;
            const node = target?.closest(".react-flow__node");
            if (!target || !node) return;
            if (target.closest(KEEP)) return;

            // Already editing this text box: let it select text normally
            const field = target.closest<HTMLElement>(TEXT_FIELD);
            if (field && document.activeElement === field) return;

            // Every "nodrag" between the pointer and the node
            const blockers: HTMLElement[] = [];
            for (let el: HTMLElement | null = target; el && el !== node; el = el.parentElement) {
                if (el.classList.contains("nodrag")) {
                    if (onScrollbar(el, e)) return; // dragging a scrollbar should scroll
                    blockers.push(el);
                }
            }
            if (blockers.length === 0) return;

            // React Flow checks for "nodrag" right after this, when the press starts,
            // so lift it for just that moment and put it back straight after
            for (const el of blockers) el.classList.remove("nodrag");
            setTimeout(() => {
                for (const el of blockers) el.classList.add("nodrag");
            }, 0);
        }

        function onClick(e: MouseEvent) {
            if (!justDragged) return;
            justDragged = false;
            e.stopPropagation();
            e.preventDefault();
        }

        // Capture phase so these run before React Flow and the node's own buttons
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("click", onClick, true);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown, true);
            document.removeEventListener("click", onClick, true);
        };
    }, []);
}

// Called when a node drag starts
export function onNodeDragStarted() {
    justDragged = true;
    // Drop the text cursor so it doesn't look like you're still typing
    const el = document.activeElement as HTMLElement | null;
    if (el && el.closest(".react-flow__node") && el.matches(TEXT_FIELD)) el.blur();
}
