"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
    ChevronRight,
    Cloud,
    Layers,
    Link2,
    ListChecks,
    Map as MapIcon,
    MousePointerClick,
    Move,
    PartyPopper,
    Plus,
    Presentation,
    Search,
    Settings,
    Sparkles,
    StickyNote,
    X,
    ZoomIn,
    type LucideIcon,
} from "lucide-react";

// A guided tour: the screen dims, a spotlight slides to each part of the app, and a
// popup with an arrow explains it. Some steps wait for you to try the thing (like adding
// a checklist) and move on by themselves.

type Rect = { x: number; y: number; w: number; h: number };
type Side = "top" | "bottom" | "left" | "right";

export type GuideStep = {
    icon: LucideIcon;
    target?: () => Element | null | undefined; // nothing = a centered card
    rootClass?: string; // added to the page during this step (e.g. to show the link dots)
    title: string;
    body: ReactNode;
    side?: Side; // preferred side for the popup (flips if there's no room)
    pad?: number; // space around the spotlight
    onEnter?: () => void;
    waitFor?: () => boolean; // interactive: moves on when this becomes true
    doThis?: string; // what to do, shown while waiting
};

const CARD_W = 320;
const GAP = 14;

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? "⌘" : "Ctrl";
const $ = (selector: string) => () => document.querySelector(selector);
const dockButton = (label: string) => () =>
    [...document.querySelectorAll(".tt-dock-btn")].find((b) => b.textContent?.trim() === label);
const count = (selector: string) => document.querySelectorAll(selector).length;

// The tour of tethr itself
function tethrSteps(): GuideStep[] {
    let checklistsBefore = 0;
    return [
        {
            icon: Sparkles,
            title: "Welcome to tethr",
            body: "A canvas for checklists, notes, calendars and boards. This quick tour shows you where everything is. It takes about a minute.",
        },
        {
            icon: Plus,
            target: $(".tt-dock"),
            side: "top",
            title: "Add things from here",
            body: "Checklists, notes, calendars, kanban boards and quick notes. You can also right-click anywhere on the canvas to add something right there.",
        },
        {
            icon: MousePointerClick,
            target: dockButton("Checklist"),
            side: "top",
            title: "Try it: add a checklist",
            body: "Click Checklist to drop one onto the canvas.",
            doThis: "Click Checklist below",
            onEnter: () => (checklistsBefore = count(".react-flow__node-checklist")),
            waitFor: () => count(".react-flow__node-checklist") > checklistsBefore,
        },
        {
            icon: ListChecks,
            target: () => [...document.querySelectorAll(".react-flow__node-checklist")].at(-1),
            side: "right",
            pad: 10,
            title: "Your checklist",
            body: (
                <>
                    Give it a title, then type an item and press <kbd>Enter</kbd>. Drag it from anywhere to move it; select it and pull a corner to resize. <b>Right-click</b> it for colors, layering and lock.
                </>
            ),
        },
        {
            icon: Link2,
            rootClass: "tt-guide-show-dots",
            target: () => [...document.querySelectorAll(".react-flow__node-checklist .react-flow__handle-right")].at(-1),
            side: "right",
            pad: 12,
            title: "Link it to a board",
            body: "Hover a checklist or note to see these dots. Drag from one and let go anywhere on a kanban board: its items become cards you can move between columns.",
        },
        {
            icon: StickyNote,
            target: dockButton("Quick note"),
            side: "top",
            title: "Quick notes",
            body: (
                <>
                    Press <kbd>S</kbd> to stick a little note beside whatever you&apos;re working on, like a reminder. Pin it to a node and it moves with it.
                </>
            ),
        },
        {
            icon: Move,
            title: "Getting around",
            body: (
                <>
                    Drag empty space (or scroll with two fingers) to move. Pinch or <kbd>{mod}</kbd>+scroll to zoom. Zoom far out and every node turns into a summary card; double-click one to fly back in.
                </>
            ),
        },
        {
            icon: ZoomIn,
            target: $(".react-flow__controls"),
            side: "right",
            title: "Zoom controls",
            body: "Zoom in and out, see the zoom level, fit everything on screen, or lock every node in place.",
        },
        {
            icon: MapIcon,
            target: $(".react-flow__minimap"),
            side: "left",
            title: "Minimap",
            body: "The whole canvas at a glance. Click anywhere on it to fly there.",
        },
        {
            icon: Search,
            target: $(".tt-search"),
            side: "bottom",
            title: "Search everything",
            body: (
                <>
                    <kbd>{mod}</kbd>+<kbd>K</kbd> finds any node (even text inside checklists and notes) and runs commands like Tidy up or New canvas.
                </>
            ),
        },
        {
            icon: Presentation,
            target: $(".tt-present-split"),
            side: "bottom",
            title: "Present",
            body: (
                <>
                    Turn your canvas into slides: each node becomes a slide and the camera flies between them. The list button sets the order. Shortcut: <kbd>P</kbd>.
                </>
            ),
        },
        {
            icon: Layers,
            target: $(".tt-chip"),
            side: "bottom",
            title: "Your canvases",
            body: "Switch between canvases, make a new one, or start from a template.",
        },
        {
            icon: Cloud,
            target: () => document.querySelector(".tt-status") ?? document.querySelector(".tt-topbar .tt-btn-primary"),
            side: "bottom",
            title: "Saving",
            body: "Everything saves by itself as you work. Sign in to keep your canvases in your account and open them anywhere.",
        },
        {
            icon: Settings,
            target: $(".tt-topbar button[aria-label='Settings']"),
            side: "bottom",
            title: "Settings",
            body: "Theme, background, scrolling, and Developer mode, which shows what tethr is doing behind the scenes.",
        },
        {
            icon: PartyPopper,
            title: "You're all set",
            body: (
                <>
                    Handy keys: <kbd>N</kbd> note, <kbd>C</kbd> checklist, <kbd>S</kbd> quick note, <kbd>Shift</kbd>+<kbd>T</kbd> tidy up, <kbd>{mod}</kbd>+<kbd>Z</kbd> undo. You can take this tour again anytime from <kbd>{mod}</kbd>+<kbd>K</kbd>.
                </>
            ),
        },
    ];
}

