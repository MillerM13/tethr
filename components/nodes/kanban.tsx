"use client";
import { useState } from "react";
import { NodeResizer, useNodes, useReactFlow, type NodeProps } from "@xyflow/react";
import { STATUSES, itemStatus, type Status } from "./status";

type KanbanData = { title?: string };

// The parts of checklist/note data the board needs to read
type SourceItem = { id: string; text: string; done: boolean; status?: Status };
type SourceData = { title?: string; text?: string; status?: Status; items?: SourceItem[] };

type Card = {
    key: string;
    nodeId: string; // the checklist or note this card comes from
    itemId?: string; // set for checklist tasks
    kind: "task" | "note";
    title: string;
    detail: string;
    status: Status;
};

export default function KanbanNode({ id, data, selected }: NodeProps) {
    const { updateNodeData, deleteElements } = useReactFlow();
    const nodes = useNodes(); // re-renders the board whenever any node changes
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [overCol, setOverCol] = useState<Status | null>(null);

    const d = data as KanbanData;
    const title = d.title ?? "Kanban Board";

    // Build one card per checklist task and one per note
    const cards: Card[] = [];
    for (const n of nodes) {
        const nd = n.data as SourceData;
        if (n.type === "checklist") {
            const listTitle = nd.title ?? "Checklist";
            for (const item of nd.items ?? []) {
                cards.push({
                    key: `${n.id}:${item.id}`,
                    nodeId: n.id,
                    itemId: item.id,
                    kind: "task",
                    title: item.text,
                    detail: listTitle,
                    status: itemStatus(item),
                });
            }
        } else if (n.type === "note") {
            cards.push({
                key: n.id,
                nodeId: n.id,
                kind: "note",
                title: nd.title ?? "Note",
                detail: (nd.text ?? "").trim().split("\n")[0],
                status: nd.status ?? "todo",
            });
        }
    }

    // Writes the new status back to the original checklist item or note
    function setStatus(card: Card, status: Status) {
        if (card.kind === "note") {
            updateNodeData(card.nodeId, { status });
            return;
        }
        const source = nodes.find((n) => n.id === card.nodeId);
        const items = (source?.data as SourceData | undefined)?.items ?? [];
        updateNodeData(card.nodeId, {
            items: items.map((i) =>
                i.id === card.itemId ? { ...i, status, done: status === "done" } : i
            ),
        });
    }

    function move(card: Card, dir: -1 | 1) {
        const i = STATUSES.findIndex((s) => s.id === card.status);
        const target = STATUSES[i + dir];
        if (target) setStatus(card, target.id);
    }

    function handleDrop(status: Status) {
        const card = cards.find((c) => c.key === dragKey);
        if (card && card.status !== status) setStatus(card, status);
        setDragKey(null);
        setOverCol(null);
    }

    const arrowStyle: React.CSSProperties = {
        background: "none",
        border: "none",
        color: "#9ca3af",
        cursor: "pointer",
        fontSize: 10,
        padding: "0 3px",
    };

    return (
        <>
            <NodeResizer
                isVisible={selected}
                minWidth={420}
                minHeight={240}
                lineStyle={{ borderColor: "#6366f1" }}
                handleStyle={{ background: "#6366f1", width: 8, height: 8, borderRadius: 2 }}
            />
            <div
                style={{
                    background: "#f3f4f6",
                    color: "#1f2937",
                    border: "1px solid #d1d5db",
                    borderRadius: 12,
                    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.18)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                {/* Board title row */}
                <div
                    style={{
                        height: 48,
                        padding: "0 14px",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexShrink: 0,
                    }}
                >
                    <input
                        className="nodrag"
                        value={title}
                        onChange={(e) => updateNodeData(id, { title: e.target.value })}
                        placeholder="Board title"
                        style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 18,
                            fontWeight: 700,
                            color: "#1f2937",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            padding: 0,
                            fontFamily: "inherit",
                        }}
                    />
                    <button
                        onClick={() => {
                            if (window.confirm("Delete this board? Your checklists and notes stay on the canvas.")) {
                                deleteElements({ nodes: [{ id }] });
                            }
                        }}
                        aria-label="Delete board"
                        style={{
                            background: "none",
                            border: "none",
                            color: "#9ca3af",
                            cursor: "pointer",
                            fontSize: 11,
                            padding: "0 2px",
                        }}
                    >
                        🗑
                    </button>
                </div>

                {/* Columns */}
                <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
                    {STATUSES.map((col, i) => {
                        const colCards = cards.filter((c) => c.status === col.id);
                        return (
                            <div
                                key={col.id}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    setOverCol(col.id);
                                }}
                                onDrop={() => handleDrop(col.id)}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    display: "flex",
                                    flexDirection: "column",
                                    borderLeft: i === 0 ? "none" : "1px solid #d1d5db",
                                    background: overCol === col.id ? "#e0e7ff" : i % 2 === 0 ? "#f3f4f6" : "#eceef1",
                                }}
                            >
                                <div
                                    style={{
                                        height: 36,
                                        padding: "0 12px",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        borderTop: "1px solid #d1d5db",
                                        borderBottom: "1px solid #d1d5db",
                                        flexShrink: 0,
                                    }}
                                >
                                    <span
                                        style={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: 999,
                                            background: col.color,
                                        }}
                                    />
                                    <span
                                        style={{
                                            flex: 1,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            textTransform: "uppercase",
                                            letterSpacing: 0.5,
                                            color: "#4b5563",
                                        }}
                                    >
                                        {col.label}
                                    </span>
                                    <span style={{ fontSize: 11, color: "#9ca3af" }}>{colCards.length}</span>
                                </div>

                                <div
                                    className="nowheel"
                                    style={{
                                        flex: 1,
                                        overflowY: "auto",
                                        padding: 8,
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: 6,
                                        scrollbarWidth: "thin",
                                        scrollbarColor: "#d1d5db transparent",
                                    }}
                                >
                                    {colCards.length === 0 && (
                                        <div style={{ fontSize: 11, color: "#9ca3af", textAlign: "center", padding: "10px 0" }}>
                                            Nothing here
                                        </div>
                                    )}
                                    {colCards.map((card) => (
                                        <div
                                            key={card.key}
                                            className="nodrag"
                                            draggable
                                            onDragStart={() => setDragKey(card.key)}
                                            onDragEnd={() => {
                                                setDragKey(null);
                                                setOverCol(null);
                                            }}
                                            style={{
                                                background: "white",
                                                border: "1px solid #e5e7eb",
                                                borderLeft: `3px solid ${card.kind === "task" ? "#6366f1" : "#f59e0b"}`,
                                                borderRadius: 8,
                                                padding: "6px 8px",
                                                cursor: "grab",
                                                opacity: dragKey === card.key ? 0.5 : 1,
                                                boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                                            }}
                                        >
                                            <div style={{ display: "flex", alignItems: "flex-start", gap: 4 }}>
                                                <div
                                                    style={{
                                                        flex: 1,
                                                        minWidth: 0,
                                                        fontSize: 12,
                                                        fontWeight: 500,
                                                        color: card.status === "done" ? "#9ca3af" : "#1f2937",
                                                        textDecoration: card.status === "done" ? "line-through" : "none",
                                                        wordBreak: "break-word",
                                                    }}
                                                >
                                                    {card.title || "Untitled"}
                                                </div>
                                                <button
                                                    onClick={() => move(card, -1)}
                                                    disabled={i === 0}
                                                    aria-label="Move left"
                                                    style={{ ...arrowStyle, opacity: i === 0 ? 0.3 : 1 }}
                                                >
                                                    ◀
                                                </button>
                                                <button
                                                    onClick={() => move(card, 1)}
                                                    disabled={i === STATUSES.length - 1}
                                                    aria-label="Move right"
                                                    style={{ ...arrowStyle, opacity: i === STATUSES.length - 1 ? 0.3 : 1 }}
                                                >
                                                    ▶
                                                </button>
                                            </div>
                                            <div
                                                style={{
                                                    fontSize: 10,
                                                    color: "#9ca3af",
                                                    marginTop: 2,
                                                    whiteSpace: "nowrap",
                                                    overflow: "hidden",
                                                    textOverflow: "ellipsis",
                                                }}
                                            >
                                                {card.kind === "task" ? `Task · ${card.detail}` : card.detail ? `Note · ${card.detail}` : "Note"}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </>
    );
}