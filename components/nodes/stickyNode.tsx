"use client";
import { Link2, StickyNote, Trash2 } from "lucide-react";
import { NodeResizer, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { useFlyTo } from "@/lib/useFlyTo";
import { useFromNodes } from "@/lib/useFromNodes";
import { describeNode } from "@/lib/nodeText";
import { stuckTo } from "@/lib/tidy";
import { preConfirmed } from "@/lib/deleteConfirm";
import { isDraggingNode, lastPressedNode } from "@/lib/useDragAnywhere";

// A quick note: jot something down, usually about the node next to it.
// It works like a Note: click the text to type, press and move anywhere to drag it.
// A brand-new one opens ready to type, and if you click away without writing
// anything it removes itself, so a stray S press leaves nothing behind.

// Stickies that should open in typing mode the moment they appear (just added)
const editOnMount = new Set<string>();
export const editWhenAdded = (id: string) => editOnMount.add(id);

// Each note leans a little, always the same way (worked out from its id), so a few of
// them look hand-placed. It straightens up when you hover, select, or type in it.
function tiltFor(id: string) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 5) - 2) * 0.6; // -1.2° to 1.2°
}

// Short notes get bigger text
function sizeFor(text: string) {
    const n = text.trim().length;
    return n <= 40 ? "l" : n <= 120 ? "m" : "s";
}

export default function StickyNode({ id, data, selected }: NodeProps) {
    const { updateNodeData, deleteElements } = useReactFlow();
    const flyTo = useFlyTo();
    const text = typeof data?.text === "string" ? data.text : "";
    const removeNode = useDeleteNode(id, "quick note");
    const [fresh] = useState(() => editOnMount.has(id)); // just added, never written in
    const field = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        editOnMount.delete(id);
    }, [id]);

    // The node this note is about (the one it's sitting on or next to), live as you move it
    const host = useFromNodes(
        useCallback(
            (nodes: Node[]) => {
                const me = nodes.find((n) => n.id === id);
                const h = me && stuckTo(me, nodes);
                return h ? { id: h.id, title: describeNode(h).title } : null;
            },
            [id]
        )
    );

    // A new note opens with the cursor in it. A brand-new node stays invisible for a moment
    // while React Flow measures it, and hidden things can't take focus, so keep trying briefly.
    useEffect(() => {
        if (!fresh) return;
        let tries = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const focus = () => {
            const el = field.current;
            if (!el) return;
            el.focus();
            if (document.activeElement === el) el.setSelectionRange(el.value.length, el.value.length);
            else if (++tries < 20) timer = setTimeout(focus, 25);
        };
        focus();
        return () => clearTimeout(timer);
    }, [fresh]);

    async function onLeave() {
        // Only a note that was just added and never written in tidies itself away
        if (!fresh || text.trim()) return;
        // Pressing on the note itself (to drag it, say) or any drag isn't "leaving" it
        if (isDraggingNode() || lastPressedNode() === id) return;
        // Nothing written: tidy it away without asking
        preConfirmed.add(id);
        await deleteElements({ nodes: [{ id }] });
        preConfirmed.delete(id);
    }

    return (
        <>
            {/* Zoomed out: the same note, text sized for the screen */}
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
                    {text.trim() || "Quick note"}
                </div>
            </div>

            <NodeResizer
                isVisible={selected}
                minWidth={140}
                minHeight={90}
                maxWidth={420}
                maxHeight={420}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />

            <div className="tt-node-body tt-sticky" style={{ "--tilt": `${tiltFor(id)}deg` } as CSSProperties}>
                <div className="tt-sticky-head">
                    {host ? (
                        <button
                            className="nodrag tt-sticky-host"
                            onClick={() => void flyTo(host.id)}
                            title={`About "${host.title}". Click to go there.`}
                        >
                            <Link2 size={11} />
                            <span>{host.title}</span>
                        </button>
                    ) : (
                        <span className="tt-sticky-label">
                            <StickyNote size={11} />
                            Quick note
                        </span>
                    )}
                    <button className="nodrag tt-node-trash tt-sticky-trash" onClick={removeNode} aria-label="Delete quick note" title="Delete">
                        <Trash2 size={12} />
                    </button>
                </div>
                <textarea
                    ref={field}
                    className="nodrag nowheel tt-sticky-text"
                    data-size={sizeFor(text)}
                    value={text}
                    placeholder="Jot it down..."
                    aria-label="Quick note"
                    onChange={(e) => updateNodeData(id, { text: e.target.value })}
                    onBlur={() => void onLeave()}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.preventDefault();
                            e.currentTarget.blur();
                        }
                    }}
                />
            </div>
        </>
    );
}
