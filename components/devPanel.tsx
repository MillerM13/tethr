"use client";
import { useEffect, useState } from "react";
import { useViewport, type Edge, type Node } from "@xyflow/react";
import { Code2, X } from "lucide-react";
import pkg from "../package.json";
import { describeNode } from "@/lib/nodeText";

// Developer mode: a peek behind the scenes, for explaining how tethr works.
// Everything here is read-only and only renders when the setting is on.

export const DEV_SAVE_EVENT = "tt-dev-save";
export type DevSave = { at: number; bytes: number; ms: number; where: "local" | "cloud"; ok: boolean };

// The canvas fires this after every save attempt (cheap, and nobody listens unless the panel is open)
export function reportSave(save: DevSave) {
    window.dispatchEvent(new CustomEvent<DevSave>(DEV_SAVE_EVENT, { detail: save }));
}

const versionOf = (name: string) => {
    const deps = pkg.dependencies as Record<string, string>;
    return (deps[name] ?? "").replace(/^[\^~]/, "");
};
const BUILT_WITH = [
    ["Next.js", versionOf("next")],
    ["React", versionOf("react")],
    ["React Flow", versionOf("@xyflow/react")],
    ["Supabase JS", versionOf("@supabase/supabase-js")],
];

const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });

export default function DevPanel({
    nodes,
    edges,
    storeKind,
    debounceMs,
    onClose,
}: {
    nodes: Node[];
    edges: Edge[];
    storeKind: "local" | "cloud";
    debounceMs: number;
    onClose: () => void;
}) {
    const { x, y, zoom } = useViewport();
    const [saves, setSaves] = useState<DevSave[]>([]);

    useEffect(() => {
        const onSave = (e: Event) => setSaves((list) => [(e as CustomEvent<DevSave>).detail, ...list].slice(0, 6));
        window.addEventListener(DEV_SAVE_EVENT, onSave);
        return () => window.removeEventListener(DEV_SAVE_EVENT, onSave);
    }, []);

    const counts = new Map<string, number>();
    const label = (type?: string) => (type === "sticky" ? "quick note" : type ?? "node");
    for (const n of nodes) counts.set(label(n.type), (counts.get(label(n.type)) ?? 0) + 1);
    const selected = nodes.filter((n) => n.selected);
    const node = selected.length === 1 ? selected[0] : undefined;

    return (
        <aside className="tt-dev" aria-label="Developer mode">
            <header>
                <Code2 size={14} />
                <span>Behind the scenes</span>
                <button onClick={onClose} aria-label="Turn off developer mode" title="Turn off developer mode">
                    <X size={13} />
                </button>
            </header>

            <section>
                <h4>Canvas</h4>
                <dl>
                    <dt>Nodes</dt>
                    <dd>
                        {nodes.length}
                        {counts.size > 0 && <small> ({[...counts].map(([t, c]) => `${c} ${t}`).join(", ")})</small>}
                    </dd>
                    <dt>Links</dt>
                    <dd>{edges.length}</dd>
                    <dt>Camera</dt>
                    <dd>
                        {Math.round(zoom * 100)}% at ({Math.round(-x / zoom)}, {Math.round(-y / zoom)})
                    </dd>
                </dl>
            </section>

            <section>
                <h4>Saving</h4>
                <dl>
                    <dt>Where</dt>
                    <dd>{storeKind === "cloud" ? "Supabase (your account)" : "This browser (localStorage)"}</dd>
                    <dt>When</dt>
                    <dd>{debounceMs} ms after you stop editing</dd>
                </dl>
                {saves.length === 0 ? (
                    <p className="tt-dev-muted">Edit something to see it save.</p>
                ) : (
                    <ul className="tt-dev-log">
                        {saves.map((s) => (
                            <li key={s.at} className={s.ok ? "" : "bad"}>
                                <span>{clock(s.at)}</span>
                                <span>{s.ok ? `${kb(s.bytes)} JSON` : "failed"}</span>
                                <span>{s.ms} ms</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section>
                <h4>Selected node</h4>
                {node ? (
                    <>
                        <dl>
                            <dt>Type</dt>
                            <dd>
                                {label(node.type)} · <code>{node.id.slice(0, 8)}</code>
                            </dd>
                            <dt>Title</dt>
                            <dd>{describeNode(node).title}</dd>
                            <dt>Position</dt>
                            <dd>
                                {Math.round(node.position.x)}, {Math.round(node.position.y)}
                                {node.measured?.width ? ` · ${Math.round(node.measured.width)}×${Math.round(node.measured.height ?? 0)}` : ""}
                            </dd>
                        </dl>
                        <pre className="tt-dev-json nowheel">{JSON.stringify(node.data, null, 2)}</pre>
                    </>
                ) : (
                    <p className="tt-dev-muted">Click a node to see the data it saves.</p>
                )}
            </section>

            <footer>
                {BUILT_WITH.map(([name, v]) => (
                    <span key={name}>
                        {name} <b>{v}</b>
                    </span>
                ))}
            </footer>
        </aside>
    );
}
