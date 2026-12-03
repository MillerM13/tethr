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

// A quick note: jot something down, usually about the node next to it.
// It drags like every other node (hand cursor). Double-click it, or select it and
// press Enter, to type. A brand-new one opens ready to type, and one left empty
// removes itself when you click away, so a stray S press leaves nothing behind.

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
    const [editing, setEditing] = useState(() => editOnMount.has(id));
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

    // Typing mode: cursor at the end of the text. A brand-new node stays invisible for a
    // moment while React Flow measures it, and hidden things can't take focus, so keep trying briefly.
    useEffect(() => {
        if (!editing) return;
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
    }, [editing]);

    // Selected (not typing) + Enter starts typing, like renaming a file
    useEffect(() => {
        if (!selected || editing) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
            if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
            if (document.documentElement.classList.contains("tt-presenting")) return;
            e.preventDefault();
            setEditing(true);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [selected, editing]);

    async function stopEditing() {
        setEditing(false);
        if (text.trim()) return;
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
                isVisible={selected && !editing}
                minWidth={140}
                minHeight={90}
                maxWidth={420}
                maxHeight={420}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />

            <div
                className={`tt-node-body tt-sticky${editing ? " editing" : ""}`}
                style={{ "--tilt": `${tiltFor(id)}deg` } as CSSProperties}
                onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditing(true);
                }}
            >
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
                    className={`tt-sticky-text${editing ? " nodrag nowheel" : ""}`}
                    data-size={sizeFor(text)}
                    value={text}
                    readOnly={!editing}
                    tabIndex={editing ? 0 : -1}
                    placeholder={editing ? "Jot it down..." : "Double-click to write"}
                    aria-label="Quick note"
                    onChange={(e) => updateNodeData(id, { text: e.target.value })}
                    onBlur={() => void stopEditing()}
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
