"use client";
import { useMemo } from "react";
import {
    Handle,
    Position,
    useConnection,
    useInternalNode,
    useNodeConnections,
    useNodeId,
    type Edge,
    type InternalNode,
    type Node,
    type XYPosition,
} from "@xyflow/react";

// Only checklists and notes can be linked, and only to a kanban board
const ITEM_TYPES = new Set(["checklist", "note"]);
const BOARD_TYPES = new Set(["kanban"]);

export function isValidLink(source?: Node, target?: Node) {
    return !!source && !!target && ITEM_TYPES.has(source.type ?? "") && BOARD_TYPES.has(target.type ?? "");
}

// Is this canvas point anywhere over this node?
function isOver(p: XYPosition, n: InternalNode) {
    const { x, y } = n.internals.positionAbsolute;
    const w = n.measured?.width ?? 0;
    const h = n.measured?.height ?? 0;
    return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

// Could a link dragged out of `from` (from a dot of `fromType`) end on `to`?
function canLinkTo(from: Node, fromType: "source" | "target" | undefined, to: Node) {
    if (from.id === to.id) return false;
    return fromType === "target" ? isValidLink(to, from) : isValidLink(from, to);
}

// The link a dragged line would make if dropped on `to`
export function linkTo(from: Node, fromType: "source" | "target" | undefined, to: Node) {
    return fromType === "target"
        ? { source: to.id, target: from.id, sourceHandle: null, targetHandle: null }
        : { source: from.id, target: to.id, sourceHandle: null, targetHandle: null };
}

// The topmost node under `p` that a line dragged out of `from` can link to.
// Lets you drop a link anywhere on a board instead of exactly on its dot.
export function linkTargetAt(
    p: XYPosition,
    from: Node,
    fromType: "source" | "target" | undefined,
    nodes: InternalNode[]
) {
    let best: InternalNode | undefined;
    for (const n of nodes) {
        if (n.hidden || !canLinkTo(from, fromType, n) || !isOver(p, n)) continue;
        if (!best || n.internals.z >= best.internals.z) best = n;
    }
    return best;
}

// Lights up the whole node while a line that could link to it is dragged over it
function LinkTargetGlow() {
    const id = useNodeId() ?? "";
    const self = useInternalNode(id);
    const over = useConnection(
        (c) =>
            c.inProgress &&
            !!self &&
            canLinkTo(c.fromNode, c.fromHandle.type, self) &&
            isOver(c.to, self)
    );
    return over ? <div className="tt-link-target" aria-hidden /> : null;
}

// Connection dots for a checklist or note (they link out to a board)
export function ItemHandles() {
    return (
        <>
            <LinkTargetGlow />
            <Handle type="source" position={Position.Right} id="r" className="tt-handle" />
            <Handle type="source" position={Position.Left} id="l" className="tt-handle" />
        </>
    );
}

// Connection dots for a kanban board (checklists and notes link into it)
export function BoardHandles() {
    return (
        <>
            <LinkTargetGlow />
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
