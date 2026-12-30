"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
    ControlButton,
    Controls,
    MiniMap,
    ReactFlow,
    ReactFlowProvider,
    addEdge,
    useEdgesState,
    useNodesState,
    useReactFlow,
    type Connection,
    type InternalNode,
    type OnBeforeDelete,
    type OnConnectEnd,
    type Edge,
    type Node,
} from "@xyflow/react";
import { CalendarDays, FileText, Layers, ListChecks, Lock, LockOpen, Maximize, Minus, Plus, SquareKanban, StickyNote, Timer } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./ui.css";
import { MIGRATED_PREFIX } from "@/lib/storageKeys";
import {
    EMPTY_CANVAS,
    cleanForSave,
    cloudStore,
    errorMessage,
    localCanvasesToCopy,
    localStore,
    type CanvasData,
    type CanvasInfo,
    type CanvasStore,
} from "@/lib/store";
import ChecklistNode from "./nodes/checklistNode";
import NoteNode from "./nodes/note";
import CalendarNode from "./nodes/calendarNode";
import KanbanNode from "./nodes/kanbanNode";
import TimerNode from "./nodes/timeNode";
import StickyNode, { editWhenAdded } from "./nodes/stickyNode";
import CanvasNode from "./nodes/canvasNode";
import { NestingProvider } from "./nesting";
import { CANVAS_NODE, childrenOf, copyCanvases, descendantIds, pathTo, referencedCanvasIds, topLevel, withoutNodes, type CanvasNodeData } from "@/lib/nesting";
import TopBar, { type SaveStatus } from "./topBar";
import GridBackground from "./gridBackground";
import CommandPalette from "./commandPalette";
import { NodeMenu, PaneMenu, isMac, minimapColor, useCanvasShortcuts, type AddOption } from "./contextMenu";
import { FIT_ALL, useFlyTo } from "@/lib/useFlyTo";
import { isLocked, setLocked, topZ } from "@/lib/layers";
import { useHistory } from "@/lib/useHistory";
import { useSmartWheel } from "@/lib/useSmartWheel";
import { ZoomPercent, ZoomWatcher } from "./canvasZoom";
import { PresentPanel, Presenter } from "./presentation";
import { loadPresentOptions, slideOrder, type PresentOptions } from "@/lib/presentation";
import { animatePositions, tidyLayout } from "@/lib/tidy";
import TemplatePicker from "./ui/templatePicker";
import type { Template } from "@/lib/templates";
import DevPanel, { reportSave } from "./devPanel";
import Guide from "./guide";
import { onNodeDragStarted, onNodeDragStopped, useDragAnywhere } from "@/lib/useDragAnywhere";
import { LinkEdge, LinkLine, isValidLink, linkTargetAt, linkTo, normalizeLinks, sidesFor } from "@/components/nodes/links";
import { preConfirmed } from "@/lib/deleteConfirm";
import { describeNode } from "@/lib/nodeText";
import { useFromNodes } from "@/lib/useFromNodes";
import { useFollowPinned } from "@/lib/useFollowPinned";

// Every summary card shares one title size, set by the longest word on the canvas,
// so cards side by side (like Monday ... Wednesday) always match. Very long words
// (over 12 letters) are allowed to wrap rather than shrinking everything.
const countSlides = (nodes: Node[]) => slideOrder(nodes).slides.length;

function longestTitleWord(nodes: Node[]) {
    let longest = 6;
    for (const n of nodes) {
        if (n.type === "sticky") continue;
        for (const word of describeNode(n).title.split(/\s+/)) longest = Math.max(longest, Math.min(word.length, 12));
    }
    return longest;
}
import SettingsModal from "./ui/settingsModal";
import AuthModal from "./ui/authModal";
import { AuthProvider, useAuth } from "./auth";
import { SettingsProvider, useSettings } from "./settings";
import { DialogProvider, useDialogs } from "./ui/dialogs";

const nodeTypes = {
    checklist: ChecklistNode,
    note: NoteNode,
    calendar: CalendarNode,
    kanban: KanbanNode,
    sticky: StickyNode,
    timer: TimerNode,
    [CANVAS_NODE]: CanvasNode,
};

// Every link (old saved ones included) is drawn by LinkEdge
const edgeTypes = { default: LinkEdge };

// Must be a constant: a new object on every render would overwrite any
// fitView() that's in progress (that broke "Zoom to node")
const INITIAL_FIT = { maxZoom: 1, padding: "15%" } as const;

const nodeOptions: AddOption[] = [
    { type: "checklist", label: "Checklist", icon: ListChecks, width: 250, height: 250 },
    { type: "note", label: "Note", icon: FileText, width: 250, height: 250 },
    { type: "calendar", label: "Calendar", icon: CalendarDays, width: 360, height: 400 },
    { type: "kanban", label: "Kanban", icon: SquareKanban, width: 560, height: 380 },
    { type: "timer", label: "Timer", icon: Timer, width: 260, height: 300 },
    { type: "sticky", label: "Quick note", icon: StickyNote, width: 200, height: 120 },
    { type: CANVAS_NODE, label: "Canvas", icon: Layers, width: 280, height: 200 },
];

