"use client";
import {
    useEffect,
    useLayoutEffect,
    useRef,
    type CSSProperties,
    type Dispatch,
    type ReactNode,
    type SetStateAction,
} from "react";
import { useReactFlow, type Node } from "@xyflow/react";
import {
    ArrowDown,
    ArrowUp,
    BringToFront,
    Copy,
    Focus,
    Lock,
    LockOpen,
    Maximize,
    Search,
    Sparkles,
    SendToBack,
    StickyNote,
    Trash2,
    type LucideIcon,
} from "lucide-react";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { duplicateNodes, isLocked, readingOrder, restack, setLocked, type LayerMove } from "@/lib/layers";
import { FIT_ALL } from "@/lib/useFlyTo";

type SetNodes = Dispatch<SetStateAction<Node[]>>;

export const SWATCHES = [
    { name: "Indigo", light: "#4f46e5", dark: "#818cf8" },
    { name: "Sky", light: "#0284c7", dark: "#38bdf8" },
    { name: "Emerald", light: "#059669", dark: "#34d399" },
    { name: "Amber", light: "#d97706", dark: "#fbbf24" },
    { name: "Rose", light: "#e11d48", dark: "#fb7185" },
    { name: "Violet", light: "#7c3aed", dark: "#a78bfa" },
    { name: "Slate", light: "#475569", dark: "#94a3b8" },
];
const swatchValue = (s: (typeof SWATCHES)[number]) => `light-dark(${s.light}, ${s.dark})`;

// Minimap colors per node type (match the accents in ui.css)
const TYPE_COLORS: Record<string, string> = {
    checklist: "#6366f1",
    note: "#f59e0b",
    calendar: "#06b6d4",
    kanban: "#22c55e",
    timer: "#e11d48",
    sticky: "#eab308",
};

export function accentOf(node: Node) {
    return (node.style as Record<string, unknown> | undefined)?.["--n-accent"] as string | undefined;
}

export function minimapColor(node: Node) {
    const swatch = SWATCHES.find((s) => swatchValue(s) === accentOf(node));
    return swatch?.light ?? TYPE_COLORS[node.type ?? ""] ?? "#94a3b8";
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const keys = (shift: boolean, key: string) =>
    isMac ? `⌘${shift ? "⇧" : ""}${key}` : `Ctrl+${shift ? "Shift+" : ""}${key}`;

// Keyboard shortcuts for arranging and navigating
export function useCanvasShortcuts(setNodes: SetNodes, onFly: (id: string) => void) {
    const { fitView, getNodes, zoomIn, zoomOut, zoomTo } = useReactFlow();
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const target = e.target as HTMLElement | null;
            if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
            if (document.documentElement.classList.contains("tt-presenting")) return; // presenting has its own keys
            const mod = e.ctrlKey || e.metaKey;
            const selected = getNodes().filter((n) => n.selected);
            const ids = selected.map((n) => n.id);
            const layer = (move: LayerMove) => setNodes((ns) => restack(ns, ids, move));

            if (mod && e.code === "BracketRight" && ids.length) {
                e.preventDefault();
                layer(e.shiftKey ? "front" : "forward");
            } else if (mod && e.code === "BracketLeft" && ids.length) {
                e.preventDefault();
                layer(e.shiftKey ? "back" : "backward");
            } else if (mod && e.code === "KeyD" && ids.length) {
                e.preventDefault();
                setNodes((ns) => duplicateNodes(ns, ids));
            } else if (!mod && e.shiftKey && e.code === "Digit1") {
                e.preventDefault();
                void fitView(FIT_ALL);
            } else if (!mod && e.shiftKey && e.code === "Digit2" && ids.length) {
                e.preventDefault();
                void fitView({ ...FIT_ALL, maxZoom: 1.2, nodes: selected });
            } else if (!mod && !e.altKey && (e.code === "Equal" || e.code === "NumpadAdd")) {
                e.preventDefault();
                void zoomIn({ duration: 250 });
            } else if (!mod && !e.altKey && (e.code === "Minus" || e.code === "NumpadSubtract")) {
                e.preventDefault();
                void zoomOut({ duration: 250 });
            } else if (!mod && e.shiftKey && e.code === "Digit0") {
                e.preventDefault();
                void zoomTo(1, { duration: 300 });
            } else if (!mod && !e.altKey && e.key === "Tab") {
                // Tab / Shift+Tab hops between nodes like slides
                const all = readingOrder(getNodes());
                if (all.length === 0) return;
                e.preventDefault();
                const at = all.findIndex((n) => n.selected);
                const step = e.shiftKey ? -1 : 1;
                const next = all[at === -1 ? (e.shiftKey ? all.length - 1 : 0) : (at + step + all.length) % all.length];
                setNodes((ns) => ns.map((n) => (n.selected === (n.id === next.id) ? n : { ...n, selected: n.id === next.id })));
                onFly(next.id);
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [setNodes, fitView, getNodes, zoomIn, zoomOut, zoomTo, onFly]);
}

export { Item as MenuItem };

// Shared shell: stays on screen, closes on outside click / Escape / resize
export function MenuShell({ x, y, onClose, children }: { x: number; y: number; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - r.width - 8))}px`;
        el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - r.height - 8))}px`;
    }, [x, y]);

    useEffect(() => {
        const onDown = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Element)) onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("pointerdown", onDown, true);
        window.addEventListener("keydown", onKey);
        window.addEventListener("resize", onClose);
        window.addEventListener("blur", onClose);
        return () => {
            document.removeEventListener("pointerdown", onDown, true);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onClose);
            window.removeEventListener("blur", onClose);
        };
    }, [onClose]);

    return (
        <div
            ref={ref}
            className="tt-ctx"
            role="menu"
            style={{ left: x, top: y }}
            onContextMenu={(e) => e.preventDefault()}
        >
            {children}
        </div>
    );
}

