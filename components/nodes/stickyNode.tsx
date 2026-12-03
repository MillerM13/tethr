"use client";
import { Trash2 } from "lucide-react";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";
import type { CSSProperties } from "react";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { useFlyTo } from "@/lib/useFlyTo";

// A quick sticky note: just colored paper and text, no header, nothing to link.
// Drop one next to anything as a reminder or annotation (S at the mouse, or the dock).

// Each sticky leans a little, always the same way (worked out from its id), so a
// handful of them looks hand-placed. It straightens up while you use it.
function tiltFor(id: string) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 7) - 3) * 0.5; // -1.5° to 1.5°
}

// Short notes get big text, longer ones get smaller text so they still fit
function sizeFor(text: string) {
    const n = text.trim().length;
    return n <= 40 ? "l" : n <= 120 ? "m" : "s";
}

export default function StickyNode({ id, data, selected }: NodeProps) {
    const { updateNodeData } = useReactFlow();
    const flyTo = useFlyTo();
    const text = typeof data?.text === "string" ? data.text : "";
    const removeNode = useDeleteNode(id, "sticky note");

    return (
        <>
            {/* Zoomed out: the same paper with the text big enough to read */}
            <div
                className="tt-far-card tt-far-sticky"
                aria-hidden="true"
                title="Double-click to zoom in"
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    void flyTo(id);
                }}
            >
                <div className="tt-far-sticky-text" data-size={sizeFor(text)}>
                    {text.trim() || "Sticky note"}
                </div>
            </div>

            <NodeResizer
                isVisible={selected}
                minWidth={120}
                minHeight={100}
                maxWidth={420}
                maxHeight={420}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />

            <div className="tt-node-body tt-sticky" style={{ "--tilt": `${tiltFor(id)}deg` } as CSSProperties}>
                <textarea
                    className="nodrag nowheel tt-sticky-text"
                    data-size={sizeFor(text)}
                    value={text}
                    placeholder="Write a quick note..."
                    aria-label="Sticky note"
                    onChange={(e) => updateNodeData(id, { text: e.target.value })}
                />
                <button className="nodrag tt-node-trash tt-sticky-trash" onClick={removeNode} aria-label="Delete sticky note" title="Delete">
                    <Trash2 size={13} />
                </button>
            </div>
        </>
    );
}