type CanvasInnerProps = {
    canvasId: string;
    store: CanvasStore;
    onStatus: (status: SaveStatus) => void;
    canvases: CanvasInfo[];
    paletteOpen: boolean;
    onOpenPalette: () => void;
    onClosePalette: () => void;
    onSwitchCanvas: (id: string) => void;
    onNewCanvas: () => void;
    onOpenSettings: () => void;
    presentPanelOpen: boolean;
    onOpenPresentPanel: () => void;
    onClosePresentPanel: () => void;
    presenting: PresentOptions | null;
    onStartPresenting: (options: PresentOptions) => void;
    onStopPresenting: () => void;
    onNewFromTemplate: () => void;
    onCreateChildCanvas: (name: string, parentId: string) => Promise<CanvasInfo>;
    onCanvasesRemoved: (ids: string[]) => void;
};

type MenuState = { kind: "node"; id: string; x: number; y: number } | { kind: "pane"; x: number; y: number };

function CanvasInner({
                         canvasId,
                         store,
                         onStatus,
                         canvases,
                         paletteOpen,
                         onOpenPalette,
                         onClosePalette,
                         onSwitchCanvas,
                         onNewCanvas,
                         onOpenSettings,
                         presentPanelOpen,
                         onOpenPresentPanel,
                         onClosePresentPanel,
                         presenting,
                         onStartPresenting,
                         onStopPresenting,
                         onNewFromTemplate,
                         onCreateChildCanvas,
                         onCanvasesRemoved,
                     }: CanvasInnerProps) {
    const { settings, update: updateSetting } = useSettings();
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [loaded, setLoaded] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const { screenToFlowPosition, flowToScreenPosition, setCenter, getZoom, fitView, zoomIn, zoomOut, getNode, getNodes, getEdges, getInternalNode } = useReactFlow();
    const { confirm, toast } = useDialogs();
    const { undo, redo } = useHistory({ nodes, edges, setNodes, setEdges, ready: loaded });
    useDragAnywhere();
    const follow = useFollowPinned(setNodes, getNodes);
    const [menu, setMenu] = useState<MenuState | null>(null);
    // The guided tour (popups that point at each part of the app)
    const [guideOpen, setGuideOpen] = useState(false);
    const startPresenting = useCallback(
        (options: PresentOptions) => {
            setMenu(null);
            setGuideOpen(false);
            onStartPresenting(options);
        },
        [onStartPresenting]
    );

    // P starts presenting (when you're not typing somewhere)
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (presenting || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== "p") return;
            if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
            e.preventDefault();
            startPresenting(loadPresentOptions());
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [presenting, startPresenting]);

    // Every way of starting (P, the top button, the slide list, Ctrl+K) lands here:
    // with nothing to show, say why instead of opening an empty presentation
    const slideCount = useFromNodes(countSlides);
    useEffect(() => {
        if (!presenting || slideCount > 0) return;
        onStopPresenting();
        toast(nodes.length === 0 ? "Add a node to present it" : "Every slide is skipped · open the slide list to include some", "error");
    }, [presenting, slideCount, nodes.length, onStopPresenting, toast]);
    const flowRef = useRef<HTMLDivElement>(null);
    const titleLongest = useFromNodes(longestTitleWord);
    useSmartWheel(flowRef, settings.wheel);
    const allLocked = nodes.length > 0 && nodes.every(isLocked);

    // Every way of deleting nodes (Backspace, Delete, trash buttons, menus) asks first,
    // unless it was already confirmed or the setting is off
    const onBeforeDelete: OnBeforeDelete = useCallback(
        async ({ nodes: doomed }) => {
            if (doomed.length === 0 || !settings.confirmDelete) return true;
            if (doomed.every((n) => preConfirmed.has(n.id))) return true;
            const what = doomed.length === 1 ? `this ${describeNode(doomed[0]).kind.toLowerCase()}` : `${doomed.length} nodes`;
            return confirm({
                title: `Delete ${what}?`,
                message: "You can bring it back with Ctrl+Z.",
                confirmLabel: "Delete",
                danger: true,
            });
        },
        [confirm, settings.confirmDelete]
    );
    const flyTo = useFlyTo();
    const closeMenu = useCallback(() => setMenu(null), []);
    const menuNode = menu?.kind === "node" ? nodes.find((n) => n.id === menu.id) : undefined;
    useCanvasShortcuts(setNodes, flyTo);

    const lastJson = useRef("");
    const pending = useRef<CanvasData | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Load this canvas from wherever it lives
    useEffect(() => {
        let cancelled = false;
        store
            .load(canvasId)
            .then((data) => {
                if (cancelled) return;
                setNodes(data.nodes);
                setEdges(normalizeLinks(data.nodes, data.edges));
                lastJson.current = JSON.stringify(cleanForSave(data));
                setLoaded(true);
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err));
            });
        return () => {
            cancelled = true;
        };
    }, [store, canvasId, setNodes, setEdges]);

    // Save now (skips if nothing actually changed since the last save)
    const flush = useCallback(async () => {
        if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
        const data = pending.current;
        if (!data) return;
        pending.current = null;
        const json = JSON.stringify(data);
        if (json === lastJson.current) return;
        onStatus("saving");
        const started = performance.now();
        try {
            await store.save(canvasId, data);
            lastJson.current = json;
            onStatus("saved");
            reportSave({ at: Date.now(), bytes: json.length, ms: Math.round(performance.now() - started), where: store.kind, ok: true });
        } catch {
            onStatus("error");
            reportSave({ at: Date.now(), bytes: json.length, ms: Math.round(performance.now() - started), where: store.kind, ok: false });
        }
    }, [store, canvasId, onStatus]);

    const flushRef = useRef(flush);
    useEffect(() => {
        flushRef.current = flush;
    });

    // Save a moment after the last edit
    useEffect(() => {
        if (!loaded) return;
        pending.current = cleanForSave({ nodes, edges });
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            void flushRef.current();
        }, store.debounceMs);
    }, [nodes, edges, loaded, store]);

    // When you leave a canvas, inner canvases whose Canvas node was deleted are deleted too.
    // Waiting until you leave (instead of deleting right away) is what lets Ctrl+Z bring a
    // deleted Canvas node back with everything inside it.
    const sweepRef = useRef(() => {});
    useEffect(() => {
        sweepRef.current = () => {
            if (!loaded || loadError) return; // never judge from a canvas that didn't finish loading
            const keep = referencedCanvasIds(nodes);
            const orphans = childrenOf(canvases, canvasId)
                .filter((c) => !keep.has(c.id))
                .map((c) => c.id);
            if (orphans.length === 0) return;
            void Promise.all(orphans.map((id) => store.remove(id)))
                .then(() => onCanvasesRemoved(orphans))
                .catch(() => {});
        };
    });

    // Save anything still waiting when this canvas closes or the tab is left
    useEffect(() => {
        const onLeave = () => {
            void flushRef.current();
        };
        window.addEventListener("beforeunload", onLeave);
        return () => {
            window.removeEventListener("beforeunload", onLeave);
            void flushRef.current();
            sweepRef.current();
        };
    }, []);

    // One link per pair, attached to the sides that face each other
    const onConnect = useCallback(
        (connection: Connection) =>
            setEdges((eds) => {
                if (eds.some((e) => e.source === connection.source && e.target === connection.target)) return eds;
                const sides = sidesFor(getNode(connection.source), getNode(connection.target));
                return addEdge({ ...connection, ...sides }, eds);
            }),
        [setEdges, getNode]
    );

    // Dropping a line anywhere on a node it can link to connects it, not just on the small dot
    const onConnectEnd: OnConnectEnd = useCallback(
        (event, state) => {
            if (state.isValid || !state.fromNode) return; // landed on a dot: onConnect already ran
            const pt = "changedTouches" in event ? event.changedTouches[0] : event;
            if (!pt) return;
            const p = screenToFlowPosition({ x: pt.clientX, y: pt.clientY });
            const all = getNodes()
                .map((n) => getInternalNode(n.id))
                .filter((n): n is InternalNode => !!n);
            const to = linkTargetAt(p, state.fromNode, state.fromHandle?.type, all);
            if (to) onConnect(linkTo(state.fromNode, state.fromHandle?.type, to));
        },
        [screenToFlowPosition, getNodes, getInternalNode, onConnect]
    );

    // `at` is a canvas position to center the node on; defaults to the middle of the screen
    function addNode({ type, width, height }: AddOption, at?: { x: number; y: number }, data: Record<string, unknown> = {}) {
        const center =
            at ??
            screenToFlowPosition({
                x: window.innerWidth / 2,
                y: window.innerHeight / 2,
            });

        const offset = at ? 0 : (nodes.length % 5) * 24;

        const newNode: Node = {
            id: crypto.randomUUID(),
            type,
            // Subtract half the size so the node's center lands on the view's center
            position: { x: center.x - width / 2 + offset, y: center.y - height / 2 + offset },
            data,
            style: { width, height },
        };
        // A new quick note opens ready to type, however it was added
        if (type === "sticky") editWhenAdded(newNode.id);
        // New nodes always land on top of anything you've rearranged
        setNodes((current) => [...current, { ...newNode, zIndex: topZ(current) + 1 }]);
        return newNode.id;
    }

    // A Canvas node comes with its own new canvas inside it; every other node is added right away
    async function addFromOption(option: AddOption, at?: { x: number; y: number }) {
        if (option.type !== CANVAS_NODE) {
            addNode(option, at);
            return;
        }
        try {
            const inner = await onCreateChildCanvas("Untitled canvas", canvasId);
            const data: CanvasNodeData = { canvasId: inner.id };
            addNode(option, at, data);
        } catch (err) {
            toast(errorMessage(err), "error");
        }
    }

    // ---- Quick capture: N / C at the mouse, or paste text straight onto the canvas ----
    const pointer = useRef<{ x: number; y: number } | null>(null);
    useEffect(() => {
        const el = flowRef.current;
        if (!el) return;
        const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY });
        const leave = () => (pointer.current = null);
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        return () => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerleave", leave);
        };
    }, [loaded]);

    // A quick note about a node: right beside it (stacked under any it already has),
    // and the camera nudges over if that's off screen
    function addStickyFor(host: Node) {
        const option = nodeOptions.find((o) => o.type === "sticky")!;
        const all = getNodes();
        const sizeOf = (n: Node) => ({
            w: n.measured?.width ?? (Number(n.style?.width) || 250),
            h: n.measured?.height ?? (Number(n.style?.height) || 250),
        });
        const hw = sizeOf(host).w;
        // Is this spot (top-left x, y) free of other nodes?
        const free = (x: number, y: number) =>
            !all.some((n) => {
                if (n.id === host.id) return false;
                const { w, h } = sizeOf(n);
                return x < n.position.x + w && n.position.x < x + option.width && y < n.position.y + h && n.position.y < y + option.height;
            });
        // Right of the node, stacking down past any notes already there; else the left side
        const sides = [host.position.x + hw + 16, host.position.x - option.width - 16];
        let spot = { x: sides[0], y: host.position.y };
        search: for (let k = 0; k < 6; k++) {
            for (const x of sides) {
                const y = host.position.y + k * (option.height + 12);
                if (free(x, y)) {
                    spot = { x, y };
                    break search;
                }
            }
        }
        const at = { x: spot.x + option.width / 2, y: spot.y + option.height / 2 };
        addNode(option, at, { attachedTo: host.id });
        const corner = flowToScreenPosition({ x: at.x + option.width / 2 + 24, y: at.y + option.height / 2 + 24 });
        const start = flowToScreenPosition({ x: at.x - option.width / 2 - 24, y: at.y - option.height / 2 - 24 });
        if (corner.x > window.innerWidth || corner.y > window.innerHeight - 90 || start.x < 0 || start.y < 70) {
            void setCenter(at.x, at.y, { zoom: getZoom(), duration: 400 });
        }
    }

    // The node you're "on": the one you're typing in, else the selected one, else the one under the mouse
    function currentNode(): Node | undefined {
        const all = getNodes();
        const typingIn = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
        const selected = all.filter((n) => n.selected);
        let underMouse: string | undefined;
        if (pointer.current) {
            underMouse = document
                .elementFromPoint(pointer.current.x, pointer.current.y)
                ?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
        }
        const id = typingIn ?? (selected.length === 1 ? selected[0].id : undefined) ?? underMouse;
        const node = id ? all.find((n) => n.id === id) : undefined;
        return node && node.type !== "sticky" ? node : undefined;
    }

    function quickAdd(type: "note" | "checklist" | "sticky", data: Record<string, unknown> = {}, focus = true) {
        if (type === "sticky") {
            const host = currentNode();
            if (host) {
                addStickyFor(host);
                return "";
            }
        }
        const option = nodeOptions.find((o) => o.type === type)!;
        const at = pointer.current ? screenToFlowPosition(pointer.current) : undefined;
        const id = addNode(option, at, data);
        if (focus && type !== "sticky") {
            // Put the cursor in the new node's title, selected, so you can just start typing
            setTimeout(() => {
                const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
                    `.react-flow__node[data-id="${CSS.escape(id)}"] .tt-node-body :is(input:not([type]), textarea)`
                );
                field?.focus();
                field?.select();
            }, 80);
        }
        return id;
    }
    const quickAddRef = useRef(quickAdd);
    useEffect(() => {
        quickAddRef.current = quickAdd;
    });

    useEffect(() => {
        const busy = (t: EventTarget | null) =>
            !!(t as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']") ||
            document.documentElement.classList.contains("tt-presenting");
        const onKey = (e: KeyboardEvent) => {
            // Ctrl+Shift+S (Cmd+Shift+S): a quick note about the node you're in, even mid-typing
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === "KeyS") {
                if (document.documentElement.classList.contains("tt-presenting")) return;
                if ((e.target as HTMLElement | null)?.closest("[role='dialog']")) return;
                e.preventDefault();
                quickAddRef.current("sticky");
                return;
            }
            if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || busy(e.target)) return;
            const k = e.key.toLowerCase();
            const type = k === "n" ? "note" : k === "c" ? "checklist" : k === "s" ? "sticky" : null;
            if (!type) return;
            e.preventDefault();
            quickAddRef.current(type);
        };
        const onPaste = (e: ClipboardEvent) => {
            if (busy(e.target)) return;
            const text = e.clipboardData?.getData("text/plain")?.trim();
            if (!text) return;
            e.preventDefault();
            const lines = text.split(/\r?\n/);
            let title = lines[0].slice(0, 80);
            let body = lines.slice(1).join("\n").trim();
            if (/^https?:\/\/\S+$/.test(text)) {
                try {
                    title = new URL(text).hostname.replace(/^www\./, "");
                } catch {}
                body = text;
            } else if (lines[0].length > 80) {
                title = "Pasted text";
                body = text;
            }
            quickAddRef.current("note", { title, text: body }, false);
            toast("Pasted as a note");
        };
        window.addEventListener("keydown", onKey);
        window.addEventListener("paste", onPaste);
        return () => {
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("paste", onPaste);
        };
    }, [toast]);

    // ---- Tidy up: picks the layout that suits what's on the canvas; ----
    // ---- tidying again within a few seconds tries the next layout     ----
    const lastTidy = useRef({ at: 0, attempt: 0, key: "" });
    const tidy = useCallback(async () => {
        const all = getNodes();
        const selected = all.filter((n) => n.selected).map((n) => n.id);
        const ids = selected.length >= 2 ? new Set(selected) : undefined;
        const key = selected.length >= 2 ? selected.sort().join(",") : "all";
        const again = performance.now() - lastTidy.current.at < 8000 && lastTidy.current.key === key;
        const attempt = again ? lastTidy.current.attempt + 1 : 0;
        const { positions, layout, count } = tidyLayout(all, getEdges(), ids, attempt);
        if (!layout || positions.size === 0) {
            const scope = (ids ? all.filter((n) => ids.has(n.id)) : all).filter((n) => n.type !== "sticky");
            if (scope.length > 0 && scope.every(isLocked)) {
                toast(ids ? "Those nodes are locked · unlock them to tidy" : "Every node is locked · unlock to tidy", "error");
            } else if (scope.length === 0) {
                toast("Nothing to tidy yet", "error");
            }
            return;
        }
        setMenu(null);
        toast(count > 1 ? `${layout.name} · tidy again for another layout` : layout.name);
        await animatePositions(setNodes, getNodes, positions);
        lastTidy.current = { at: performance.now(), attempt, key };
        await fitView(ids ? { ...FIT_ALL, nodes: [...positions.keys()].map((id) => ({ id })) } : FIT_ALL);
    }, [getNodes, getEdges, setNodes, fitView, toast]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.code !== "KeyT") return;
            if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
            if (document.documentElement.classList.contains("tt-presenting")) return;
            e.preventDefault();
            void tidy();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [tidy]);

    // Nodes pop in one after another when a canvas opens
    useEffect(() => {
        const el = flowRef.current;
        if (!loaded || !el) return;
        el.classList.add("tt-entering");
        const t = setTimeout(() => el.classList.remove("tt-entering"), 1400);
        return () => clearTimeout(t);
    }, [loaded]);

    if (loadError) {
        return (
            <div className="tt-empty" style={{ pointerEvents: "auto" }}>
                <h2>Couldn&apos;t open this canvas</h2>
                <p>{loadError}</p>
            </div>
        );
    }

    return (
        <div style={{ width: "100vw", height: "100vh", "--title-longest": titleLongest } as CSSProperties}>
            <div className="tt-dock">
                {nodeOptions.map((o) => {
                    const Icon = o.icon;
                    return (
                        <button
                            key={o.type}
                            className="tt-dock-btn"
                            onClick={() => void addFromOption(o)}
                            title={`Add ${o.label.toLowerCase()}`}
                        >
                            <Icon size={18} />
                            <span>{o.label}</span>
                        </button>
                    );
                })}
            </div>

            {guideOpen && <Guide onClose={() => setGuideOpen(false)} />}
            {settings.devMode && !presenting && (
                <DevPanel
                    nodes={nodes}
                    edges={edges}
                    storeKind={store.kind}
                    debounceMs={store.debounceMs}
                    onClose={() => updateSetting("devMode", false)}
                />
            )}

            {loaded && nodes.length === 0 && (
                <div className="tt-empty">
                    <h2>Start your canvas</h2>
                    <p>
                        Add a checklist, note, calendar, or kanban board from the toolbar below. Drag, resize, and
                        arrange them however you like.
                    </p>
                    <div className="tt-empty-hints">
                        <span><kbd>Right-click</kbd> to add anywhere</span>
                        <span><kbd>{isMac ? "⌘" : "Ctrl"}</kbd><kbd>K</kbd> to search</span>
                    </div>
                    <button className="tt-empty-tour" onClick={() => setGuideOpen(true)}>
                        New here? Take the tour →
                    </button>
                </div>
            )}

            <ReactFlow
                ref={flowRef}
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onConnectEnd={onConnectEnd}
                edgeTypes={edgeTypes}
                connectionLineComponent={LinkLine}
                nodeTypes={nodeTypes}
                defaultEdgeOptions={{ style: { stroke: "#6366f1", strokeWidth: 2 } }}
                minZoom={0.1}
                maxZoom={2}
                fitViewOptions={INITIAL_FIT}
                onBeforeDelete={onBeforeDelete}
                onNodeDragStart={(e, node, dragged) => {
                    onNodeDragStarted(e, node);
                    follow.onStart(dragged);
                }}
                onNodeDrag={(_, __, dragged) => follow.onDrag(dragged)}
                // Dragging an unpinned quick note yourself lets it belong to whatever it's next to now
                onNodeDragStop={(_, node) => {
                    onNodeDragStopped();
                    follow.onStop();
                    const d = node.data as { attachedTo?: unknown; pinned?: unknown };
                    if (node.type === "sticky" && d.attachedTo && d.pinned !== true) {
                        setNodes((ns) =>
                            ns.map((n) => {
                                if (n.id !== node.id) return n;
                                const data = { ...n.data };
                                delete data.attachedTo;
                                return { ...n, data };
                            })
                        );
                    }
                }}
                nodeDragThreshold={4}
                isValidConnection={(c) => isValidLink(getNode(c.source), getNode(c.target))}
                elevateNodesOnSelect={false}
                nodesDraggable={!presenting}
                nodesConnectable={!presenting}
                elementsSelectable={!presenting}
                onNodeContextMenu={(e, node) => {
                    e.preventDefault();
                    if (presenting) return;
                    setMenu({ kind: "node", id: node.id, x: e.clientX, y: e.clientY });
                }}
                onPaneContextMenu={(e) => {
                    e.preventDefault();
                    if (presenting) return;
                    setMenu({ kind: "pane", x: e.clientX, y: e.clientY });
                }}
                onPaneClick={closeMenu}
                onMoveStart={closeMenu}
                snapToGrid={settings.snapToGrid}
                snapGrid={[16, 16]}
                panOnScroll={false}
                // While presenting, the camera only moves from slide to slide
                panOnDrag={!presenting}
                zoomOnPinch={!presenting}
                zoomOnDoubleClick={!presenting}
                zoomOnScroll={!presenting && settings.wheel !== "pan"}
                fitView
            >
                <ZoomWatcher />
                {settings.background !== "none" && <GridBackground variant={settings.background} />}
                {/* Our own buttons so zooming animates and "lock" uses the same lock as the right-click menu */}
                <Controls showZoom={false} showFitView={false} showInteractive={false}>
                    <ControlButton onClick={() => void zoomIn({ duration: 250 })} title="Zoom in" aria-label="Zoom in">
                        <Plus size={14} />
                    </ControlButton>
                    <ControlButton onClick={() => void zoomOut({ duration: 250 })} title="Zoom out" aria-label="Zoom out">
                        <Minus size={14} />
                    </ControlButton>
                    <ZoomPercent />
                    <ControlButton onClick={() => void fitView(FIT_ALL)} title="Fit everything (Shift+1)" aria-label="Fit everything">
                        <Maximize size={14} />
                    </ControlButton>
                    <ControlButton
                        onClick={() => setNodes((ns) => setLocked(ns, "all", !allLocked))}
                        title={allLocked ? "Unlock all nodes" : "Lock all nodes"}
                        aria-label={allLocked ? "Unlock all nodes" : "Lock all nodes"}
                        className={allLocked ? "tt-control-on" : undefined}
                    >
                        {allLocked ? <Lock size={14} /> : <LockOpen size={14} />}
                    </ControlButton>
                </Controls>
                {settings.showMinimap && (
                    <MiniMap
                        pannable
                        zoomable
                        nodeColor={minimapColor}
                        nodeBorderRadius={6}
                        onNodeClick={(_, node) => void flyTo(node.id)}
                    />
                )}
            </ReactFlow>

            {menu?.kind === "node" && menuNode && (
                <NodeMenu
                    node={menuNode}
                    x={menu.x}
                    y={menu.y}
                    setNodes={setNodes}
                    onFly={flyTo}
                    onAddNote={(host) => addStickyFor(host)}
                    onClose={closeMenu}
                />
            )}
            {menu?.kind === "pane" && (
                <PaneMenu
                    x={menu.x}
                    y={menu.y}
                    options={nodeOptions}
                    onAdd={(o) => void addFromOption(o, screenToFlowPosition({ x: menu.x, y: menu.y }))}
                    onFitAll={() => void fitView(FIT_ALL)}
                    onTidy={() => void tidy()}
                    onSearch={onOpenPalette}
                    onClose={closeMenu}
                />
            )}
            {paletteOpen && (
                <CommandPalette
                    options={nodeOptions}
                    canvases={canvases}
                    activeId={canvasId}
                    onAdd={(o) => void addFromOption(o)}
                    onFly={(id) => void flyTo(id)}
                    onSwitchCanvas={onSwitchCanvas}
                    onNewCanvas={onNewCanvas}
                    onOpenSettings={onOpenSettings}
                    onUndo={undo}
                    onRedo={redo}
                    allLocked={allLocked}
                    onToggleLockAll={() => setNodes((ns) => setLocked(ns, "all", !allLocked))}
                    onPresent={() => startPresenting(loadPresentOptions())}
                    onArrangePresentation={onOpenPresentPanel}
                    onTidy={() => void tidy()}
                    onNewFromTemplate={onNewFromTemplate}
                    onTour={() => setGuideOpen(true)}
                    onClose={onClosePalette}
                />
            )}
            {presentPanelOpen && !presenting && (
                <PresentPanel
                    nodes={nodes}
                    setNodes={setNodes}
                    onFly={(id) => void flyTo(id)}
                    onStart={startPresenting}
                    onClose={onClosePresentPanel}
                />
            )}
            {presenting && slideCount > 0 && (
                <Presenter nodes={nodes} setNodes={setNodes} options={presenting} onExit={onStopPresenting} />
            )}
        </div>
    );
}

