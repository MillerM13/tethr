import type { Edge, Node } from "@xyflow/react";
import { ACTIVE_KEY, LIST_KEY, NODES_PREFIX, OLD_KEY } from "./storageKeys";
import { supabase } from "./supabase";
import { descendantIds } from "./nesting";

// parentId is set when the canvas lives inside another canvas (through a Canvas node)
export type CanvasInfo = { id: string; name: string; parentId?: string | null };
export type CanvasData = { nodes: Node[]; edges: Edge[] };

export interface CanvasStore {
    kind: "local" | "cloud";
    activeKey: string; // where the "last open canvas" is remembered
    debounceMs: number; // how long to wait after an edit before saving
    list(): Promise<CanvasInfo[]>;
    load(id: string): Promise<CanvasData>;
    save(id: string, data: CanvasData): Promise<void>;
    create(name: string, data?: CanvasData, parentId?: string | null): Promise<CanvasInfo>;
    rename(id: string, name: string): Promise<void>;
    remove(id: string): Promise<void>; // also removes every canvas inside it
}

// Every canvas starts blank, including your very first one (the empty screen shows how to add nodes)
export const EMPTY_CANVAS: CanvasData = { nodes: [], edges: [] };

export function errorMessage(err: unknown): string {
    if (err && typeof err === "object" && "message" in err) return String(err.message);
    return "Something went wrong.";
}

export function normalize(raw: unknown): CanvasData {
    if (Array.isArray(raw)) return { nodes: raw as Node[], edges: [] }; // very old saves
    if (raw && typeof raw === "object") {
        const o = raw as { nodes?: Node[]; edges?: Edge[] };
        return { nodes: o.nodes ?? [], edges: o.edges ?? [] };
    }
    return { nodes: [], edges: [] };
}

// Drop transient UI state so a click or drag-selection doesn't trigger a save
export function cleanForSave(data: CanvasData): CanvasData {
    return {
        nodes: data.nodes.map((n) => {
            const copy = { ...n };
            delete copy.selected;
            delete copy.dragging;
            return copy;
        }),
        edges: data.edges.map((e) => {
            const copy = { ...e };
            delete copy.selected;
            return copy;
        }),
    };
}

/* ---------------- Guest: this browser's localStorage ---------------- */

function readList(): CanvasInfo[] {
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

function writeList(list: CanvasInfo[]) {
    try {
        localStorage.setItem(LIST_KEY, JSON.stringify(list));
    } catch {}
}

function readSaved(id: string): CanvasData | null {
    try {
        const raw = localStorage.getItem(NODES_PREFIX + id);
        return raw ? normalize(JSON.parse(raw)) : null;
    } catch {
        return null;
    }
}

export const localStore: CanvasStore = {
    kind: "local",
    activeKey: ACTIVE_KEY,
    debounceMs: 300,
    async list() {
        const list = readList();
        writeList(list);
        return list;
    },
    async load(id) {
        return readSaved(id) ?? EMPTY_CANVAS;
    },
    async save(id, data) {
        // Ignore saves for a canvas that was just deleted
        if (!readList().some((c) => c.id === id)) return;
        localStorage.setItem(NODES_PREFIX + id, JSON.stringify(data));
    },
    async create(name, data = EMPTY_CANVAS, parentId = null) {
        const info: CanvasInfo = parentId ? { id: crypto.randomUUID(), name, parentId } : { id: crypto.randomUUID(), name };
        writeList([...readList(), info]);
        localStorage.setItem(NODES_PREFIX + info.id, JSON.stringify(data));
        return info;
    },
    async rename(id, name) {
        writeList(readList().map((c) => (c.id === id ? { ...c, name } : c)));
    },
    async remove(id) {
        const list = readList();
        const doomed = new Set([id, ...descendantIds(list, id)]);
        writeList(list.filter((c) => !doomed.has(c.id)));
        for (const gone of doomed) localStorage.removeItem(NODES_PREFIX + gone);
    },
};

// Local canvases worth copying into an account (for the "add to account" offer): every canvas
// with something on it, plus the canvases around it (its parents and the canvases inside it),
// so nested canvases arrive still connected
export function localCanvasesToCopy(): { id: string; name: string; parentId?: string | null; data: CanvasData }[] {
    const list = readList();
    const byId = new Map(list.map((c) => [c.id, c]));
    const keep = new Set<string>();
    for (const info of list) {
        const data = readSaved(info.id);
        if (!data || data.nodes.length === 0) continue;
        keep.add(info.id);
        let up = info.parentId ? byId.get(info.parentId) : undefined;
        while (up && !keep.has(up.id)) {
            keep.add(up.id);
            up = up.parentId ? byId.get(up.parentId) : undefined;
        }
    }
    for (const id of [...keep]) for (const inner of descendantIds(list, id)) keep.add(inner);
    return list
        .filter((c) => keep.has(c.id))
        .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId ?? null, data: readSaved(c.id) ?? EMPTY_CANVAS }));
}

/* ---------------- Signed in: Supabase ---------------- */

type CanvasRow = { id: string; name: string; parent_id?: string | null };

function fromRow(row: CanvasRow): CanvasInfo {
    return row.parent_id ? { id: row.id, name: row.name, parentId: row.parent_id } : { id: row.id, name: row.name };
}

export function cloudStore(userId: string): CanvasStore {
    function db() {
        if (!supabase) throw new Error("Accounts aren't set up in this copy of the app.");
        return supabase;
    }
    return {
        kind: "cloud",
        activeKey: `${ACTIVE_KEY}-${userId}`,
        debounceMs: 800,
        async list() {
            const { data, error } = await db()
                .from("canvases")
                .select("id, name, parent_id")
                .order("created_at", { ascending: true });
            if (error) throw error;
            return (data ?? []).map((row) => fromRow(row));
        },
        async load(id) {
            const { data, error } = await db().from("canvases").select("data").eq("id", id).single();
            if (error) throw error;
            return normalize(data?.data);
        },
        async save(id, canvas) {
            const { error } = await db()
                .from("canvases")
                .update({ data: canvas, updated_at: new Date().toISOString() })
                .eq("id", id);
            if (error) throw error;
        },
        async create(name, canvas = EMPTY_CANVAS, parentId = null) {
            const { data, error } = await db()
                .from("canvases")
                .insert({ user_id: userId, name, data: canvas, parent_id: parentId })
                .select("id, name, parent_id")
                .single();
            if (error) throw error;
            return fromRow(data);
        },
        async rename(id, name) {
            const { error } = await db().from("canvases").update({ name }).eq("id", id);
            if (error) throw error;
        },
        async remove(id) {
            // The database deletes the canvases inside it too (on delete cascade)
            const { error } = await db().from("canvases").delete().eq("id", id);
            if (error) throw error;
        },
    };
}