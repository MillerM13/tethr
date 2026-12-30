import type { Node } from "@xyflow/react";

const KIND: Record<string, string> = {
    checklist: "Checklist",
    note: "Note",
    calendar: "Calendar",
    kanban: "Kanban board",
    sticky: "Quick note",
    canvas: "Canvas",
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

// A readable title plus all searchable text for any node
export function describeNode(n: Node): { title: string; kind: string; body: string } {
    const d = (n.data ?? {}) as Record<string, unknown>;
    const kind = KIND[n.type ?? ""] ?? n.type ?? "Node";
    // A sticky has no title, so its first line stands in for one
    const firstLine = n.type === "sticky" ? str(d.text).trim().split("\n")[0].slice(0, 60) : "";
    const title = str(d.title).trim() || firstLine || kind;
    const parts: string[] = [];
    if (Array.isArray(d.items)) {
        for (const item of d.items) parts.push(str((item as { text?: unknown })?.text));
    }
    parts.push(str(d.text));
    return { title, kind, body: parts.filter(Boolean).join("\n") };
}
