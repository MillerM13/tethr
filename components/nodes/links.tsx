"use client";
import { useMemo } from "react";
import { Handle, Position, useNodeConnections, type Edge, type Node } from "@xyflow/react";

// Only checklists and notes can be linked, and only to a kanban board
const ITEM_TYPES = new Set(["checklist", "note"]);
const BOARD_TYPES = new Set(["kanban"]);

export function isValidLink(source?: Node, target?: Node) {
    return !!source && !!target && ITEM_TYPES.has(source.type ?? "") && BOARD_TYPES.has(target.type ?? "");
}

// Connection dots for a checklist or note (they link out to a board)
export function ItemHandles() {
    return (
        <>
            <Handle type="source" position={Position.Right} id="r" className="tt-handle" />
            <Handle type="source" position={Position.Left} id="l" className="tt-handle" />
        </>
    );
}

// Connection dots for a kanban board (checklists and notes link into it)
export function BoardHandles() {
    return (
        <>
            <Handle type="target" position={Position.Left} id="l" className="tt-handle" />
            <Handle type="target" position={Position.Right} id="r" className="tt-handle" />
        </>
    );
}

function centerX(n: Node) {
    return n.position.x + (n.measured?.width ?? n.width ?? (Number(n.style?.width) || 0)) / 2;
}

// Use the sides that face each other so the line doesn't loop around a node
export function sidesFor(source?: Node, target?: Node) {
    if (!source || !target) return { sourceHandle: "r", targetHandle: "l" };
    return centerX(source) <= centerX(target)
        ? { sourceHandle: "r", targetHandle: "l" }
        : { sourceHandle: "l", targetHandle: "r" };
}

// Older canvases may have links between nodes that can't be linked anymore,
// or on dots that no longer exist. Keep the valid ones and fix their sides.
export function normalizeLinks(nodes: Node[], edges: Edge[]): Edge[] {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const seen = new Set<string>();
    const out: Edge[] = [];
    for (const e of edges) {
        let source = byId.get(e.source);
        let target = byId.get(e.target);
        if (!isValidLink(source, target) && isValidLink(target, source)) [source, target] = [target, source];
        if (!isValidLink(source, target)) continue;
        const key = `${source!.id}>${target!.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ ...e, source: source!.id, target: target!.id, ...sidesFor(source, target) });
    }
    return out;
}

// The ids of every node linked to this one, in either direction
export function useLinkedIds(id: string) {
    const connections = useNodeConnections({ id });
    const ids = connections.map((c) => (c.source === id ? c.target : c.source));
    const key = [...new Set(ids)].sort().join(",");
    return useMemo(() => (key ? key.split(",") : []), [key]);
}

// True when this checklist or note is linked to at least one kanban board
// (every link an item can have goes to a board)
export function useIsOnBoard(id: string) {
    return useLinkedIds(id).length > 0;
}
