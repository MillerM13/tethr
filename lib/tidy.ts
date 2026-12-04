import type { Dispatch, SetStateAction } from "react";
import type { Edge, Node, XYPosition } from "@xyflow/react";
import { isLocked, readingOrder } from "./layers";

const GAP = 56;
type Positions = Map<string, XYPosition>;

function size(n: Node) {
    return {
        w: n.measured?.width ?? n.width ?? (Number(n.style?.width) || 250),
        h: n.measured?.height ?? n.height ?? (Number(n.style?.height) || 250),
    };
}
const dueOf = (n: Node) => {
    const d = (n.data as { dueDate?: unknown })?.dueDate;
    return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
};
const isHub = (n: Node) => n.type === "kanban" || n.type === "calendar";

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

// A group of nodes laid out relative to its own top-left corner
type Unit = { ids: string[]; offsets: Positions; w: number; h: number; first: Node };

const single = (n: Node): Unit => ({ ids: [n.id], offsets: new Map([[n.id, { x: 0, y: 0 }]]), ...size(n), first: n });

// A board with its linked lists stacked in columns on its left
function boardUnit(board: Node, items: Node[]): Unit {
    const offsets: Positions = new Map();
    const maxColH = Math.max(size(board).h * 1.4, 560);
    let colX = 0;
    let y = 0;
    let colW = 0;
    let tallest = 0;
    for (const it of items) {
        const s = size(it);
        if (y > 0 && y + s.h > maxColH) {
            colX += colW + GAP / 2;
            y = 0;
            colW = 0;
        }
        offsets.set(it.id, { x: colX, y });
        y += s.h + GAP / 2;
        colW = Math.max(colW, s.w);
        tallest = Math.max(tallest, y - GAP / 2);
    }
    const bx = items.length ? colX + colW + GAP : 0;
    offsets.set(board.id, { x: bx, y: 0 });
    return { ids: [...items.map((i) => i.id), board.id], offsets, w: bx + size(board).w, h: Math.max(tallest, size(board).h), first: items[0] ?? board };
}

// Pack units into rows like words on a page
function packRows(units: Unit[], origin: XYPosition, rowWidth?: number): Positions {
    const out: Positions = new Map();
    if (units.length === 0) return out;
    const area = units.reduce((sum, u) => sum + (u.w + GAP) * (u.h + GAP), 0);
    const width = rowWidth ?? Math.max(Math.max(...units.map((u) => u.w)), Math.sqrt(area) * 1.6, 1100);
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (const u of units) {
        if (x > 0 && x + u.w > width) {
            x = 0;
            y += rowH + GAP;
            rowH = 0;
        }
        for (const id of u.ids) {
            const o = u.offsets.get(id)!;
            out.set(id, { x: Math.round(origin.x + x + o.x), y: Math.round(origin.y + y + o.y) });
        }
        x += u.w + GAP;
        rowH = Math.max(rowH, u.h);
    }
    return out;
}

// ---------------------------------------------------------------------------
// The layouts
// ---------------------------------------------------------------------------

type Ctx = { nodes: Node[]; byId: Map<string, Node>; edges: Edge[]; origin: XYPosition };

// Boards beside their linked lists; everything else packed in reading order
function grouped({ nodes, byId, edges, origin }: Ctx): Positions {
    const used = new Set<string>();
    const units: Unit[] = [];
    for (const board of nodes.filter((n) => n.type === "kanban")) {
        const items = readingOrder(
            edges.filter((e) => e.target === board.id && byId.has(e.source) && !used.has(e.source)).map((e) => byId.get(e.source)!)
        );
        items.forEach((i) => used.add(i.id));
        used.add(board.id);
        units.push(boardUnit(board, items));
    }
    for (const n of nodes) if (!used.has(n.id)) units.push(single(n));
    const order = new Map(readingOrder(units.map((u) => u.first)).map((n, i) => [n.id, i]));
    units.sort((a, b) => order.get(a.first.id)! - order.get(b.first.id)!);
    return packRows(units, origin);
}

