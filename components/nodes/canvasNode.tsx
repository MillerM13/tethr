"use client";
// ─────────────────────────────────────────────────────────────────────────────
// STUB (Phase 1). A bare-bones Canvas node so going in and out can be tested.
// Maverick builds the real one in Phase 2. See "Phase 2: Canvas node" in Notion.
// Everything it needs is already here: useNesting() and useCanvasSummary().
// ─────────────────────────────────────────────────────────────────────────────
import { useState } from "react";
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { useNesting, useCanvasSummary } from "@/components/nesting";
import type { CanvasNodeData } from "@/lib/nesting";

export default function CanvasNode({ data, selected }: NodeProps) {
    const { canvasId } = data as CanvasNodeData;
    const { canvases, enter, rename } = useNesting();
    const inner = canvases.find((c) => c.id === canvasId);
    const summary = useCanvasSummary(inner?.id);

    // While you type, the name lives in `draft`; it's saved when you press Enter or click away
    const [draft, setDraft] = useState<string | null>(null);
    function saveName() {
        const next = draft?.trim();
        if (inner && next && next !== inner.name) void rename(inner.id, next);
        setDraft(null);
    }

    return (
        <>
            <NodeResizer isVisible={selected} minWidth={220} minHeight={150} />
            <div
                className="tt-node-body"
                onDoubleClick={() => inner && enter(inner.id)}
                style={{ width: "100%", height: "100%", boxSizing: "border-box", padding: 14, borderRadius: 12, background: "var(--n-bg)", color: "var(--n-text)", border: "1px solid var(--n-accent)", display: "flex", flexDirection: "column", gap: 8 }}
            >
                {inner ? (
                    <>
                        <input
                            className="nodrag"
                            aria-label="Canvas name"
                            value={draft ?? inner.name}
                            onChange={(e) => setDraft(e.target.value)}
                            onBlur={saveName}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            style={{ fontSize: 16, fontWeight: 600, background: "transparent", border: "none", outline: "none", color: "inherit" }}
                        />
                        <div className="tt-canvas-summary" style={{ fontSize: 13, opacity: 0.7 }}>
                            {summary === null ? "…" : `${summary.nodes} node${summary.nodes === 1 ? "" : "s"}${summary.total ? ` · ${summary.done}/${summary.total} done` : ""}`}
                        </div>
                        <button className="tt-btn nodrag" style={{ marginTop: "auto" }} onClick={() => enter(inner.id)}>
                            Open
                        </button>
                    </>
                ) : (
                    <div style={{ fontSize: 13, opacity: 0.7 }}>This canvas was deleted.</div>
                )}
            </div>
        </>
    );
}
