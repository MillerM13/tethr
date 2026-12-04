"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// A guided tour: the screen dims, a spotlight slides to each part of the app, and a
// popup with an arrow explains it. Some steps wait for you to try the thing (like adding
// a checklist) and move on by themselves.

type Rect = { x: number; y: number; w: number; h: number };
type Side = "top" | "bottom" | "left" | "right";

export type GuideStep = {
    target?: () => Element | null | undefined; // nothing = a centered card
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
            title: "Welcome to tethr 👋",
            body: "A canvas for checklists, notes, calendars and boards. This quick tour shows you where everything is. It takes about a minute.",
        },
        {
            target: $(".tt-dock"),
            side: "top",
            title: "Add things from here",
            body: "Checklists, notes, calendars, kanban boards and quick notes. You can also right-click anywhere on the canvas to add something right there.",
        },
        {
            target: dockButton("Checklist"),
            side: "top",
            title: "Try it: add a checklist",
            body: "Click Checklist to drop one onto the canvas.",
            doThis: "Click Checklist",
            onEnter: () => (checklistsBefore = count(".react-flow__node-checklist")),
            waitFor: () => count(".react-flow__node-checklist") > checklistsBefore,
        },
        {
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
            target: () => [...document.querySelectorAll(".react-flow__node-checklist .react-flow__handle-right")].at(-1),
            side: "right",
            pad: 12,
            title: "Link it to a board",
            body: "Hover a checklist or note to see these dots. Drag from one and let go anywhere on a kanban board: its items become cards you can move between columns.",
        },
        {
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
            title: "Getting around",
            body: (
                <>
                    Drag empty space (or scroll with two fingers) to move. Pinch or <kbd>{mod}</kbd>+scroll to zoom. Zoom far out and every node turns into a summary card; double-click one to fly back in.
                </>
            ),
        },
        {
            target: $(".react-flow__controls"),
            side: "right",
            title: "Zoom controls",
            body: "Zoom in and out, see the zoom level, fit everything on screen, or lock every node in place.",
        },
        {
            target: $(".react-flow__minimap"),
            side: "left",
            title: "Minimap",
            body: "The whole canvas at a glance. Click anywhere on it to fly there.",
        },
        {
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
            target: $(".tt-chip"),
            side: "bottom",
            title: "Your canvases",
            body: "Switch between canvases, make a new one, or start from a template.",
        },
        {
            target: () => document.querySelector(".tt-status") ?? document.querySelector(".tt-topbar .tt-btn-primary"),
            side: "bottom",
            title: "Saving",
            body: "Everything saves by itself as you work. Sign in to keep your canvases in your account and open them anywhere.",
        },
        {
            target: $(".tt-topbar button[aria-label='Settings']"),
            side: "bottom",
            title: "Settings",
            body: "Theme, background, scrolling, and Developer mode, which shows what tethr is doing behind the scenes.",
        },
        {
            title: "You're all set 🎉",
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
    const [index, setIndex] = useState(0);
    const [hole, setHole] = useState<Rect | null>(null);
    const [cardH, setCardH] = useState(180);
    const [doneAt, setDoneAt] = useState(-1); // the interactive step whose action happened
    const card = useRef<HTMLDivElement>(null);
    const step = steps[index];
    const done = doneAt === index;
    const last = index === steps.length - 1;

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
    }, [step]);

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

    // Keep track of the popup's height so it can sit above a target without overlapping it
    useEffect(() => {
        const el = card.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
        ro.observe(el);
        return () => ro.disconnect();
    }, [index]);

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

    // Keys: → / Enter next, ← back, Esc closes (not while typing)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.target as HTMLElement | null)?.closest("input, textarea, [contenteditable='true']")) return;
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowRight" || e.key === "Enter") {
                if (step.waitFor && !done) return;
                go(1);
            } else if (e.key === "ArrowLeft") go(-1);
            else return;
            e.preventDefault();
            e.stopPropagation();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [go, onClose, step, done]);

    const spot = hole && step.target ? hole : null;
    const place = placeCard(spot, cardH, step.side);
    const waiting = !!step.waitFor && !done;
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
            <div
                ref={card}
                key={index}
                className={`tt-guide-card${place.side ? ` from-${place.side}` : ""}`}
                style={{ left: place.left, top: place.top, width: CARD_W, "--arrow": `${place.arrow}px` } as CSSProperties}
            >
                <button className="tt-guide-close" onClick={onClose} aria-label="Close the tour" title="Close the tour">
                    <X size={14} />
                </button>
                <div className="tt-guide-step">
                    {index + 1} of {steps.length}
                </div>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                <div className="tt-guide-dots" aria-hidden>
                    {steps.map((_, i) => (
                        <span key={i} className={i === index ? "on" : i < index ? "past" : ""} />
                    ))}
                </div>
                <div className="tt-guide-actions">
                    {index > 0 && !last ? (
                        <button className="tt-guide-back" onClick={() => go(-1)}>
                            Back
                        </button>
                    ) : (
                        <span />
                    )}
                    {waiting ? (
                        <span className="tt-guide-waiting">
                            {step.doThis}
                            <button onClick={() => go(1)}>Skip</button>
                        </span>
                    ) : done ? (
                        <span className="tt-guide-nice">Nice! ✓</span>
                    ) : (
                        <button className="tt-guide-next" onClick={() => go(1)} autoFocus>
                            {index === 0 ? "Show me around" : last ? "Start using tethr" : "Next"}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