// Left to right by due date (same day stacks up); the calendar leads, undated nodes sit below
function timeline({ nodes, origin }: Ctx): Positions {
    const dated = nodes.filter((n) => dueOf(n) && !isHub(n)).sort((a, b) => dueOf(a)!.localeCompare(dueOf(b)!));
    const calendars = nodes.filter((n) => n.type === "calendar");
    const rest = nodes.filter((n) => !dated.includes(n) && !calendars.includes(n));
    const out: Positions = new Map();
    let x = origin.x;
    let rowH = 0;
    for (const c of calendars) {
        out.set(c.id, { x, y: origin.y });
        x += size(c).w + GAP * 1.5;
        rowH = Math.max(rowH, size(c).h);
    }
    // One column per date
    const byDate = new Map<string, Node[]>();
    for (const n of dated) byDate.set(dueOf(n)!, [...(byDate.get(dueOf(n)!) ?? []), n]);
    for (const group of byDate.values()) {
        let y = origin.y;
        let colW = 0;
        for (const n of group) {
            out.set(n.id, { x, y });
            y += size(n).h + GAP / 2;
            colW = Math.max(colW, size(n).w);
        }
        rowH = Math.max(rowH, y - GAP / 2 - origin.y);
        x += colW + GAP;
    }
    const width = Math.max(x - origin.x - GAP, 1100);
    for (const [id, p] of packRows(readingOrder(rest).map(single), { x: origin.x, y: origin.y + rowH + GAP * 1.5 }, width)) out.set(id, p);
    return out;
}

// One column per kind of node: boards, calendars, checklists, notes
function byType({ nodes, origin }: Ctx): Positions {
    const kinds = ["kanban", "calendar", "checklist", "note"];
    const groups = [...kinds.map((k) => nodes.filter((n) => n.type === k)), nodes.filter((n) => !kinds.includes(n.type ?? ""))].filter((g) => g.length);
    const out: Positions = new Map();
    let x = origin.x;
    for (const g of groups) {
        const list = readingOrder(g);
        const maxColH = Math.max(1400, ...list.map((n) => size(n).h));
        let y = origin.y;
        let colW = 0;
        for (const n of list) {
            if (y > origin.y && y - origin.y + size(n).h > maxColH) {
                x += colW + GAP / 2;
                y = origin.y;
                colW = 0;
            }
            out.set(n.id, { x, y });
            y += size(n).h + GAP / 2;
            colW = Math.max(colW, size(n).w);
        }
        x += colW + GAP * 1.5;
    }
    return out;
}

// A neat table: rows and columns lined up, each column as wide as its widest node
function grid({ nodes, origin }: Ctx): Positions {
    const list = readingOrder(nodes);
    const cols = Math.max(1, Math.min(list.length, Math.ceil(Math.sqrt(list.length * 1.4))));
    const colW: number[] = new Array(cols).fill(0);
    const rowH: number[] = [];
    list.forEach((n, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        colW[c] = Math.max(colW[c], size(n).w);
        rowH[r] = Math.max(rowH[r] ?? 0, size(n).h);
    });
    const colX = colW.map((_, c) => colW.slice(0, c).reduce((sum, w) => sum + w + GAP / 2, 0));
    const rowY = rowH.map((_, r) => rowH.slice(0, r).reduce((sum, h) => sum + h + GAP / 2, 0));
    const out: Positions = new Map();
    list.forEach((n, i) => out.set(n.id, { x: origin.x + colX[i % cols], y: origin.y + rowY[Math.floor(i / cols)] }));
    return out;
}

// The biggest board or calendar in the middle, everything else in a ring around it
function radial({ nodes, origin }: Ctx): Positions {
    const hub = [...nodes].filter(isHub).sort((a, b) => size(b).w * size(b).h - size(a).w * size(a).h)[0];
    const others = readingOrder(nodes.filter((n) => n !== hub));
    const hs = size(hub);
    const maxDiag = Math.max(...others.map((n) => Math.hypot(size(n).w, size(n).h)));
    const around = others.reduce((sum, n) => sum + Math.max(size(n).w, size(n).h) + GAP, 0);
    const r = Math.max(Math.hypot(hs.w, hs.h) / 2 + maxDiag / 2 + GAP, around / (2 * Math.PI));
    const cx = origin.x + r + maxDiag / 2;
    const cy = origin.y + r * 0.8 + maxDiag / 2;
    const out: Positions = new Map([[hub.id, { x: Math.round(cx - hs.w / 2), y: Math.round(cy - hs.h / 2) }]]);
    others.forEach((n, i) => {
        const a = -Math.PI / 2 + (i / others.length) * Math.PI * 2;
        const s = size(n);
        out.set(n.id, { x: Math.round(cx + Math.cos(a) * r - s.w / 2), y: Math.round(cy + Math.sin(a) * r * 0.8 - s.h / 2) });
    });
    return out;
}

