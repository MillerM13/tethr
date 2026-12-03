"use client";
import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { Edge, Node } from "@xyflow/react";

const LIMIT = 100;
const SETTLE_MS = 400;

// Only the parts of the canvas that matter for undo (not selection, drag state, or measured sizes)
function snapshot(nodes: Node[], edges: Edge[]) {
    return JSON.stringify({
        nodes: nodes.map((n) => {
            const copy: Partial<Node> = { ...n };
            delete copy.selected;
            delete copy.dragging;
            delete copy.measured;
            delete copy.resizing;
            return copy;
        }),
        edges: edges.map((e) => {
            const copy: Partial<Edge> = { ...e };
            delete copy.selected;
            return copy;
        }),
    });
}

// Which nodes and links exist (not what's inside them)
function structure(nodes: Node[], edges: Edge[]) {
    return nodes.map((n) => n.id).join(",") + "|" + edges.map((e) => e.id).join(",");
}

// Undo/redo for the whole canvas. A change is recorded once things settle,
// so a drag or a burst of typing becomes one undo step.
export function useHistory({
    nodes,
    edges,
    setNodes,
    setEdges,
    ready,
}: {
    nodes: Node[];
    edges: Edge[];
    setNodes: Dispatch<SetStateAction<Node[]>>;
    setEdges: Dispatch<SetStateAction<Edge[]>>;
    ready: boolean;
}) {
    const past = useRef<string[]>([]);
    const future = useRef<string[]>([]);
    const current = useRef<string | null>(null);
    const latest = useRef({ nodes, edges });
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const restoring = useRef(false);

    const record = useCallback((n: Node[], e: Edge[]) => {
        if (n.some((x) => x.dragging || x.resizing)) return; // wait until the drag ends
        const snap = snapshot(n, e);
        if (current.current === null) {
            current.current = snap; // first load is the starting point, not an undo step
            return;
        }
        if (snap === current.current) return;
        past.current.push(current.current);
        if (past.current.length > LIMIT) past.current.shift();
        future.current = [];
        current.current = snap;
    }, []);

    const commit = useCallback(() => {
        if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
        record(latest.current.nodes, latest.current.edges);
    }, [record]);

    useEffect(() => {
        const prev = latest.current;
        latest.current = { nodes, edges };
        if (!ready) return;
        if (timer.current) clearTimeout(timer.current);
        if (restoring.current) {
            // This change is undo/redo putting an old version back, not a new edit
            restoring.current = false;
            return;
        }
        if (current.current !== null && structure(prev.nodes, prev.edges) !== structure(nodes, edges)) {
            // Adding, deleting, or linking is its own undo step: save any typing
            // that was still settling, then save this change right away
            record(prev.nodes, prev.edges);
            record(nodes, edges);
            return;
        }
        timer.current = setTimeout(commit, current.current === null ? 0 : SETTLE_MS);
    }, [nodes, edges, ready, commit, record]);

    const restore = useCallback(
        (snap: string) => {
            const data = JSON.parse(snap) as { nodes: Node[]; edges: Edge[] };
            current.current = snap;
            restoring.current = true;
            setNodes(data.nodes);
            setEdges(data.edges);
        },
        [setNodes, setEdges]
    );

    const undo = useCallback(() => {
        commit(); // record anything still settling first
        const prev = past.current.pop();
        if (prev === undefined || current.current === null) return false;
        future.current.push(current.current);
        restore(prev);
        return true;
    }, [commit, restore]);

    const redo = useCallback(() => {
        commit();
        const next = future.current.pop();
        if (next === undefined || current.current === null) return false;
        past.current.push(current.current);
        restore(next);
        return true;
    }, [commit, restore]);

    // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y. Inside a text box, the browser's own text undo wins.
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
            const isZ = e.code === "KeyZ";
            if (isZ && !e.shiftKey) {
                e.preventDefault();
                undo();
            } else if ((isZ && e.shiftKey) || e.code === "KeyY") {
                e.preventDefault();
                redo();
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [undo, redo]);

    return { undo, redo };
}