function rectOf(el: Element | null | undefined, pad: number): Rect | null {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
}

// Where the popup goes: the preferred side if it fits, otherwise the roomiest one
function placeCard(hole: Rect | null, cardH: number, prefer: Side = "bottom") {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!hole) return { left: (W - CARD_W) / 2, top: (H - cardH) / 2, side: null as Side | null, arrow: 0 };
    const room: Record<Side, number> = {
        top: hole.y - GAP,
        bottom: H - (hole.y + hole.h) - GAP,
        left: hole.x - GAP,
        right: W - (hole.x + hole.w) - GAP,
    };
    const fits = (s: Side) => (s === "top" || s === "bottom" ? room[s] >= cardH + 8 : room[s] >= CARD_W + 8);
    const side = fits(prefer) ? prefer : (["bottom", "top", "right", "left"] as Side[]).filter(fits)[0] ?? prefer;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    let left: number;
    let top: number;
    if (side === "top" || side === "bottom") {
        left = clamp(hole.x + hole.w / 2 - CARD_W / 2, 12, W - CARD_W - 12);
        top = side === "bottom" ? hole.y + hole.h + GAP : hole.y - GAP - cardH;
    } else {
        top = clamp(hole.y + hole.h / 2 - cardH / 2, 12, H - cardH - 12);
        left = side === "right" ? hole.x + hole.w + GAP : hole.x - GAP - CARD_W;
    }
    // Where along the card's edge the arrow sits, pointing at the middle of the spotlight
    const arrow =
        side === "top" || side === "bottom"
            ? clamp(hole.x + hole.w / 2 - left, 18, CARD_W - 18)
            : clamp(hole.y + hole.h / 2 - top, 18, cardH - 18);
    return { left, top, side, arrow };
}

