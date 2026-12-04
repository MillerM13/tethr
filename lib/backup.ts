import { APP_PREFIX, LIST_KEY, NODES_PREFIX, SETTINGS_KEY } from "./storageKeys";

type CanvasInfo = { id: string; name: string };

function readCanvas(id: string): { nodes: unknown[]; edges: unknown[] } {
    try {
        const raw = localStorage.getItem(NODES_PREFIX + id);
        if (!raw) return { nodes: [], edges: [] };
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return { nodes: parsed, edges: [] };
        return { nodes: parsed.nodes ?? [], edges: parsed.edges ?? [] };
    } catch {
        return { nodes: [], edges: [] };
    }
}

function readList(): CanvasInfo[] {
    try {
        return JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]");
    } catch {
        return [];
    }
}

export function exportBackup() {
    return {
        app: "tethr",
        version: 1,
        exportedAt: new Date().toISOString(),
        canvases: readList().map((c) => ({ name: c.name, ...readCanvas(c.id) })),
    };
}

export function downloadJson(filename: string, data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// Adds the backup's canvases as new canvases (never overwrites existing ones)
export function importBackup(text: string): number {
    const data = JSON.parse(text);
    if (data?.app !== "tethr" || !Array.isArray(data.canvases)) {
        throw new Error("That file doesn't look like a Tethr backup.");
    }
    const list = readList();
    for (const c of data.canvases) {
        const id = crypto.randomUUID();
        localStorage.setItem(
            NODES_PREFIX + id,
            JSON.stringify({ nodes: c.nodes ?? [], edges: c.edges ?? [] })
        );
        list.push({ id, name: String(c.name ?? "Imported canvas") });
    }
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
    return data.canvases.length;
}

export function clearAllData() {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(APP_PREFIX) || k === SETTINGS_KEY )) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
}
// ---------- Working through a store (this browser as a guest, or your account when signed in) ----------

type Store = import("./store").CanvasStore;

// Every canvas in the store, in the same backup format as above
export async function exportFrom(store: Store) {
    const list = await store.list();
    const canvases = [];
    for (const c of list) {
        const data = await store.load(c.id);
        canvases.push({ name: c.name, nodes: data.nodes, edges: data.edges });
    }
    return { app: "tethr", version: 1, exportedAt: new Date().toISOString(), canvases };
}

// Adds a backup's canvases to the store as new canvases (never overwrites). Returns how many.
export async function importInto(store: Store, text: string): Promise<number> {
    let data: { app?: unknown; canvases?: unknown };
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("That file doesn't look like a Tethr backup.");
    }
    if (data?.app !== "tethr" || !Array.isArray(data.canvases)) throw new Error("That file doesn't look like a Tethr backup.");
    const { normalize } = await import("./store");
    for (const c of data.canvases as { name?: unknown; nodes?: unknown; edges?: unknown }[]) {
        await store.create(String(c?.name ?? "Imported canvas"), normalize({ nodes: c?.nodes ?? [], edges: c?.edges ?? [] }));
    }
    return data.canvases.length;
}

// Deletes every canvas in the store. Signed in, that's every canvas in your account
// (the database only lets you delete your own). Returns how many were deleted.
export async function deleteAllCanvases(store: Store): Promise<number> {
    const list = await store.list();
    for (const c of list) await store.remove(c.id);
    try {
        localStorage.removeItem(store.activeKey);
    } catch {}
    return list.length;
}