function CanvasApp() {
    const { confirm, prompt, toast } = useDialogs();
    const { user, loading: authLoading, signOut } = useAuth();
    const [canvases, setCanvases] = useState<CanvasInfo[]>([]);
    const [activeId, setActiveId] = useState("");
    const [loadedStore, setLoadedStore] = useState<CanvasStore | null>(null);
    const [listError, setListError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [authOpen, setAuthOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [presentPanelOpen, setPresentPanelOpen] = useState(false);
    const [templatesOpen, setTemplatesOpen] = useState(false);
    const [presenting, setPresenting] = useState<PresentOptions | null>(null);
    const startPresenting = useCallback((options: PresentOptions) => {
        setPresentPanelOpen(false);
        setPresenting(options);
    }, []);

    // Ctrl+K / Cmd+K opens the command palette from anywhere, even while typing in a node
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.code === "KeyK") {
                e.preventDefault();
                setPaletteOpen((open) => !open);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Guests save to this browser; signed-in users save to their account
    const userId = user?.id ?? null;
    const store = useMemo<CanvasStore>(
        () => (userId ? cloudStore(userId) : localStore),
        [userId]
    );
    const ready = loadedStore === store;

    useEffect(() => {
        if (authLoading) return;
        let cancelled = false;
        setListError(null);
        setSaveStatus("idle");

        (async () => {
            try {
                // First sign-in on this browser: offer to bring local canvases along
                if (userId) {
                    const flag = MIGRATED_PREFIX + userId;
                    const local = localStorage.getItem(flag) ? [] : localCanvasesToCopy();
                    const shown = topLevel(local).length; // canvases inside others come along with them
                    if (local.length > 0) {
                        const yes = await confirm({
                            title: `Add your ${shown} local canvas${shown === 1 ? "" : "es"} to your account?`,
                            message:
                                "They'll be copied to the cloud. The copies on this device stay where they are.",
                            confirmLabel: "Add to account",
                        });
                        localStorage.setItem(flag, "1");
                        if (yes) await copyCanvases(local, store);
                    }
                }

                let list = await store.list();
                if (list.length === 0) list = [await store.create("My Canvas", EMPTY_CANVAS)];
                if (cancelled) return;

                let active = list[0].id;
                const saved = localStorage.getItem(store.activeKey);
                if (saved && list.some((c) => c.id === saved)) active = saved;

                setCanvases(list);
                setActiveId(active);
                setLoadedStore(store);
            } catch (err) {
                if (!cancelled) setListError(errorMessage(err));
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [authLoading, store, userId, confirm, attempt]);

    const switchTo = useCallback(
        (id: string) => {
            setActiveId(id);
            setSaveStatus("idle");
            try {
                localStorage.setItem(store.activeKey, id);
            } catch {}
        },
        [store]
    );

    // ---- Canvases inside canvases ----
    const roots = useMemo(() => topLevel(canvases), [canvases]);
    const path = useMemo(() => pathTo(canvases, activeId), [canvases, activeId]);
    const renameById = useCallback(
        async (id: string, name: string) => {
            await store.rename(id, name);
            setCanvases((list) => list.map((c) => (c.id === id ? { ...c, name } : c)));
        },
        [store]
    );
    const nesting = useMemo(
        () => ({ canvases, currentId: activeId, store, enter: switchTo, rename: renameById }),
        [canvases, activeId, store, switchTo, renameById]
    );

    const createChildCanvas = useCallback(
        async (name: string, parentId: string) => {
            const info = await store.create(name, EMPTY_CANVAS, parentId);
            setCanvases((list) => [...list, info]);
            return info;
        },
        [store]
    );

    // Forget canvases that were deleted (and everything inside them)
    const canvasesRemoved = useCallback((ids: string[]) => {
        setCanvases((list) => {
            const doomed = new Set(ids.flatMap((id) => [id, ...descendantIds(list, id)]));
            return list.filter((c) => !doomed.has(c.id));
        });
    }, []);

    async function newCanvas() {
        const name = await prompt({
            title: "New canvas",
            label: "Name",
            defaultValue: "Untitled",
            confirmLabel: "Create",
        });
        if (!name) return;
        try {
            const info = await store.create(name);
            setCanvases((list) => [...list, info]);
            switchTo(info.id);
            toast(`Created "${name}"`);
        } catch (err) {
            toast(errorMessage(err));
        }
    }

    async function newFromTemplate(template: Template) {
        setTemplatesOpen(false);
        try {
            const info = await store.create(template.name, template.build());
            setCanvases((list) => [...list, info]);
            switchTo(info.id);
            toast(`Created "${template.name}"`);
        } catch (err) {
            toast(errorMessage(err));
        }
    }

    async function renameCanvas() {
        const current = canvases.find((c) => c.id === activeId);
        const name = await prompt({
            title: "Rename canvas",
            label: "Name",
            defaultValue: current?.name ?? "",
            confirmLabel: "Rename",
        });
        if (!name) return;
        try {
            await store.rename(activeId, name);
            setCanvases((list) => list.map((c) => (c.id === activeId ? { ...c, name } : c)));
            toast("Canvas renamed");
        } catch (err) {
            toast(errorMessage(err));
        }
    }

    async function deleteCanvas() {
        const current = canvases.find((c) => c.id === activeId);
        const parent = current?.parentId ? canvases.find((c) => c.id === current.parentId) : undefined;
        if (!parent && roots.length <= 1) {
            toast("You need at least one canvas.");
            return;
        }
        const inside = descendantIds(canvases, activeId).length;
        const ok = await confirm({
            title: `Delete "${current?.name}"?`,
            message:
                inside > 0
                    ? `Every node on this canvas, and the ${inside} canvas${inside === 1 ? "" : "es"} inside it, will be permanently removed. This can't be undone.`
                    : "Every node on this canvas will be permanently removed. This can't be undone.",
            confirmLabel: "Delete canvas",
            danger: true,
        });
        if (!ok) return;
        try {
            await store.remove(activeId);
            // An inner canvas also loses its Canvas node on the canvas it was in
            if (parent) {
                const data = await store.load(parent.id);
                const gone = new Set(
                    data.nodes.filter((n) => n.type === CANVAS_NODE && (n.data as CanvasNodeData)?.canvasId === activeId).map((n) => n.id)
                );
                if (gone.size > 0) await store.save(parent.id, withoutNodes(data, gone));
            }
            const doomed = new Set([activeId, ...descendantIds(canvases, activeId)]);
            const list = canvases.filter((c) => !doomed.has(c.id));
            setCanvases(list);
            switchTo(parent ? parent.id : topLevel(list)[0].id);
            toast("Canvas deleted");
        } catch (err) {
            toast(errorMessage(err));
        }
    }

    // Wait for the saved session before showing anything, so a signed-in user
    // doesn't see their guest canvases flash first
    if (authLoading) return null;

    return (
        <>
            <TopBar
                canvases={roots}
                activeId={path[0]?.id ?? activeId}
                path={path}
                userEmail={user?.email ?? null}
                saveStatus={saveStatus}
                onSwitch={switchTo}
                onNew={newCanvas}
                onNewFromTemplate={() => setTemplatesOpen(true)}
                onRename={renameCanvas}
                onDelete={deleteCanvas}
                onOpenSettings={() => setSettingsOpen(true)}
                onSearch={() => setPaletteOpen(true)}
                onPresent={() => startPresenting(loadPresentOptions())}
                onArrangeSlides={() => setPresentPanelOpen((open) => !open)}
                onSignIn={() => setAuthOpen(true)}
                onSignOut={async () => {
                    await signOut();
                    toast("Signed out");
                }}
            />

            {listError ? (
                <div className="tt-empty" style={{ pointerEvents: "auto" }}>
                    <h2>Couldn&apos;t load your canvases</h2>
                    <p>{listError}</p>
                    <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                        <button className="tt-btn tt-btn-primary" onClick={() => setAttempt((n) => n + 1)}>
                            Try again
                        </button>
                        {user && (
                            <button className="tt-btn" onClick={() => signOut()}>
                                Sign out
                            </button>
                        )}
                    </div>
                </div>
            ) : ready ? (
                // key makes React rebuild the canvas fresh when you switch canvases or accounts
                <ReactFlowProvider key={`${userId ?? "guest"}-${activeId}`}>
                    <NestingProvider value={nesting}>
                    <CanvasInner
                        canvasId={activeId}
                        store={store}
                        onStatus={setSaveStatus}
                        canvases={canvases}
                        paletteOpen={paletteOpen}
                        onOpenPalette={() => setPaletteOpen(true)}
                        onClosePalette={() => setPaletteOpen(false)}
                        onSwitchCanvas={switchTo}
                        onNewCanvas={newCanvas}
                        onOpenSettings={() => setSettingsOpen(true)}
                        presentPanelOpen={presentPanelOpen}
                        onOpenPresentPanel={() => setPresentPanelOpen(true)}
                        onClosePresentPanel={() => setPresentPanelOpen(false)}
                        presenting={presenting}
                        onStartPresenting={startPresenting}
                        onStopPresenting={() => setPresenting(null)}
                        onNewFromTemplate={() => setTemplatesOpen(true)}
                        onCreateChildCanvas={createChildCanvas}
                        onCanvasesRemoved={canvasesRemoved}
                    />
                    </NestingProvider>
                </ReactFlowProvider>
            ) : (
                <div className="tt-empty">
                    <p>Loading your canvases...</p>
                </div>
            )}

            <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} store={store} email={user?.email} />
            <TemplatePicker open={templatesOpen} onClose={() => setTemplatesOpen(false)} onPick={(t) => void newFromTemplate(t)} />
            <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
        </>
    );
}

export default function Canvas() {
    return (
        <SettingsProvider>
            <DialogProvider>
                <AuthProvider>
                    <CanvasApp />
                </AuthProvider>
            </DialogProvider>
        </SettingsProvider>
    );
}