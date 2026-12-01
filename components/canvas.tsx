"use client";
import { useCallback, useEffect, useState } from "react";
import {
    Background,
    BackgroundVariant,
    Controls,
    MiniMap,
    ReactFlow,
    ReactFlowProvider,
    addEdge,
    useEdgesState,
    useNodesState,
    useReactFlow,
    type Connection,
    type Edge,
    type Node,
} from "@xyflow/react";
import { CalendarDays, FileText, ListChecks } from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./ui.css";
import { ACTIVE_KEY, LIST_KEY, NODES_PREFIX, OLD_KEY } from "@/lib/storageKeys";
import ChecklistNode from "./nodes/checklistNode";
import NoteNode from "./nodes/note";
import CalendarNode from "./nodes/calendarNode";
import TopBar from "./topBar";
import SettingsModal from "./ui/settingsModal";
import { SettingsProvider, useSettings } from "./settings";
import { DialogProvider, useDialogs } from "./ui/dialogs";
import { AuthProvider, useAuth } from "./auth";
import AuthModal from "./ui/authModal";

const nodeTypes = { checklist: ChecklistNode, note: NoteNode, calendar: CalendarNode };

const nodeOptions = [
    { type: "checklist", label: "Checklist", icon: ListChecks, width: 250, height: 250 },
    { type: "note", label: "Note", icon: FileText, width: 250, height: 250 },
    { type: "calendar", label: "Calendar", icon: CalendarDays, width: 360, height: 400 },
];

type CanvasInfo = { id: string; name: string };

const startingNodes: Node[] = [
    {
        id: "1",
        type: "checklist",
        position: { x: 50, y: 50 },
        data: {},
        style: { width: 250, height: 250 },
    },
];

function loadCanvas(canvasId: string): { nodes: Node[]; edges: Edge[] } {
    try {
        const saved = localStorage.getItem(NODES_PREFIX + canvasId);
        if (saved) {
            const parsed = JSON.parse(saved);
            // Older saves were just an array of nodes
            if (Array.isArray(parsed)) return { nodes: parsed, edges: [] };
            return { nodes: parsed.nodes ?? [], edges: parsed.edges ?? [] };
        }
    } catch {}
    return { nodes: canvasId === "default" ? startingNodes : [], edges: [] };
}

function loadCanvasList(): CanvasInfo[] {
    try {
        const saved = localStorage.getItem(LIST_KEY);
        if (saved) {
            const list = JSON.parse(saved);
            if (Array.isArray(list) && list.length > 0) return list;
        }
        // Carry over anything saved before multi-canvas support
        const old = localStorage.getItem(OLD_KEY);
        if (old) localStorage.setItem(NODES_PREFIX + "default", old);
    } catch {}
    return [{ id: "default", name: "My Canvas" }];
}

function saveList(list: CanvasInfo[]) {
    try {
        localStorage.setItem(LIST_KEY, JSON.stringify(list));
    } catch {}
}

