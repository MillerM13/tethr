"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { useReactFlow, type Node, type Viewport } from "@xyflow/react";
import { ChevronLeft, ChevronRight, Eye, EyeOff, GripVertical, Play, RotateCcw, X } from "lucide-react";
import { describeNode } from "@/lib/nodeText";
import { stuckTo } from "@/lib/tidy";
import {
    clearSlideOrder,
    loadPresentOptions,
    savePresentOptions,
    slideOrder,
    withSlideOrder,
    type PresentOptions,
} from "@/lib/presentation";
import { KindIcon } from "./nodes/farCard";
import { accentOf } from "./contextMenu";

type SetNodes = Dispatch<SetStateAction<Node[]>>;
type Kind = "checklist" | "note" | "calendar" | "kanban" | "sticky";
const KINDS = new Set(["checklist", "note", "calendar", "kanban", "sticky"]);

// Same colors as each node type's accent in ui.css (or the node's own custom color)
const TYPE_ACCENT: Record<string, string> = {
    checklist: "light-dark(#6366f1, #818cf8)",
    note: "light-dark(#d97706, #fbbf24)",
    calendar: "light-dark(#0891b2, #22d3ee)",
    kanban: "light-dark(#16a34a, #4ade80)",
    sticky: "light-dark(#eab308, #facc15)",
};

function NodeBadge({ node }: { node: Node }) {
    const style = { display: "inline-flex", "--n-accent": accentOf(node) ?? TYPE_ACCENT[node.type ?? ""] } as CSSProperties;
    return (
        <span style={style}>
            {KINDS.has(node.type ?? "") ? <KindIcon kind={node.type as Kind} /> : <span className="tt-kind-icon" />}
        </span>
    );
}