function Item(props: {
    icon: ReactNode;
    label: string;
    hint?: string;
    onClick: () => void;
    danger?: boolean;
    disabled?: boolean;
}) {
    return (
        <button
            role="menuitem"
            className={`tt-ctx-item${props.danger ? " danger" : ""}`}
            onClick={props.onClick}
            disabled={props.disabled}
        >
            {props.icon}
            <span>{props.label}</span>
            {props.hint && <span className="tt-ctx-key">{props.hint}</span>}
        </button>
    );
}

export function NodeMenu({
    node,
    x,
    y,
    setNodes,
    onClose,
    onFly,
    onAddNote,
}: {
    node: Node;
    x: number;
    y: number;
    setNodes: SetNodes;
    onClose: () => void;
    onFly: (id: string) => void;
    onAddNote: (host: Node) => void;
}) {
    const removeNode = useDeleteNode(
        node.id,
        node.type === "kanban" ? "kanban board" : node.type === "sticky" ? "quick note" : (node.type ?? "node")
    );
    const locked = isLocked(node);
    const current = accentOf(node);

    const run = (fn: () => void) => () => {
        fn();
        onClose();
    };
    const layer = (move: LayerMove) => run(() => setNodes((ns) => restack(ns, [node.id], move)));

    const toggleLock = run(() => setNodes((ns) => setLocked(ns, [node.id], !locked)));

    const setColor = (value?: string) =>
        setNodes((ns) =>
            ns.map((n) => {
                if (n.id !== node.id) return n;
                const style = { ...(n.style ?? {}) } as Record<string, unknown>;
                if (value) style["--n-accent"] = value;
                else delete style["--n-accent"];
                return { ...n, style: style as CSSProperties };
            })
        );

    return (
        <MenuShell x={x} y={y} onClose={onClose}>
            <div className="tt-ctx-label">Arrange</div>
            <Item icon={<BringToFront size={15} />} label="Bring to front" hint={keys(true, "]")} onClick={layer("front")} />
            <Item icon={<ArrowUp size={15} />} label="Bring forward" hint={keys(false, "]")} onClick={layer("forward")} />
            <Item icon={<ArrowDown size={15} />} label="Send backward" hint={keys(false, "[")} onClick={layer("backward")} />
            <Item icon={<SendToBack size={15} />} label="Send to back" hint={keys(true, "[")} onClick={layer("back")} />
            <div className="tt-ctx-sep" />
            <Item
                icon={<Copy size={15} />}
                label="Duplicate"
                hint={keys(false, "D")}
                onClick={run(() => setNodes((ns) => duplicateNodes(ns, [node.id])))}
            />
            <Item icon={locked ? <LockOpen size={15} /> : <Lock size={15} />} label={locked ? "Unlock" : "Lock"} onClick={toggleLock} />
            <Item icon={<Focus size={15} />} label="Zoom to node" hint="Shift+2" onClick={run(() => onFly(node.id))} />
            {node.type !== "sticky" && (
                <Item icon={<StickyNote size={15} />} label="Add quick note" hint="S" onClick={run(() => onAddNote(node))} />
            )}
            <div className="tt-ctx-sep" />
            <div className="tt-ctx-label">Color</div>
            <div className="tt-swatches">
                <button
                    className={`tt-swatch tt-swatch-auto${current ? "" : " active"}`}
                    title="Default"
                    aria-label="Default color"
                    onClick={() => setColor(undefined)}
                />
                {SWATCHES.map((s) => (
                    <button
                        key={s.name}
                        className={`tt-swatch${current === swatchValue(s) ? " active" : ""}`}
                        title={s.name}
                        aria-label={s.name}
                        style={{ background: swatchValue(s) }}
                        onClick={() => setColor(swatchValue(s))}
                    />
                ))}
            </div>
            <div className="tt-ctx-sep" />
            <Item
                icon={<Trash2 size={15} />}
                label={locked ? "Unlock to delete" : "Delete"}
                danger
                disabled={locked}
                onClick={run(() => void removeNode())}
            />
        </MenuShell>
    );
}

export type AddOption = { type: string; label: string; icon: LucideIcon; width: number; height: number };

// Right-click on empty canvas: add a node right where you clicked
export function PaneMenu({
    x,
    y,
    options,
    onAdd,
    onFitAll,
    onTidy,
    onSearch,
    onClose,
}: {
    x: number;
    y: number;
    options: AddOption[];
    onAdd: (option: AddOption) => void;
    onFitAll: () => void;
    onTidy: () => void;
    onSearch: () => void;
    onClose: () => void;
}) {
    const run = (fn: () => void) => () => {
        fn();
        onClose();
    };
    return (
        <MenuShell x={x} y={y} onClose={onClose}>
            <div className="tt-ctx-label">Add here</div>
            {options.map((o) => {
                const Icon = o.icon;
                const hint = o.type === "note" ? "N" : o.type === "checklist" ? "C" : o.type === "sticky" ? "S" : undefined;
                return <Item key={o.type} icon={<Icon size={15} />} label={o.label} hint={hint} onClick={run(() => onAdd(o))} />;
            })}
            <div className="tt-ctx-sep" />
            <Item icon={<Sparkles size={15} />} label="Tidy up" hint="Shift+T" onClick={run(onTidy)} />
            <Item icon={<Maximize size={15} />} label="Fit everything" hint="Shift+1" onClick={run(onFitAll)} />
            <Item icon={<Search size={15} />} label="Search" hint={keys(false, "K")} onClick={run(onSearch)} />
        </MenuShell>
    );
}
