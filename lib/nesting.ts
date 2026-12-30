// Canvases inside canvases.
//
// A Canvas node on one canvas points at another canvas through data.canvasId. That inner
// canvas is an ordinary saved canvas whose parentId is the canvas the node sits on. Everything
// here is plain logic on the list of canvases, so it works the same for guests and accounts.
import type { Edge, Node } from "@xyflow/react";
import type { CanvasData, CanvasInfo } from "./store";

export const CANVAS_NODE = "canvas";

export type CanvasNodeData = { canvasId?: string };

// Canvases shown in the canvas menu: the ones not inside another canvas.
// A canvas whose parent no longer exists counts as top level, so it can never get lost.
export function topLevel(list: CanvasInfo[]): CanvasInfo[] {
    const ids = new Set(list.map((c) => c.id));
    return list.filter((c) => !c.parentId || !ids.has(c.parentId));
}

// The trail from the top-level canvas down to `id`: [My Canvas, School, CSCI 331]
export function pathTo(list: CanvasInfo[], id: string): CanvasInfo[] {
    const byId = new Map(list.map((c) => [c.id, c]));
    const path: CanvasInfo[] = [];
    const seen = new Set<string>();
    let current = byId.get(id);
    while (current && !seen.has(current.id)) {
        seen.add(current.id);
        path.unshift(current);
        current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return path;
}

export function childrenOf(list: CanvasInfo[], id: string): CanvasInfo[] {
    return list.filter((c) => c.parentId === id);
}

// Every canvas inside `id`, at any depth (not including `id` itself)
export function descendantIds(list: CanvasInfo[], id: string): string[] {
    const out: string[] = [];
    const queue = [id];
    const seen = new Set([id]);
    while (queue.length) {
        const parent = queue.shift()!;
        for (const c of list) {
            if (c.parentId === parent && !seen.has(c.id)) {
                seen.add(c.id);
                out.push(c.id);
                queue.push(c.id);
            }
        }
    }
    return out;
}

// The inner canvases that Canvas nodes on this canvas point at
export function referencedCanvasIds(nodes: Node[]): Set<string> {
    const ids = new Set<string>();
    for (const n of nodes) {
        const id = n.type === CANVAS_NODE ? (n.data as CanvasNodeData)?.canvasId : undefined;
        if (id) ids.add(id);
    }
    return ids;
}

// Point Canvas nodes at new canvas ids (used when canvases are copied and get new ids)
export function remapCanvasRefs(data: CanvasData, newIds: Map<string, string>): CanvasData {
    return {
        nodes: data.nodes.map((n) => {
            const old = n.type === CANVAS_NODE ? (n.data as CanvasNodeData)?.canvasId : undefined;
            const next = old ? newIds.get(old) : undefined;
            return next ? { ...n, data: { ...n.data, canvasId: next } } : n;
        }),
        edges: data.edges,
    };
}

// Parents before children, so a parent always exists by the time its children are created
export function parentsFirst<T extends { id: string; parentId?: string | null }>(list: T[]): T[] {
    const ids = new Set(list.map((c) => c.id));
    const placed = new Set<string>();
    const out: T[] = [];
    let remaining = [...list];
    while (remaining.length) {
        const ready = remaining.filter((c) => !c.parentId || !ids.has(c.parentId) || placed.has(c.parentId));
        // A loop in the parent links (shouldn't happen): place the rest as they are
        const batch = ready.length ? ready : remaining;
        for (const c of batch) {
            out.push(c);
            placed.add(c.id);
        }
        remaining = remaining.filter((c) => !placed.has(c.id));
    }
    return out;
}

type CopyItem = { id: string; name: string; parentId?: string | null; data: CanvasData };
type CopyTarget = {
    create(name: string, data?: CanvasData, parentId?: string | null): Promise<CanvasInfo>;
    save(id: string, data: CanvasData): Promise<void>;
};

// Copies canvases into a store, keeping nested canvases connected. Each copy gets a new id,
// so this happens in two passes: create every canvas (parents first, so each child can point at
// its new parent), then save the contents with Canvas nodes pointing at the new ids.
// A canvas whose parent isn't part of the copy becomes top level. Returns the new canvases.
export async function copyCanvases(items: CopyItem[], into: CopyTarget): Promise<CanvasInfo[]> {
    const newIds = new Map<string, string>();
    const created: CanvasInfo[] = [];
    for (const item of parentsFirst(items)) {
        const parent = item.parentId ? newIds.get(item.parentId) ?? null : null;
        const info = await into.create(item.name, { nodes: [], edges: [] }, parent);
        newIds.set(item.id, info.id);
        created.push(info);
    }
    for (const item of items) {
        await into.save(newIds.get(item.id)!, remapCanvasRefs(item.data, newIds));
    }
    return created;
}

// Remove the links that touched any of these nodes
export function withoutNodes(data: CanvasData, nodeIds: Set<string>): CanvasData {
    return {
        nodes: data.nodes.filter((n) => !nodeIds.has(n.id)),
        edges: data.edges.filter((e: Edge) => !nodeIds.has(e.source) && !nodeIds.has(e.target)),
    };
}