function CanvasInner({ canvasId }: { canvasId: string }) {
    const { settings } = useSettings();
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [loaded, setLoaded] = useState(false);
    const { screenToFlowPosition } = useReactFlow();

    // Load once after first render (localStorage doesn't exist on the server)
    useEffect(() => {
        const saved = loadCanvas(canvasId);
        setNodes(saved.nodes);
        setEdges(saved.edges);
        setLoaded(true);
    }, [setNodes, setEdges, canvasId]);

    // Save whenever nodes or edges change, but only after the initial load
    useEffect(() => {
        if (!loaded) return;
        try {
            localStorage.setItem(NODES_PREFIX + canvasId, JSON.stringify({ nodes, edges }));
        } catch {}
    }, [nodes, edges, loaded, canvasId]);

    const onConnect = useCallback(
        (connection: Connection) => setEdges((eds) => addEdge(connection, eds)),
        [setEdges]
    );

    function addNode({ type, width, height }: { type: string; width: number; height: number }) {
        // Center of the visible canvas, converted to canvas coordinates
        const center = screenToFlowPosition({
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
        });

        const offset = (nodes.length % 5) * 24;

        const newNode: Node = {
            id: crypto.randomUUID(),
            type,
            // Subtract half the size so the node's center lands on the view's center
            position: { x: center.x - width / 2 + offset, y: center.y - height / 2 + offset },
            data: {},
            style: { width, height },
        };
        setNodes((current) => [...current, newNode]);
    }

    return (
        <div style={{ width: "100vw", height: "100vh" }}>
            <div className="tt-dock">
                {nodeOptions.map((o) => {
                    const Icon = o.icon;
                    return (
                        <button
                            key={o.type}
                            className="tt-dock-btn"
                            onClick={() => addNode(o)}
                            title={`Add ${o.label.toLowerCase()}`}
                        >
                            <Icon size={18} />
                            <span>{o.label}</span>
                        </button>
                    );
                })}
            </div>

            {loaded && nodes.length === 0 && (
                <div className="tt-empty">
                    <h2>Start your canvas</h2>
                    <p>
                        Add a checklist, note, or calendar from the toolbar below. Drag, resize, and arrange
                        them however you like.
                    </p>
                </div>
            )}

            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                nodeTypes={nodeTypes}
                defaultEdgeOptions={{ style: { stroke: "#6366f1", strokeWidth: 2 } }}
                minZoom={0.1}
                maxZoom={2}
                snapToGrid={settings.snapToGrid}
                snapGrid={[16, 16]}
                panOnScroll={settings.scrollBehavior === "pan"}
                zoomOnScroll={settings.scrollBehavior === "zoom"}
                fitView
            >
                {settings.background !== "none" && (
                    <Background
                        variant={
                            settings.background === "lines"
                                ? BackgroundVariant.Lines
                                : BackgroundVariant.Dots
                        }
                    />
                )}
                <Controls />
                {settings.showMinimap && (
                    <MiniMap
                        pannable
                        zoomable
                        nodeColor={(n) =>
                            n.type === "calendar" ? "#a5b4fc" : n.type === "note" ? "#fcd34d" : "#6366f1"
                        }
                    />
                )}
            </ReactFlow>
        </div>
    );
}

function CanvasApp() {
    const { confirm, prompt, toast } = useDialogs();
    const [canvases, setCanvases] = useState<CanvasInfo[]>([]);
    const [activeId, setActiveId] = useState("");
    const [ready, setReady] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const { user, signOut } = useAuth();
    const [authOpen, setAuthOpen] = useState(false);

    useEffect(() => {
        const list = loadCanvasList();
        let active = list[0].id;
        try {
            const savedActive = localStorage.getItem(ACTIVE_KEY);
            if (savedActive && list.some((c) => c.id === savedActive)) {
                active = savedActive;
            }
        } catch {}
        setCanvases(list);
        setActiveId(active);
        setReady(true);
        saveList(list);
    }, []);

    function switchTo(id: string) {
        setActiveId(id);
        try {
            localStorage.setItem(ACTIVE_KEY, id);
        } catch {}
    }

    async function newCanvas() {
        const name = await prompt({
            title: "New canvas",
            label: "Name",
            defaultValue: "Untitled",
            confirmLabel: "Create",
        });
        if (!name) return;
        const created = { id: crypto.randomUUID(), name };
        const list = [...canvases, created];
        setCanvases(list);
        saveList(list);
        switchTo(created.id);
        toast(`Created "${name}"`);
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
        const list = canvases.map((c) => (c.id === activeId ? { ...c, name } : c));
        setCanvases(list);
        saveList(list);
        toast("Canvas renamed");
    }

    async function deleteCanvas() {
        if (canvases.length <= 1) {
            toast("You need at least one canvas.");
            return;
        }
        const current = canvases.find((c) => c.id === activeId);
        const ok = await confirm({
            title: `Delete "${current?.name}"?`,
            message: "Every node on this canvas will be permanently removed. This can't be undone.",
            confirmLabel: "Delete canvas",
            danger: true,
        });
        if (!ok) return;
        const list = canvases.filter((c) => c.id !== activeId);
        try {
            localStorage.removeItem(NODES_PREFIX + activeId);
        } catch {}
        setCanvases(list);
        saveList(list);
        switchTo(list[0].id);
        toast("Canvas deleted");
    }

    if (!ready) return null;

    return (
        <>
            <TopBar
                canvases={canvases}
                activeId={activeId}
                userEmail={user?.email ?? null}
                onSwitch={switchTo}
                onNew={newCanvas}
                onRename={renameCanvas}
                onDelete={deleteCanvas}
                onOpenSettings={() => setSettingsOpen(true)}
                onSignIn={() => setAuthOpen(true)}
                onSignOut={async () => {
                    await signOut();
                    toast("Signed out");
                }}
            />

            {/* key makes React rebuild the canvas fresh when you switch */}
            <ReactFlowProvider key={activeId}>
                <CanvasInner canvasId={activeId} />
            </ReactFlowProvider>

            <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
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