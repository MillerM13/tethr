"use client";
import { useMemo, useState } from "react";
import { NodeResizer, useNodes, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { useOverFlowing } from "@/lib/useOverFlowing";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { STATUSES, isStatus, itemStatus, type Status } from "./status";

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

// Gather every checklist item and every note on the canvas
function collectCards(nodes: Node[]): Card[] {
    const cards: Card[] = [];
    for (const n of nodes) {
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

export default function KanbanNode({ id, selected }: NodeProps) {
    const nodes = useNodes();
    const { setNodes, updateNodeData, fitView } = useReactFlow();
    const removeNode = useDeleteNode(id, "kanban board");
    const [bodyRef, bodyOverflowing] = useOverFlowing<HTMLDivElement>();
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [overColumn, setOverColumn] = useState<Status | null>(null);

    const cards = useMemo(() => collectCards(nodes), [nodes]);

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
        setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === nodeId })));
        fitView({ nodes: [{ id: nodeId }], duration: 400, padding: 0.4, maxZoom: 1.2 });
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
            <NodeResizer
                isVisible={selected}
                minWidth={420}
                minHeight={260}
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
                style={{
                    background: "var(--n-bg)",
                    color: "var(--n-text)",
                    border: "1px solid var(--n-border)",
                    borderRadius: 12,
                    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.18)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    padding: 12,
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>Kanban</span>
                    <span style={{ fontSize: 11, color: "var(--n-faint)" }}>
                        {cards.length} card{cards.length === 1 ? "" : "s"}
                    </span>
                    <button
                        onClick={removeNode}
                        aria-label="Delete kanban board"
                        style={{
                            background: "none",
                            border: "none",
                            color: "var(--n-faint)",
                            cursor: "pointer",
                            fontSize: 11,
                            padding: "0 2px",
                        }}
                    >
                        🗑
                    </button>
                </div>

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
