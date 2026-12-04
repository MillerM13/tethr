"use client";
import { Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { NodeResizer, useReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { useFromNodes } from "@/lib/useFromNodes";
import { useOverFlowing } from "@/lib/useOverFlowing";
import { useNodeScale } from "@/lib/useNodeScale";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { useFlyTo } from "@/lib/useFlyTo";
import { STATUSES, isStatus, itemStatus, type Status } from "./status";
import { BoardHandles, sidesFor, useLinkedIds } from "./links";
import FarCard, { KindIcon } from "./farCard";

type Card = {
    key: string; // unique across the board
    nodeId: string; // the checklist or note this card lives in
    itemId?: string; // set for checklist items, missing for notes
    kind: "checklist" | "note";
    title: string;
    source: string;
    status: Status;
};

type ChecklistItem = { id: string; text: string; done?: boolean; status?: unknown };

const DRAG_TYPE = "application/x-kanban-card";

function cleanTitle(raw: unknown, fallback: string) {
    return typeof raw === "string" && raw.trim() ? raw.trim() : fallback;
}

// Gather the items and notes from the nodes linked to this board
function collectCards(nodes: Node[], linked: Set<string>): Card[] {
    const cards: Card[] = [];
    for (const n of nodes) {
        if (!linked.has(n.id)) continue;
        if (n.type === "checklist") {
            const listTitle = cleanTitle(n.data?.title, "Checklist");
            const items = Array.isArray(n.data?.items) ? (n.data.items as ChecklistItem[]) : [];
            for (const item of items) {
                cards.push({
                    key: `${n.id}:${item.id}`,
                    nodeId: n.id,
                    itemId: item.id,
                    kind: "checklist",
                    title: item.text,
                    source: listTitle,
                    status: itemStatus(item),
                });
            }
        } else if (n.type === "note") {
            const text = typeof n.data?.text === "string" ? n.data.text.trim() : "";
            cards.push({
                key: n.id,
                nodeId: n.id,
                kind: "note",
                title: cleanTitle(n.data?.title, "Note"),
                source: text ? text.split("\n")[0] : "Note",
                status: isStatus(n.data?.status) ? n.data.status : "todo",
            });
        }
    }
    return cards;
}

export default function KanbanNode({ id, data, selected }: NodeProps) {
    const { setNodes, setEdges, updateNodeData, getNode } = useReactFlow();
    const linkedIds = useLinkedIds(id);
    const title = typeof data?.title === "string" ? data.title : "Kanban";
    const flyTo = useFlyTo();
    const removeNode = useDeleteNode(id, "kanban board");
    // Text grows a little as you make the node bigger
    const [scaleRef, scale] = useNodeScale(560, 380);
    const [bodyRef, bodyOverflowing] = useOverFlowing<HTMLDivElement>();
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [overColumn, setOverColumn] = useState<Status | null>(null);

    // Only the linked nodes' items, plus which checklists/notes could still be linked.
    // The board re-renders when those change, not on every edit anywhere on the canvas.
    const { cards, linkable } = useFromNodes(
        useCallback(
            (nodes: Node[]) => {
                const linked = new Set(linkedIds);
                return {
                    cards: collectCards(nodes, linked),
                    linkable: nodes.filter((n) => (n.type === "checklist" || n.type === "note") && !linked.has(n.id)).map((n) => n.id),
                };
            },
            [linkedIds]
        )
    );

    // One click to link every checklist and note that isn't on this board yet
    function linkAll() {
        // Live positions, so each link leaves from the side facing the board
        const board = getNode(id);
        const newEdges: Edge[] = linkable.map((nodeId) => ({
            id: `e-${nodeId}-${id}`,
            source: nodeId,
            target: id,
            ...sidesFor(getNode(nodeId), board),
        }));
        setEdges((es) => [...es, ...newEdges]);
    }

    // Writes the new status back to the checklist item or note it came from
    function move(card: Card, status: Status) {
        if (card.status === status) return;
        if (card.kind === "note") {
            updateNodeData(card.nodeId, { status });
            return;
        }
        updateNodeData(card.nodeId, (n) => {
            const items = Array.isArray(n.data?.items) ? (n.data.items as ChecklistItem[]) : [];
            return {
                items: items.map((i) =>
                    i.id === card.itemId ? { ...i, status, done: status === "done" } : i
                ),
            };
        });
    }

    function goToNode(nodeId: string) {
        // (while presenting nothing gets selected; the presenter shows the node instead)
        if (!document.documentElement.classList.contains("tt-presenting")) {
            setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === nodeId })));
        }
        void flyTo(nodeId);
    }

    function onDrop(e: React.DragEvent, status: Status) {
        e.preventDefault();
        const key = e.dataTransfer.getData(DRAG_TYPE);
        const card = cards.find((c) => c.key === key);
        if (card) move(card, status);
        setDragKey(null);
        setOverColumn(null);
    }

    function renderCard(card: Card) {
        const index = STATUSES.findIndex((s) => s.value === card.status);
        const prev = STATUSES[index - 1];
        const next = STATUSES[index + 1];
        return (
            <div
                key={card.key}
                className="kb-card"
                draggable
                onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, card.key);
                    e.dataTransfer.effectAllowed = "move";
                    setDragKey(card.key);
                }}
                onDragEnd={() => {
                    setDragKey(null);
                    setOverColumn(null);
                }}
                style={{
                    background: "var(--n-bg)",
                    border: "1px solid var(--n-border)",
                    borderLeft: `3px solid ${
                        card.kind === "note" ? "light-dark(#d97706, #fbbf24)" : "light-dark(#6366f1, #818cf8)"
                    }`,
                    borderRadius: 8,
                    padding: "6px 8px",
                    cursor: "grab",
                    opacity: dragKey === card.key ? 0.4 : 1,
                }}
            >
                <button
                    onClick={() => goToNode(card.nodeId)}
                    title="Show on canvas"
                    style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        fontFamily: "inherit",
                        color: "var(--n-text)",
                    }}
                >
                    <span
                        style={{
                            display: "block",
                            fontSize: 11,
                            fontWeight: 500,
                            lineHeight: 1.3,
                            wordBreak: "break-word",
                            textDecoration: card.status === "done" ? "line-through" : "none",
                            color: card.status === "done" ? "var(--n-faint)" : "var(--n-text)",
                        }}
                    >
                        {card.title}
                    </span>
                    <span
                        style={{
                            display: "block",
                            marginTop: 2,
                            fontSize: 9,
                            color: "var(--n-faint)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {card.kind === "note" ? "📝" : "☑"} {card.source}
                    </span>
                </button>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                    <button
                        className="kb-move"
                        disabled={!prev}
                        onClick={() => prev && move(card, prev.value)}
                        aria-label={prev ? `Move to ${prev.label}` : undefined}
                        title={prev ? `Move to ${prev.label}` : undefined}
                        style={{ visibility: prev ? "visible" : "hidden" }}
                    >
                        ‹
                    </button>
                    <button
                        className="kb-move"
                        disabled={!next}
                        onClick={() => next && move(card, next.value)}
                        aria-label={next ? `Move to ${next.label}` : undefined}
                        title={next ? `Move to ${next.label}` : undefined}
                        style={{ visibility: next ? "visible" : "hidden" }}
                    >
                        ›
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
            <BoardHandles />
            <FarCard
                id={id}
                kind="kanban"
                title={title.trim() || "Kanban"}
                detail={
                    cards.length === 0
                        ? "No cards yet"
                        : STATUSES.map((s) => `${cards.filter((c) => c.status === s.value).length} ${s.label.toLowerCase()}`).join(" · ")
                }
                segments={STATUSES.map((s) => ({
                    value: cards.filter((c) => c.status === s.value).length,
                    color: s.color,
                    label: s.label.toLowerCase(),
                }))}
            />
            <NodeResizer
                isVisible={selected}
                minWidth={420}
                minHeight={260}
                maxWidth={1200}
                maxHeight={860}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />
            <style>{`
                .kb-card { transition: box-shadow 120ms ease, opacity 120ms ease; }
                .kb-card:hover { box-shadow: 0 2px 6px rgba(0,0,0,0.12); }
                .kb-move {
                    background: none; border: none; cursor: pointer; font-family: inherit;
                    color: var(--n-faint); font-size: 13px; line-height: 1; padding: 0 6px; border-radius: 4px;
                    transition: background 120ms ease, color 120ms ease;
                }
                .kb-move:hover { background: var(--n-hover); color: var(--n-text); }
            `}</style>
            <div
                ref={scaleRef}
                className="tt-node-body"
                style={{
                    zoom: scale,
                    // A soft wash of the node's color and a stripe on top, matching its zoomed-out card
                    background:
                        "radial-gradient(120% 55% at 0% 0%, color-mix(in srgb, var(--n-accent) 11%, transparent), transparent 70%), var(--n-bg)",
                    color: "var(--n-text)",
                    border: "1px solid color-mix(in srgb, var(--n-accent) 18%, var(--n-border))",
                    borderRadius: 12,
                    boxShadow: "inset 0 3px 0 var(--n-accent), 0 6px 18px -6px rgba(0, 0, 0, 0.22), 0 1px 3px rgba(0, 0, 0, 0.08)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    padding: 12,
                    fontFamily: "var(--tt-font)",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <KindIcon kind="kanban" />
                    <input
                        className="nodrag"
                        value={title}
                        onChange={(e) => updateNodeData(id, { title: e.target.value })}
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                        placeholder="Board name"
                        aria-label="Board name"
                        style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 16,
                            fontWeight: 600,
                            color: "var(--n-text)",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            padding: 0,
                            fontFamily: "inherit",
                        }}
                    />
                    <span style={{ fontSize: 11, color: "var(--n-faint)" }}>
                        {cards.length} card{cards.length === 1 ? "" : "s"}
                    </span>
                    <button
                        onClick={removeNode}
                        aria-label="Delete kanban board"
                        className="tt-node-trash"
                        style={{
                            background: "none",
                            border: "none",
                            color: "var(--n-faint)",
                            cursor: "pointer",
                            fontSize: 11,
                            padding: "0 2px",
                        }}
                    >
                        <Trash2 size={13} />
                    </button>
                </div>

                {linkedIds.length === 0 && (
                    <div
                        className="nodrag"
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "8px 10px",
                            marginBottom: 8,
                            fontSize: 11,
                            lineHeight: 1.4,
                            color: "var(--n-dim)",
                            background: "var(--n-accent-soft)",
                            borderRadius: 8,
                        }}
                    >
                        <span style={{ flex: 1 }}>
                            Drag from the dot on the side of a checklist or note and drop it anywhere on this board.
                        </span>
                        {linkable.length > 0 && (
                            <button
                                onClick={linkAll}
                                style={{
                                    flexShrink: 0,
                                    padding: "4px 10px",
                                    fontSize: 11,
                                    fontWeight: 500,
                                    color: "white",
                                    background: "var(--n-accent)",
                                    border: "none",
                                    borderRadius: 6,
                                    cursor: "pointer",
                                    fontFamily: "inherit",
                                }}
                            >
                                Link all ({linkable.length})
                            </button>
                        )}
                    </div>
                )}

                {/* Columns */}
                <div
                    ref={bodyRef}
                    className={`nodrag${bodyOverflowing ? " nowheel" : ""}`}
                    style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: 8,
                        alignItems: "start",
                        scrollbarWidth: "thin",
                        scrollbarColor: "var(--n-scroll) transparent",
                    }}
                >
                    {STATUSES.map((s) => {
                        const columnCards = cards.filter((c) => c.status === s.value);
                        const isOver = overColumn === s.value;
                        return (
                            <div
                                key={s.value}
                                onDragOver={(e) => {
                                    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = "move";
                                    if (overColumn !== s.value) setOverColumn(s.value);
                                }}
                                onDragLeave={(e) => {
                                    if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) {
                                        setOverColumn(null);
                                    }
                                }}
                                onDrop={(e) => onDrop(e, s.value)}
                                style={{
                                    minHeight: "100%",
                                    boxSizing: "border-box",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 6,
                                    padding: 6,
                                    borderRadius: 10,
                                    background: isOver ? "var(--n-accent-soft)" : "var(--n-hover)",
                                    outline: isOver ? "1px dashed var(--n-accent)" : "none",
                                    transition: "background 120ms ease",
                                }}
                            >
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        padding: "2px 2px 4px",
                                        fontSize: 11,
                                        fontWeight: 600,
                                    }}
                                >
                                    <span
                                        style={{ width: 7, height: 7, borderRadius: 4, background: s.color }}
                                    />
                                    <span style={{ flex: 1 }}>{s.label}</span>
                                    <span style={{ color: "var(--n-faint)", fontWeight: 400 }}>
                                        {columnCards.length}
                                    </span>
                                </div>
                                {columnCards.length === 0 ? (
                                    <div
                                        style={{
                                            fontSize: 10,
                                            color: "var(--n-faint)",
                                            textAlign: "center",
                                            padding: "10px 0",
                                        }}
                                    >
                                        Drop here
                                    </div>
                                ) : (
                                    columnCards.map(renderCard)
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </>
    );
}
