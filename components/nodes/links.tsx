"use client";
import { useMemo } from "react";
import {
    BaseEdge,
    Handle,
    Position,
    getBezierPath,
    useConnection,
    useInternalNode,
    useNodeConnections,
    useNodeId,
    useNodesStore,
    type ConnectionLineComponentProps,
    type Edge,
    type EdgeProps,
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

// A dot on every side, since a link can leave or arrive on any side (whichever faces the other node)
const SIDES = [
    [Position.Right, "r"],
    [Position.Left, "l"],
    [Position.Top, "t"],
    [Position.Bottom, "b"],
] as const;

// Connection dots for a checklist or note (they link out to a board)
export function ItemHandles() {
    return (
        <>
            <LinkTargetGlow />
            {SIDES.map(([position, id]) => (
                <Handle key={id} type="source" position={position} id={id} className="tt-handle" />
            ))}
        </>
    );
}

// Connection dots for a kanban board (checklists and notes link into it)
export function BoardHandles() {
    return (
        <>
            <LinkTargetGlow />
            {SIDES.map(([position, id]) => (
                <Handle key={id} type="target" position={position} id={id} className="tt-handle" />
            ))}
        </>
    );
}

// ---------- Drawing links ----------
// A link is drawn from the nodes' real outlines (not from where the little dots
// were last measured), on the sides that face each other right now. So it always
// touches both nodes exactly, and moving a node swaps sides live instead of the
// line looping around it.

type Box = { x: number; y: number; w: number; h: number };

function boxOf(n: InternalNode): Box {
    const { x, y } = n.internals.positionAbsolute;
    return { x, y, w: n.measured?.width ?? 0, h: n.measured?.height ?? 0 };
}

const OPPOSITE = { [Position.Left]: Position.Right, [Position.Right]: Position.Left, [Position.Top]: Position.Bottom, [Position.Bottom]: Position.Top };

// Where a line between two boxes should leave `a` and arrive at `b`
export function facingSides(a: Box, b: Box) {
    const across = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)); // space between them side to side
    const down = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h)); // space between them top to bottom
    const acx = a.x + a.w / 2;
    const acy = a.y + a.h / 2;
    const bcx = b.x + b.w / 2;
    const bcy = b.y + b.h / 2;
    // Mostly side by side (the usual case): left and right edges, like the dots
    if (!(down > 0 && across < 24)) {
        const aRight = acx <= bcx;
        return {
            sx: aRight ? a.x + a.w : a.x,
            sy: acy,
            sPos: aRight ? Position.Right : Position.Left,
            tx: aRight ? b.x : b.x + b.w,
            ty: bcy,
            tPos: aRight ? Position.Left : Position.Right,
        };
    }
    // Stacked above each other: bottom of the upper one to the top of the lower one
    const aAbove = acy <= bcy;
    return {
        sx: acx,
        sy: aAbove ? a.y + a.h : a.y,
        sPos: aAbove ? Position.Bottom : Position.Top,
        tx: bcx,
        ty: aAbove ? b.y : b.y + b.h,
        tPos: aAbove ? Position.Top : Position.Bottom,
    };
}

function pathBetween(a: Box, b: Box) {
    const f = facingSides(a, b);
    const [path] = getBezierPath({
        sourceX: f.sx,
        sourceY: f.sy,
        sourcePosition: f.sPos,
        targetX: f.tx,
        targetY: f.ty,
        targetPosition: f.tPos,
    });
    return path;
}

// Every link on the canvas
export function LinkEdge({ id, source, target, style, markerEnd }: EdgeProps) {
    const s = useInternalNode(source);
    const t = useInternalNode(target);
    if (!s || !t) return null;
    return <BaseEdge id={id} path={pathBetween(boxOf(s), boxOf(t))} style={style} markerEnd={markerEnd} interactionWidth={22} />;
}

// The line while you're dragging a new link: it leaves the side facing your
// pointer, and once it's over something it can link to it snaps to exactly the
// line you'll get when you let go (so nothing jumps on drop)
export function LinkLine({ fromNode, fromHandle, toX, toY }: ConnectionLineComponentProps) {
    // toX / toY are in canvas coordinates (the `pointer` prop is in screen pixels, which
    // only lines up at 100% zoom)
    const end = { x: toX, y: toY };
    const lookup = useNodesStore((st) => st.nodeLookup);
    const target = linkTargetAt(end, fromNode, fromHandle.type, [...lookup.values()]);
    const from = boxOf(fromNode);
    const path = target
        ? pathBetween(from, boxOf(target))
        : (() => {
              const f = facingSides(from, { x: end.x, y: end.y, w: 0, h: 0 });
              return getBezierPath({
                  sourceX: f.sx,
                  sourceY: f.sy,
                  sourcePosition: f.sPos,
                  targetX: end.x,
                  targetY: end.y,
                  targetPosition: OPPOSITE[f.sPos],
              })[0];
          })();
    return (
        <g className={`tt-link-line${target ? " snapped" : ""}`}>
            <path d={path} fill="none" />
            {!target && <circle cx={end.x} cy={end.y} r={4} />}
        </g>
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
