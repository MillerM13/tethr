"use client";
import { useEffect } from "react";

const TEXT_FIELD = "textarea, input:not([type]), input[type='text'], input[type='search']";

// Things that must keep their own press-and-drag behaviour
const KEEP =
    "[draggable='true'], select, input[type='range'], .react-flow__handle, .react-flow__resize-control, .tt-keep-nodrag";

// Set while a node drag is happening, so the click that ends it doesn't also
// press whatever button the pointer was over (like a calendar day)
let justDragged = false;

// The text box you were typing in when a drag started, so typing picks up where it left off
type Typing = { el: HTMLInputElement | HTMLTextAreaElement; start: number | null; end: number | null; nodeId?: string };
let resume: Typing | null = null;
// Where you were typing at the moment you pressed (pressing elsewhere moves focus before a drag starts)
let atPress: Typing | null = null;

function typingNow(): Typing | null {
    const el = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
    const owner = el?.closest<HTMLElement>(".react-flow__node");
    if (!el || !owner || !el.matches(TEXT_FIELD)) return null;
    return { el, start: el.selectionStart, end: el.selectionEnd, nodeId: owner.dataset.id };
}

// True while any node is being dragged
let dragging = false;
export const isDraggingNode = () => dragging;

// The node the last press landed on (if any)
let pressedNode: string | undefined;
export const lastPressedNode = () => pressedNode;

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
            atPress = typingNow();
            pressedNode = (e.target as HTMLElement | null)?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
            if (e.button !== 0) return;
            const target = e.target as HTMLElement | null;
            const node = target?.closest(".react-flow__node");
            if (!target || !node) return;
            if (target.closest(KEEP)) return;

            // Already typing in a multi-line box (a note's body): dragging selects text, like any editor.
            // A one-line box (title, checklist item) you're typing in can still drag the node.
            const field = target.closest<HTMLElement>(TEXT_FIELD);
            if (field && document.activeElement === field && field.tagName === "TEXTAREA") return;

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
export function onNodeDragStarted(_e: unknown, node: { id: string }) {
    justDragged = true;
    dragging = true;
    // Hide the text cursor while dragging, but remember it if you were typing in this node
    // (only if you were typing before you pressed; pressing on a text box to drag doesn't count)
    resume = atPress && atPress.nodeId === node.id ? atPress : null;
    const el = document.activeElement as HTMLElement | null;
    if (el?.closest(".react-flow__node") && el.matches(TEXT_FIELD)) el.blur();
}

// Called when a node drag ends: put the cursor back where you were typing,
// so you can keep going (and your keys don't land on the canvas shortcuts)
export function onNodeDragStopped() {
    dragging = false;
    const r = resume;
    resume = null;
    if (!r) return;
    requestAnimationFrame(() => {
        if (!r.el.isConnected) return;
        r.el.focus({ preventScroll: true });
        try {
            if (r.start !== null && r.end !== null) r.el.setSelectionRange(r.start, r.end);
        } catch {
            // some inputs don't support selection ranges
        }
    });
}
