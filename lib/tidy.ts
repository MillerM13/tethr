import type { Dispatch, SetStateAction } from "react";
import type { Edge, Node, XYPosition } from "@xyflow/react";
import { isLocked, readingOrder } from "./layers";

const GAP = 56;

function size(n: Node) {
    return {
        w: n.measured?.width ?? n.width ?? (Number(n.style?.width) || 250),
        h: n.measured?.height ?? n.height ?? (Number(n.style?.height) || 250),
    };
}

type Unit = { ids: string[]; offsets: Map<string, XYPosition>; w: number; h: number; first: Node };

// Work out a neat layout. Each board keeps the checklists and notes linked to it
// stacked right beside it; everything else is packed into rows in reading order.
// Locked nodes never move. Pass ids to tidy only some nodes (like a selection).
export function tidyLayout(nodes: Node[], edges: Edge[], ids?: Set<string>): Map<string, XYPosition> {
    const movable = readingOrder(nodes.filter((n) => (!ids || ids.has(n.id)) && !isLocked(n)));
    const byId = new Map(movable.map((n) => [n.id, n]));
    const used = new Set<string>();
    const units: Unit[] = [];

    for (const board of movable.filter((n) => n.type === "kanban")) {
        const linked = edges
            .filter((e) => e.target === board.id && byId.has(e.source) && !used.has(e.source))
            .map((e) => byId.get(e.source)!);
        const items = readingOrder(linked);
        const offsets = new Map<string, XYPosition>();
        // Stack the lists in columns to the board's left, starting a new column
        // once a column gets much taller than the board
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
            used.add(it.id);
        }
        const bx = items.length ? colX + colW + GAP : 0;
        offsets.set(board.id, { x: bx, y: 0 });
        used.add(board.id);
        units.push({
            ids: [...items.map((i) => i.id), board.id],
            offsets,
            w: bx + size(board).w,
            h: Math.max(tallest, size(board).h),
            first: items[0] ?? board,
        });
    }
    for (const n of movable) {
        if (used.has(n.id)) continue;
        const { w, h } = size(n);
        units.push({ ids: [n.id], offsets: new Map([[n.id, { x: 0, y: 0 }]]), w, h, first: n });
    }
    if (units.length === 0) return new Map();

    // Keep the original reading order of the groups, and start where the nodes already are
    const order = new Map(readingOrder(units.map((u) => u.first)).map((n, i) => [n.id, i]));
    units.sort((a, b) => order.get(a.first.id)! - order.get(b.first.id)!);
    const originX = Math.min(...movable.map((n) => n.position.x));
    const originY = Math.min(...movable.map((n) => n.position.y));
    const area = units.reduce((sum, u) => sum + (u.w + GAP) * (u.h + GAP), 0);
    const rowWidth = Math.max(Math.max(...units.map((u) => u.w)), Math.sqrt(area) * 1.6, 1100);

    const result = new Map<string, XYPosition>();
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (const u of units) {
        if (x > 0 && x + u.w > rowWidth) {
            x = 0;
            y += rowH + GAP;
            rowH = 0;
        }
        for (const id of u.ids) {
            const o = u.offsets.get(id)!;
            result.set(id, { x: Math.round(originX + x + o.x), y: Math.round(originY + y + o.y) });
        }
        x += u.w + GAP;
        rowH = Math.max(rowH, u.h);
    }
    return result;
}

// Glide nodes to new positions. Positions update every frame, so the links
// between nodes move along with them instead of jumping at the end.
export function animatePositions(
    setNodes: Dispatch<SetStateAction<Node[]>>,
    getNodes: () => Node[],
    targets: Map<string, XYPosition>,
    duration = 520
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