export type Layout = { id: string; name: string; compute: (ctx: Ctx) => Positions };

const ALL: Record<string, Layout> = {
    grouped: { id: "grouped", name: "Boards with their lists", compute: grouped },
    timeline: { id: "timeline", name: "Timeline by due date", compute: timeline },
    byType: { id: "byType", name: "Columns by type", compute: byType },
    grid: { id: "grid", name: "Neat grid", compute: grid },
    radial: { id: "radial", name: "Around the hub", compute: radial },
};

// Which layouts make sense for these nodes, best first
export function layoutsFor(nodes: Node[], edges: Edge[]): Layout[] {
    const ids = new Set(nodes.map((n) => n.id));
    const linkedBoards = nodes.some((n) => n.type === "kanban" && edges.some((e) => e.target === n.id && ids.has(e.source)));
    const dated = nodes.filter((n) => dueOf(n) && !isHub(n)).length;
    const types = new Set(nodes.map((n) => n.type)).size;
    const hub = nodes.some(isHub);
    const picks: string[] = [];
    if (linkedBoards) picks.push("grouped");
    if (dated >= 3 || (dated >= 2 && nodes.some((n) => n.type === "calendar"))) picks.push("timeline");
    if (hub && nodes.length >= 4 && nodes.length <= 12) picks.push("radial");
    if (types >= 2 && nodes.length >= 4) picks.push("byType");
    picks.push("grid");
    if (!picks.includes("grouped")) picks.push("grouped");
    return [...new Set(picks)].map((id) => ALL[id]);
}

// Work out a layout. Locked nodes never move. Pass ids to tidy only some nodes.
// `attempt` picks the next layout in line (pressing Tidy again cycles through them).
export function tidyLayout(allNodes: Node[], edges: Edge[], ids?: Set<string>, attempt = 0) {
    // Sticky notes aren't laid out on their own; each one travels with the node it's on
    const real = readingOrder(allNodes.filter((n) => (!ids || ids.has(n.id)) && !isLocked(n) && n.type !== "sticky"));
    if (real.length === 0) return { positions: new Map() as Positions, layout: null, count: 0 };

    const stickiesOf = new Map<string, Node[]>();
    const inScope = new Set(real.map((n) => n.id));
    for (const s of allNodes) {
        if (s.type !== "sticky" || isLocked(s)) continue;
        const host = stuckTo(s, allNodes);
        if (host && inScope.has(host.id)) stickiesOf.set(host.id, [...(stickiesOf.get(host.id) ?? []), s]);
    }
    // A note sitting on top of its node (say it was dropped there) would cover the node's
    // controls, so tidying moves it just to the right of the node, under any notes already there
    for (const [hostId, notes] of stickiesOf) {
        const host = real.find((n) => n.id === hostId)!;
        const hs = size(host);
        const right = host.position.x + hs.w + 16;
        const covering = (s: Node) => closeness(s, host).overlap > 0.5 * size(s).w * size(s).h; // mostly on top of it (a note hanging off an edge stays put)
        let nextY = Math.max(
            host.position.y,
            ...notes.filter((s) => !covering(s) && s.position.x >= host.position.x + hs.w).map((s) => s.position.y + size(s).h + 12)
        );
        stickiesOf.set(
            hostId,
            notes.map((s) => {
                if (!covering(s)) return s;
                const moved = { ...s, position: { x: right, y: nextY } };
                nextY += size(s).h + 12;
                return moved;
            })
        );
    }

    // Lay out each node as one block together with its stickies, so nothing lands under them
    const blocks = real.map((n) => {
        // (a note pinned to this node from far away still moves with it, but doesn't widen its block)
        const group = [n, ...(stickiesOf.get(n.id) ?? []).filter((s) => closeness(s, n).gap <= 160)];
        if (group.length === 1) return n;
        const x1 = Math.min(...group.map((g) => g.position.x));
        const y1 = Math.min(...group.map((g) => g.position.y));
        const x2 = Math.max(...group.map((g) => g.position.x + size(g).w));
        const y2 = Math.max(...group.map((g) => g.position.y + size(g).h));
        return { ...n, position: { x: x1, y: y1 }, measured: { width: x2 - x1, height: y2 - y1 } };
    });

    const options = layoutsFor(blocks, edges);
    const layout = options[attempt % options.length];
    const origin = { x: Math.min(...blocks.map((n) => n.position.x)), y: Math.min(...blocks.map((n) => n.position.y)) };
    const byId = new Map(blocks.map((n) => [n.id, n]));
    const placed = layout.compute({ nodes: blocks, byId, edges, origin });

    // Turn block positions back into node positions, and move each node's stickies by the same amount
    const positions: Positions = new Map();
    real.forEach((n, i) => {
        const p = placed.get(n.id);
        if (!p) return;
        const dx = p.x - blocks[i].position.x;
        const dy = p.y - blocks[i].position.y;
        positions.set(n.id, { x: n.position.x + dx, y: n.position.y + dy });
        for (const s of stickiesOf.get(n.id) ?? []) positions.set(s.id, { x: s.position.x + dx, y: s.position.y + dy });
    });
    return { positions, layout, count: options.length };
}

