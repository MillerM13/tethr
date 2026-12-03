"use client";
import { Check, Focus, Link2, Pin, StickyNote, Trash2, Wand2 } from "lucide-react";
import { NodeResizer, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { MenuItem, MenuShell } from "@/components/contextMenu";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { useFlyTo } from "@/lib/useFlyTo";
import { useFromNodes } from "@/lib/useFromNodes";
import { describeNode } from "@/lib/nodeText";
import { closeness, stuckTo } from "@/lib/tidy";
import { preConfirmed } from "@/lib/deleteConfirm";
import { isDraggingNode, lastPressedNode } from "@/lib/useDragAnywhere";

// A quick note: jot something down, usually about the node next to it.
// It works like a Note: click the text to type, press and move anywhere to drag it.
// A brand-new one opens ready to type, and if you click away without writing
// anything it removes itself, so a stray S press leaves nothing behind.

// Notes that should open ready to type the moment they appear (just added)
const editOnMount = new Set<string>();

// A new note takes a moment to appear. Anything typed in that moment is held here
// and put into the note, instead of setting off canvas shortcuts (like C making a checklist).
let early: { id: string; text: string; until: number } | null = null;
function holdEarlyKeys(e: KeyboardEvent) {
    if (!early || performance.now() > early.until) return stopHolding();
    if ((e.target as HTMLElement | null)?.closest?.("input, textarea, [contenteditable='true']")) return stopHolding();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1) early.text += e.key;
    else if (e.key === "Enter") early.text += "\n";
    else if (e.key === "Backspace") early.text = early.text.slice(0, -1);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
}
function stopHolding() {
    window.removeEventListener("keydown", holdEarlyKeys, true);
}
function takeEarlyKeys(id: string) {
    stopHolding();
    const text = early?.id === id ? early.text : "";
    early = null;
    return text;
}

export function editWhenAdded(id: string) {
    editOnMount.add(id);
    early = { id, text: "", until: performance.now() + 1500 };
    window.addEventListener("keydown", holdEarlyKeys, true);
}

// Each note leans a little, always the same way (worked out from its id), so a few of
// them look hand-placed. It straightens up when you hover, select, or type in it.
function tiltFor(id: string) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return ((Math.abs(h) % 5) - 2) * 0.6; // -1.2° to 1.2°
}

const MAX_H = 420;

// Short notes get bigger text
function sizeFor(text: string) {
    const n = text.trim().length;
    return n <= 40 ? "l" : n <= 120 ? "m" : "s";
}

export default function StickyNode({ id, data, selected }: NodeProps) {
    const { updateNodeData, deleteElements, getNodes, setNodes } = useReactFlow();
    const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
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
                const pinned = (me?.data as { pinned?: unknown } | undefined)?.pinned === true;
                return h ? { id: h.id, title: describeNode(h).title, pinned } : null;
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
            if (document.activeElement === el) {
                const typed = takeEarlyKeys(id);
                if (typed) updateNodeData(id, { text: el.value + typed });
                requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
            } else if (++tries < 20) timer = setTimeout(focus, 25);
            else takeEarlyKeys(id);
        };
        focus();
        return () => clearTimeout(timer);
    }, [fresh, id, updateNodeData]);

    // Grow taller as you type (up to the max size), so long notes don't need a scrollbar
    useLayoutEffect(() => {
        const el = field.current;
        if (!el) return;
        const extra = el.scrollHeight - el.clientHeight;
        if (extra <= 1) return;
        setNodes((ns) =>
            ns.map((n) => {
                if (n.id !== id) return n;
                const h = Number(n.style?.height) || n.measured?.height || 120;
                const next = Math.min(MAX_H, Math.ceil(h + extra));
                return next > h ? { ...n, style: { ...n.style, height: next } } : n;
            })
        );
    }, [text, id, setNodes]);

    // The "which node is this about?" menu: the closest nodes, nearest first
    const nearby = menuAt
        ? (() => {
              const all = getNodes();
              const me = all.find((n) => n.id === id);
              if (!me) return [];
              return all
                  .filter((n) => n.type !== "sticky")
                  .map((n) => ({ n, gap: closeness(me, n).gap }))
                  .sort((a, b) => a.gap - b.gap)
                  .slice(0, 6)
                  .map(({ n }) => ({ id: n.id, title: describeNode(n).title }));
          })()
        : [];
    const closeMenu = useCallback(() => setMenuAt(null), []);
    const pinTo = (nodeId: string) => updateNodeData(id, { attachedTo: nodeId, pinned: true });
    const followNearest = () => updateNodeData(id, { attachedTo: undefined, pinned: undefined });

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
                maxHeight={MAX_H}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />

            <div className="tt-node-body tt-sticky" style={{ "--tilt": `${tiltFor(id)}deg` } as CSSProperties}>
                <div className="tt-sticky-head">
                    <button
                        className={`nodrag tt-sticky-host${host ? "" : " none"}${host?.pinned ? " pinned" : ""}`}
                        onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            setMenuAt(menuAt ? null : { x: r.left, y: r.bottom + 6 });
                        }}
                        title={
                            host
                                ? host.pinned
                                    ? `Pinned to "${host.title}". Click to change.`
                                    : `About "${host.title}" (the node it's next to). Click to pin it or choose another.`
                                : "Choose which node this note is about"
                        }
                        aria-haspopup="menu"
                        aria-expanded={!!menuAt}
                    >
                        {host ? host.pinned ? <Pin size={11} /> : <Link2 size={11} /> : <StickyNote size={11} />}
                        <span>{host ? host.title : "Quick note"}</span>
                    </button>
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
                    style={{ scrollbarWidth: "thin", scrollbarColor: "color-mix(in srgb, var(--ink) 28%, transparent) transparent" }}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.preventDefault();
                            e.currentTarget.blur();
                        }
                    }}
                />
            </div>

            {menuAt &&
                createPortal(
                    <MenuShell x={menuAt.x} y={menuAt.y} onClose={closeMenu}>
                        <div className="tt-ctx-label">This note is about</div>
                        <MenuItem
                            icon={!host?.pinned ? <Check size={15} /> : <Wand2 size={15} />}
                            label="Whatever it's next to"
                            onClick={() => {
                                followNearest();
                                closeMenu();
                            }}
                        />
                        {nearby.length > 0 && <div className="tt-ctx-sep" />}
                        {nearby.length > 0 && <div className="tt-ctx-label">Pin to a node</div>}
                        {nearby.map((n) => (
                            <MenuItem
                                key={n.id}
                                icon={host?.pinned && host.id === n.id ? <Check size={15} /> : <Pin size={15} />}
                                label={n.title}
                                onClick={() => {
                                    pinTo(n.id);
                                    closeMenu();
                                }}
                            />
                        ))}
                        {host && <div className="tt-ctx-sep" />}
                        {host && (
                            <MenuItem
                                icon={<Focus size={15} />}
                                label={`Go to ${host.title}`}
                                onClick={() => {
                                    closeMenu();
                                    void flyTo(host.id);
                                }}
                            />
                        )}
                    </MenuShell>,
                    document.body
                )}
        </>
    );
}
