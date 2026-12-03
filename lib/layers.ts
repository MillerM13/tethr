import type { Node } from "@xyflow/react";

export type LayerMove = "front" | "forward" | "backward" | "back";

// Nodes in reading order: top to bottom in rows, left to right within a row
export function readingOrder(nodes: Node[]) {
    const center = (n: Node) => ({
        x: n.position.x + (n.measured?.width ?? 0) / 2,
        y: n.position.y + (n.measured?.height ?? 0) / 2,
    });
    return [...nodes].sort((a, b) => {
        const ca = center(a);
        const cb = center(b);
        const rowA = Math.floor(ca.y / 300);
        const rowB = Math.floor(cb.y / 300);
        return rowA - rowB || ca.x - cb.x;
    });
}

// Highest zIndex on the canvas (new nodes go one above this)
export function topZ(nodes: Node[]) {
    return nodes.reduce((max, n) => Math.max(max, n.zIndex ?? 0), 0);
}

function overlaps(a: Node, b: Node) {
    const aw = a.measured?.width ?? a.width ?? 0;
    const ah = a.measured?.height ?? a.height ?? 0;
    const bw = b.measured?.width ?? b.width ?? 0;
    const bh = b.measured?.height ?? b.height ?? 0;
    return (
        a.position.x < b.position.x + bw &&
        b.position.x < a.position.x + aw &&
        a.position.y < b.position.y + bh &&
        b.position.y < a.position.y + ah
    );
}

// Moves nodes in the stack, then renumbers everything 1..n so z-values stay tidy.
// "forward"/"backward" hop past the next node that actually overlaps, like Figma,
// so every click visibly changes something.
export function restack(nodes: Node[], ids: string[], move: LayerMove): Node[] {
    const picked = new Set(ids);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let order = nodes
        .map((n, i) => ({ n, i }))
        .sort((a, b) => (a.n.zIndex ?? 0) - (b.n.zIndex ?? 0) || a.i - b.i)
        .map(({ n }) => n.id);

    if (move === "front" || move === "back") {
        const mine = order.filter((id) => picked.has(id));
        const rest = order.filter((id) => !picked.has(id));
        order = move === "front" ? [...rest, ...mine] : [...mine, ...rest];
    } else {
        const seq = order.filter((id) => picked.has(id));
        if (move === "forward") seq.reverse();
        for (const id of seq) {
            const i = order.indexOf(id);
            const me = byId.get(id)!;
            let j = -1;
            if (move === "forward") {
                j = order.findIndex((o, k) => k > i && !picked.has(o) && overlaps(me, byId.get(o)!));
            } else {
                for (let k = i - 1; k >= 0; k--) {
                    if (!picked.has(order[k]) && overlaps(me, byId.get(order[k])!)) {
                        j = k;
                        break;
                    }
                }
            }
            if (j === -1) continue; // nothing overlapping in that direction
            order.splice(i, 1);
            order.splice(j, 0, id);
        }
    }

    const z = new Map(order.map((id, i) => [id, i + 1]));
    return nodes.map((n) => (n.zIndex === z.get(n.id) ? n : { ...n, zIndex: z.get(n.id) }));
}

export function duplicateNodes(nodes: Node[], ids: string[]): Node[] {
    const picked = new Set(ids);
    let z = topZ(nodes);
    const copies = nodes
        .filter((n) => picked.has(n.id))
        .map((n) => ({
            ...n,
            id: crypto.randomUUID(),
            position: { x: n.position.x + 32, y: n.position.y + 32 },
            data: structuredClone(n.data),
            selected: true,
            dragging: false,
            zIndex: ++z,
        }));
    return [...nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), ...copies];
}

function toggleClass(cls: string | undefined, name: string, on: boolean) {
    const set = new Set((cls ?? "").split(/\s+/).filter(Boolean));
    if (on) set.add(name);
    else set.delete(name);
    return set.size ? [...set].join(" ") : undefined;
}

export const isLocked = (n: Node) => n.draggable === false;

// Locked nodes can't be dragged or deleted, and show a lock badge
export function setLocked(nodes: Node[], ids: string[] | "all", locked: boolean): Node[] {
    const picked = ids === "all" ? null : new Set(ids);
    return nodes.map((n) =>
        picked && !picked.has(n.id)
            ? n
            : {
                  ...n,
                  draggable: locked ? false : undefined,
                  deletable: locked ? false : undefined,
                  className: toggleClass(n.className, "tt-locked", locked),
              }
    );
}