// How far apart two nodes' edges are (0 when they touch), and how much they overlap
export function closeness(a: Node, b: Node) {
    const sa = size(a);
    const sb = size(b);
    const ax2 = a.position.x + sa.w, ay2 = a.position.y + sa.h;
    const bx2 = b.position.x + sb.w, by2 = b.position.y + sb.h;
    const dx = Math.max(0, b.position.x - ax2, a.position.x - bx2);
    const dy = Math.max(0, b.position.y - ay2, a.position.y - by2);
    const overlapW = Math.max(0, Math.min(ax2, bx2) - Math.max(a.position.x, b.position.x));
    const overlapH = Math.max(0, Math.min(ay2, by2) - Math.max(a.position.y, b.position.y));
    return { gap: Math.hypot(dx, dy), overlap: overlapW * overlapH };
}

// Which node a quick note is about:
// - pinned (data.pinned + data.attachedTo): always that node, wherever either one is
// - added for a node (data.attachedTo only): that node until you drag the note elsewhere
// - otherwise: the closest non-sticky node within reach; if it overlaps several, the one it covers most
export function stuckTo(sticky: Node, nodes: Node[], reach = 160): Node | undefined {
    const d = sticky.data as { attachedTo?: unknown; pinned?: unknown };
    if (typeof d?.attachedTo === "string") {
        const host = nodes.find((n) => n.id === d.attachedTo);
        if (host && (d.pinned === true || closeness(sticky, host).gap <= reach)) return host;
    }
    let best: Node | undefined;
    let bestGap = reach;
    let bestOverlap = -1;
    for (const n of nodes) {
        if (n.type === "sticky" || n.id === sticky.id) continue;
        const { gap, overlap } = closeness(sticky, n);
        if (gap < bestGap || (gap === bestGap && overlap > bestOverlap)) {
            best = n;
            bestGap = gap;
            bestOverlap = overlap;
        }
    }
    return best;
}

// Glide nodes to new positions. Positions update every frame, so the links
// between nodes move along with them instead of jumping at the end.
export function animatePositions(
    setNodes: Dispatch<SetStateAction<Node[]>>,
    getNodes: () => Node[],
    targets: Positions,
    duration = 560
): Promise<void> {
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = new Map(getNodes().filter((n) => targets.has(n.id)).map((n) => [n.id, n.position]));
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    return new Promise((resolve) => {
        const t0 = performance.now();
        const frame = (now: number) => {
            const t = reduce ? 1 : Math.min(1, (now - t0) / duration);
            const k = ease(t);
            setNodes((ns) =>
                ns.map((n) => {
                    const to = targets.get(n.id);
                    const from = start.get(n.id);
                    if (!to || !from) return n;
                    return { ...n, position: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k } };
                })
            );
            if (t < 1) requestAnimationFrame(frame);
            else resolve();
        };
        requestAnimationFrame(frame);
    });
}