// ---------------------------------------------------------------------------
// The side panel: choose which nodes are slides, drag to reorder, set options
// ---------------------------------------------------------------------------
export function PresentPanel({
    nodes,
    setNodes,
    onFly,
    onStart,
    onClose,
}: {
    nodes: Node[];
    setNodes: SetNodes;
    onFly: (id: string) => void;
    onStart: (options: PresentOptions) => void;
    onClose: () => void;
}) {
    const { slides, skipped } = useMemo(() => slideOrder(nodes), [nodes]);
    const [options, setOptions] = useState<PresentOptions>(loadPresentOptions);
    const [dragId, setDragId] = useState<string | null>(null);
    const [overIndex, setOverIndex] = useState<number | null>(null);

    const ids = slides.map((n) => n.id);
    const save = (next: string[]) => setNodes((ns) => withSlideOrder(ns, next));
    const setOption = (key: keyof PresentOptions, value: boolean) => {
        const next = { ...options, [key]: value };
        setOptions(next);
        savePresentOptions(next);
    };

    function drop(index: number) {
        if (!dragId) return;
        const next = ids.filter((id) => id !== dragId);
        const from = ids.indexOf(dragId);
        next.splice(from !== -1 && from < index ? index - 1 : index, 0, dragId);
        save(next);
        setDragId(null);
        setOverIndex(null);
    }

    // Close with Escape
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    return (
        <aside className="tt-present-panel" aria-label="Presentation order">
            <div className="tt-present-head">
                <div>
                    <div className="tt-present-title">Presentation</div>
                    <div className="tt-present-sub">Drag to reorder. Click a slide to preview it.</div>
                </div>
                <button className="tt-icon-btn" onClick={onClose} aria-label="Close presentation panel">
                    <X size={16} />
                </button>
            </div>

            <div className="tt-present-options">
                {(
                    [
                        ["overviewFirst", "Start with an overview"],
                        ["overviewLast", "End with an overview"],
                        ["dimOthers", "Dim the other nodes"],
                    ] as [keyof PresentOptions, string][]
                ).map(([key, label]) => (
                    <label key={key} className="tt-present-option">
                        <span>{label}</span>
                        <button
                            role="switch"
                            aria-checked={options[key]}
                            aria-label={label}
                            className={`tt-switch${options[key] ? " on" : ""}`}
                            onClick={() => setOption(key, !options[key])}
                        >
                            <span />
                        </button>
                    </label>
                ))}
            </div>

            <div className="tt-present-section">
                <span>Slides · {slides.length}</span>
                <button className="tt-link" onClick={() => setNodes((ns) => clearSlideOrder(ns))} title="Every node, top to bottom, left to right">
                    <RotateCcw size={12} /> Reading order
                </button>
            </div>

            <ol className="tt-present-list" onDragOver={(e) => e.preventDefault()}>
                {options.overviewFirst && <li className="tt-present-fixed">Overview of the whole canvas</li>}
                {slides.map((n, i) => {
                    const info = describeNode(n);
                    return (
                        <li
                            key={n.id}
                            draggable
                            onDragStart={(e) => {
                                setDragId(n.id);
                                e.dataTransfer.effectAllowed = "move";
                                e.dataTransfer.setData("text/plain", n.id);
                            }}
                            onDragEnd={() => {
                                setDragId(null);
                                setOverIndex(null);
                            }}
                            onDragOver={(e) => {
                                e.preventDefault();
                                const r = e.currentTarget.getBoundingClientRect();
                                setOverIndex(e.clientY < r.top + r.height / 2 ? i : i + 1);
                            }}
                            onDrop={(e) => {
                                e.preventDefault();
                                drop(overIndex ?? i);
                            }}
                            className={`tt-present-row${dragId === n.id ? " dragging" : ""}${overIndex === i ? " drop-before" : ""}${
                                overIndex === i + 1 && i === slides.length - 1 ? " drop-after" : ""
                            }`}
                        >
                            <GripVertical size={14} className="tt-present-grip" />
                            <span className="tt-present-num">{i + 1}</span>
                            <button className="tt-present-main" onClick={() => onFly(n.id)} title="Preview this slide">
                                <NodeBadge node={n} />
                                <span className="tt-present-text">
                                    <span className="tt-present-name">{info.title}</span>
                                    <span className="tt-present-kind">{info.kind}</span>
                                </span>
                            </button>
                            <button
                                className="tt-icon-btn tt-present-eye"
                                onClick={() => save(ids.filter((id) => id !== n.id))}
                                aria-label={`Skip ${info.title}`}
                                title="Skip this node"
                            >
                                <EyeOff size={14} />
                            </button>
                        </li>
                    );
                })}
                {slides.length === 0 && <li className="tt-present-empty">Add a node below to present it.</li>}
                {options.overviewLast && slides.length > 0 && <li className="tt-present-fixed">Overview again to finish</li>}
            </ol>

            {skipped.length > 0 && (
                <>
                    <div className="tt-present-section">
                        <span>Skipped · {skipped.length}</span>
                    </div>
                    <ul className="tt-present-list skipped">
                        {skipped.map((n) => {
                            const info = describeNode(n);
                            return (
                                <li key={n.id} className="tt-present-row">
                                    <button className="tt-present-main" onClick={() => onFly(n.id)} title="Preview">
                                        <NodeBadge node={n} />
                                        <span className="tt-present-text">
                                            <span className="tt-present-name">{info.title}</span>
                                            <span className="tt-present-kind">{info.kind}</span>
                                        </span>
                                    </button>
                                    <button
                                        className="tt-icon-btn tt-present-eye"
                                        onClick={() => save([...ids, n.id])}
                                        aria-label={`Add ${info.title}`}
                                        title="Add back at the end"
                                    >
                                        <Eye size={14} />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}

            <button className="tt-btn tt-btn-primary tt-present-start" disabled={slides.length === 0} onClick={() => onStart(options)}>
                <Play size={15} /> Start presenting
                <kbd>P</kbd>
            </button>
        </aside>
    );
}

// ---------------------------------------------------------------------------
// Presenting: fullscreen, everything else hidden, the camera flies slide to slide
// ---------------------------------------------------------------------------
type Step = { kind: "overview" } | { kind: "node"; id: string };

export function Presenter({
    nodes,
    setNodes,
    options,
    onExit,
}: {
    nodes: Node[];
    setNodes: SetNodes;
    options: PresentOptions;
    onExit: () => void;
}) {
    const { fitView, getViewport, setViewport } = useReactFlow();
    const [index, setIndex] = useState(0);
    const [chromeVisible, setChromeVisible] = useState(true);
    const [editing, setEditing] = useState(false);
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const before = useRef<Viewport | null>(null);
    const wasFullscreen = useRef(false);

    // The slide list is fixed when presenting starts, so editing a node mid-talk doesn't reshuffle it
    const [steps] = useState<Step[]>(() => {
        const list: Step[] = slideOrder(nodes).slides.map((n) => ({ kind: "node", id: n.id }));
        if (options.overviewFirst) list.unshift({ kind: "overview" });
        if (options.overviewLast) list.push({ kind: "overview" });
        return list;
    });
    const step = steps[index];

    // Sticky notes stuck to the current slide's node come along with it: framed, and not dimmed
    const companionKey = useMemo(() => {
        if (step?.kind !== "node") return "";
        return nodes
            .filter((n) => n.type === "sticky" && n.id !== step.id && stuckTo(n, nodes)?.id === step.id)
            .map((n) => n.id)
            .join(",");
    }, [step, nodes]);

    const exit = useCallback(() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        onExit();
    }, [onExit]);

    // Start: remember the view, clear selection, hide the app's chrome, go fullscreen
    useEffect(() => {
        before.current = getViewport();
        setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)));
        const root = document.documentElement;
        root.classList.add("tt-presenting");
        root.requestFullscreen?.().then(
            () => {
                wasFullscreen.current = true;
                // In fullscreen the browser normally keeps Esc for itself (and leaves fullscreen).
                // Locking it lets a quick Esc just stop typing; holding Esc still leaves fullscreen.
                // Chrome and Edge support this; elsewhere Ctrl+Enter does the same job.
                (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard
                    ?.lock?.(["Escape"])
                    .catch(() => {});
            },
            () => {}
        );
        const onFullscreen = () => {
            // Pressing Esc in fullscreen leaves fullscreen before we ever see the key
            if (wasFullscreen.current && !document.fullscreenElement) exit();
        };
        document.addEventListener("fullscreenchange", onFullscreen);
        return () => {
            document.removeEventListener("fullscreenchange", onFullscreen);
            (navigator as Navigator & { keyboard?: { unlock?: () => void } }).keyboard?.unlock?.();
            root.classList.remove("tt-presenting");
            if (before.current) void setViewport(before.current, { duration: 600 });
        };
        // Runs once when presenting starts and cleans up when it ends
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Fly to the current slide
    useEffect(() => {
        if (!step) return;
        if (step.kind === "overview") {
            void fitView({ duration: 900, interpolate: "smooth", padding: "12%", maxZoom: 1 });
        } else {
            const ids = [step.id, ...(companionKey ? companionKey.split(",") : [])];
            void fitView({ nodes: ids.map((id) => ({ id })), duration: 900, interpolate: "smooth", padding: "14%", maxZoom: 1.6 });
        }
    }, [step, fitView, companionKey]);

    // Going fullscreen (or plugging into a projector) changes the screen size after the
    // first fly-in, so frame the current slide again whenever the window resizes
    useEffect(() => {
        if (!step) return;
        let t: ReturnType<typeof setTimeout> | null = null;
        const refit = () => {
            if (t) clearTimeout(t);
            t = setTimeout(() => {
                if (step.kind === "overview") void fitView({ duration: 250, padding: "12%", maxZoom: 1 });
                else {
                    const ids = [step.id, ...(companionKey ? companionKey.split(",") : [])];
                    void fitView({ nodes: ids.map((id) => ({ id })), duration: 250, padding: "14%", maxZoom: 1.6 });
                }
            }, 120);
        };
        window.addEventListener("resize", refit);
        return () => {
            window.removeEventListener("resize", refit);
            if (t) clearTimeout(t);
        };
    }, [step, fitView, companionKey]);

    const go = useCallback((delta: number) => setIndex((i) => Math.min(steps.length - 1, Math.max(0, i + delta))), [steps.length]);

    // Keys. Capture phase so React Flow (and the canvas shortcuts) never see them.
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const typing = (e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']");
            // Esc or Ctrl+Enter while typing: stop typing and carry on presenting
            if (typing && (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey)))) {
                (e.target as HTMLElement).blur();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            if (e.key === "Escape") {
                exit();
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            // Presentation clickers send PageDown / PageUp, so those always change slides, even mid-typing
            if (e.key === "PageDown" || e.key === "PageUp") {
                if (typing) (e.target as HTMLElement).blur();
                e.preventDefault();
                e.stopPropagation();
                go(e.key === "PageDown" ? 1 : -1);
                return;
            }
            if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
            const next = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key);
            const prev = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key);
            if (!next && !prev && e.key !== "Home" && e.key !== "End") return;
            e.preventDefault();
            e.stopPropagation();
            if (e.key === "Home") setIndex(0);
            else if (e.key === "End") setIndex(steps.length - 1);
            else go(next ? 1 : -1);
        }
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [go, exit, steps.length]);

    // Show a hint while you're typing in a node, so it's clear how to get back to the slides
    useEffect(() => {
        const check = () => {
            const el = document.activeElement as HTMLElement | null;
            setEditing(!!el?.closest(".react-flow__node") && !!el.closest("input, textarea, select, [contenteditable='true']"));
        };
        const later = () => setTimeout(check, 0); // focus has moved by the next tick
        document.addEventListener("focusin", check);
        document.addEventListener("focusout", later);
        return () => {
            document.removeEventListener("focusin", check);
            document.removeEventListener("focusout", later);
        };
    }, []);

    // Leaving a slide (by key or button) also stops any typing in it
    useEffect(() => {
        const el = document.activeElement as HTMLElement | null;
        if (el?.closest(".react-flow__node")) el.blur();
    }, [index]);

    // Controls fade away while you talk and come back when the mouse moves
    useEffect(() => {
        const show = () => {
            setChromeVisible(true);
            if (hideTimer.current) clearTimeout(hideTimer.current);
            hideTimer.current = setTimeout(() => setChromeVisible(false), 2500);
        };
        show();
        window.addEventListener("pointermove", show);
        return () => {
            window.removeEventListener("pointermove", show);
            if (hideTimer.current) clearTimeout(hideTimer.current);
        };
    }, []);

    const current = step?.kind === "node" ? nodes.find((n) => n.id === step.id) : undefined;
    const info = current ? describeNode(current) : null;
    const slideNumber = steps.slice(0, index + 1).filter((s) => s.kind === "node").length;
    const slideTotal = steps.filter((s) => s.kind === "node").length;

    return (
        <>
            {/* Only the current slide's node can be used; on an overview nothing can. Dim the rest if asked. */}
            {step && (
                <style>{
                    step.kind === "node"
                        ? `
                    .tt-presenting .react-flow__node:not([data-id="${CSS.escape(step.id)}"]),
                    .tt-presenting .react-flow__node:not([data-id="${CSS.escape(step.id)}"]) * { pointer-events: none !important; }
                    .tt-presenting .react-flow__node[data-id="${CSS.escape(step.id)}"] { pointer-events: all !important; }
                    ${options.dimOthers ? `
                    .tt-presenting .react-flow__node${[step.id, ...(companionKey ? companionKey.split(",") : [])].map((id) => `:not([data-id="${CSS.escape(id)}"])`).join("")} { opacity: 0.16; filter: saturate(0.5) blur(1.5px); }
                    .tt-presenting .react-flow__edge { opacity: 0.2; }` : ""}`
                        : `.tt-presenting .react-flow__node, .tt-presenting .react-flow__node * { pointer-events: none !important; }`
                }</style>
            )}
            {editing && (
                <div className="tt-present-editing" role="status">
                    Editing · <kbd>Esc</kbd> or <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to get back to your slides
                </div>
            )}
            <div className="tt-present-progress" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />

            {info && (
                <div key={step.kind === "node" ? step.id : "overview"} className={`tt-present-caption${chromeVisible ? "" : " quiet"}`}>
                    <span className="tt-present-caption-kind">{info.kind}</span>
                    <span className="tt-present-caption-title">{info.title}</span>
                </div>
            )}

            <div className={`tt-present-controls${chromeVisible ? "" : " hidden"}`} role="toolbar" aria-label="Presentation controls">
                <button onClick={() => go(-1)} disabled={index === 0} aria-label="Previous slide">
                    <ChevronLeft size={18} />
                </button>
                <span className="tt-present-count">
                    {step?.kind === "overview" ? "Overview" : `${slideNumber} / ${slideTotal}`}
                </span>
                <button onClick={() => go(1)} disabled={index === steps.length - 1} aria-label="Next slide">
                    <ChevronRight size={18} />
                </button>
                <span className="tt-present-divider" />
                <button onClick={exit} aria-label="Exit presentation" title="Exit (Esc)">
                    <X size={16} />
                </button>
            </div>
        </>
    );
}