export default function Guide({ onClose }: { onClose: () => void }) {
    const steps = useMemo(() => tethrSteps(), []);
    // `index` is the step we're on (the spotlight moves to it right away); `shown` is the step
    // the popup is showing. Changing steps fades the popup out where it is, then brings it back
    // already in its new spot, so it's never seen half-way with the wrong text or position.
    const [index, setIndex] = useState(0);
    const [shown, setShown] = useState(0);
    const [hole, setHole] = useState<Rect | null>(null);
    const [doneAt, setDoneAt] = useState(-1); // the interactive step whose action happened
    const [, setViewport] = useState(0); // re-render when the window resizes
    const card = useRef<HTMLDivElement>(null);
    const step = steps[index];
    const done = doneAt === index;
    const fading = shown !== index;

    const go = useCallback(
        (delta: number) => {
            const next = index + delta;
            if (next < 0) return;
            if (next >= steps.length) return onClose();
            // Skip steps whose target isn't on screen (like Saving before anything has saved)
            let i = next;
            while (i > 0 && i < steps.length - 1 && steps[i].target && !rectOf(steps[i].target!(), 0)) i += delta > 0 ? 1 : -1;
            setIndex(i);
        },
        [index, steps, onClose]
    );

    // Entering a step
    useEffect(() => {
        step.onEnter?.();
        if (!step.rootClass) return;
        const root = document.documentElement;
        root.classList.add(step.rootClass);
        return () => root.classList.remove(step.rootClass!);
    }, [step]);

    useEffect(() => {
        const onResize = () => setViewport((v) => v + 1);
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // Follow the target as things move (a new node animating in, the window resizing...)
    useEffect(() => {
        let frame = 0;
        const tick = () => {
            // Starting a presentation (P) ends the tour
            if (document.documentElement.classList.contains("tt-presenting")) return onClose();
            const next = step.target ? rectOf(step.target(), step.pad ?? 8) : null;
            setHole((prev) =>
                prev && next && Math.abs(prev.x - next.x) < 0.5 && Math.abs(prev.y - next.y) < 0.5 && Math.abs(prev.w - next.w) < 0.5 && Math.abs(prev.h - next.h) < 0.5
                    ? prev
                    : next
            );
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [step, onClose]);

    // Swap the popup's text once it has faded out
    useEffect(() => {
        if (shown === index) return;
        const t = setTimeout(() => setShown(index), 130);
        return () => clearTimeout(t);
    }, [shown, index]);

    // Put the popup next to what it's pointing at. Done straight on the element (before the
    // browser draws, and again every frame) using its real height, so it's never a frame off.
    // `force` places it exactly (a new step); otherwise it ignores wobbles of a pixel or two,
    // like a button shrinking a little while it's pressed.
    const placeFor = useRef<(force: boolean) => void>(() => {});
    useLayoutEffect(() => {
        const st = steps[shown];
        placeFor.current = (force) => {
            const el = card.current;
            if (!el) return;
            const target = st.target ? rectOf(st.target(), st.pad ?? 8) : null;
            const p = placeCard(target, el.offsetHeight, st.side);
            const side = p.side ?? "center";
            if (!force && el.dataset.side === side && Math.abs(el.offsetLeft - p.left) < 3 && Math.abs(el.offsetTop - p.top) < 3) return;
            el.style.left = `${p.left}px`;
            el.style.top = `${p.top}px`;
            el.style.setProperty("--arrow", `${p.arrow}px`);
            el.dataset.side = side;
        };
        placeFor.current(true);
    }, [steps, shown]);
    // One loop for the whole tour, always using the current step (so an old step can never
    // pull the popup back for a frame), following targets that move
    useEffect(() => {
        let frame = requestAnimationFrame(function loop() {
            placeFor.current(false);
            frame = requestAnimationFrame(loop);
        });
        return () => cancelAnimationFrame(frame);
    }, []);

    // Interactive steps: notice when it's been done, then move on
    useEffect(() => {
        if (!step.waitFor || done) return;
        const t = setInterval(() => {
            if (step.waitFor!()) setDoneAt(index);
        }, 200);
        return () => clearInterval(t);
    }, [step, done, index]);
    useEffect(() => {
        if (!done) return;
        const t = setTimeout(() => go(1), 650);
        return () => clearTimeout(t);
    }, [done, go]);

    // Keys: → / Enter next, ← back, Esc closes (not while typing in a node)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el?.closest("input, textarea, [contenteditable='true']")) return;
            // A right-click menu is open: its keys (Esc closes it) belong to the menu, not the tour
            if (document.querySelector(".tt-ctx")) return;
            // Keys pressed on the tour itself never reach the canvas (no Backspace deleting a node)
            const inTour = !!el?.closest(".tt-guide");
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowRight" || (e.key === "Enter" && !el?.closest("button"))) {
                if (!(step.waitFor && !done)) go(1);
            } else if (e.key === "ArrowLeft") go(-1);
            else {
                if (inTour) e.stopPropagation();
                return;
            }
            e.preventDefault();
            e.stopPropagation();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [go, onClose, step, done]);

    const spot = hole && step.target ? hole : null;
    const waiting = !!step.waitFor && !done;
    // What the popup shows
    const cur = steps[shown];
    const curWaiting = !!cur.waitFor && doneAt !== shown;
    const curDone = doneAt === shown;
    const last = shown === steps.length - 1;
    const W = typeof window === "undefined" ? 0 : window.innerWidth;
    const H = typeof window === "undefined" ? 0 : window.innerHeight;
    // Clicks are blocked everywhere except the spotlight (so interactive steps work)
    const s = spot ?? { x: W / 2, y: H / 2, w: 0, h: 0 };

    return createPortal(
        <div className="tt-guide" role="dialog" aria-label="Guided tour">
            <div className="tt-guide-block" style={{ left: 0, top: 0, width: W, height: Math.max(0, s.y) }} />
            <div className="tt-guide-block" style={{ left: 0, top: s.y + s.h, width: W, height: Math.max(0, H - s.y - s.h) }} />
            <div className="tt-guide-block" style={{ left: 0, top: s.y, width: Math.max(0, s.x), height: s.h }} />
            <div className="tt-guide-block" style={{ left: s.x + s.w, top: s.y, width: Math.max(0, W - s.x - s.w), height: s.h }} />
            <div
                className={`tt-guide-hole${spot ? "" : " none"}${waiting ? " pulse" : ""}`}
                style={{ left: s.x, top: s.y, width: s.w, height: s.h }}
            />
            <div ref={card} className={`tt-guide-card${fading ? " fading" : ""}`} style={{ width: CARD_W }}>
                <div className="tt-guide-progress" aria-hidden>
                    <span style={{ width: `${((shown + 1) / steps.length) * 100}%` }} />
                </div>
                <div className="tt-guide-content" key={shown}>
                    <div className="tt-guide-head">
                        <span className="tt-guide-icon">
                            <cur.icon size={15} strokeWidth={2.2} />
                        </span>
                        <span className="tt-guide-step">
                            {shown === 0 ? "Quick tour" : last ? "Done" : `Step ${shown} of ${steps.length - 2}`}
                        </span>
                        <button className="tt-guide-close" onClick={onClose} aria-label="Close the tour" title="Close the tour (Esc)">
                            <X size={14} />
                        </button>
                    </div>
                    <h3>{cur.title}</h3>
                    <p>{cur.body}</p>
                    <div className="tt-guide-actions">
                        {shown > 0 && !last ? (
                            <button className="tt-guide-back" onClick={() => go(-1)}>
                                Back
                            </button>
                        ) : shown === 0 ? (
                            <button className="tt-guide-back" onClick={onClose}>
                                Not now
                            </button>
                        ) : (
                            <span />
                        )}
                        {curWaiting ? (
                            <span className="tt-guide-waiting">
                                <span className="tt-guide-todo">{cur.doThis}</span>
                                <button onClick={() => go(1)}>Skip</button>
                            </span>
                        ) : curDone ? (
                            <span className="tt-guide-nice">Nice, that&apos;s it</span>
                        ) : (
                            <button className="tt-guide-next" onClick={() => go(1)} autoFocus>
                                {shown === 0 ? "Show me around" : last ? "Start using tethr" : "Next"}
                                {!last && <ChevronRight size={15} strokeWidth={2.4} />}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
