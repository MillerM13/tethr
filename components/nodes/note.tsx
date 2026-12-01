"use client";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";

import { useMemo } from "react";
import { findDatesInText, formatDate } from "@/lib/dates";
import { STATUSES, type Status } from "./status"; // STATUS

type NoteData = {
    title?: string;
    text?: string;
    dueDate?: string;
    status?: Status;
};

export default function NoteNode({ id, data, selected }: NodeProps) {
    const { updateNodeData, deleteElements } = useReactFlow();
    const d = data as NoteData;
    const title = d.title ?? "Note";
    const text = d.text ?? "";
    const status: Status = d.status ?? "todo";

    const suggestions = useMemo(
        () => findDatesInText(`${title}\n${text}`).filter((f) => f.iso !== d.dueDate),
        [title, text, d.dueDate]
    );

    return (
        <>
            <NodeResizer
                isVisible={selected}
                minWidth={200}
                minHeight={140}
                lineStyle={{ borderColor: "#6366f1" }}
                handleStyle={{ background: "#6366f1", width: 8, height: 8, borderRadius: 2 }}
            />
            <div
                style={{
                    background: "#ffffff",
                    color: "#1f2937",
                    border: "1px solid #e5e7eb",
                    borderRadius: 12,
                    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.18)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    padding: 14,
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
                    <input
                        className="nodrag"
                        value={title}
                        onChange={(e) => updateNodeData(id, { title: e.target.value })}
                        placeholder="Title"
                        style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 16,
                            fontWeight: 600,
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
                            if (window.confirm("Delete this note?")) {
                                deleteElements({ nodes: [{ id }] });
                            }
                        }}
                        aria-label="Delete note"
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

                {/* STATUS: To Do / In Progress / Completed */}
                <div className="nodrag" style={{ display: "flex", gap: 4, marginBottom: 8 }}>
                    {STATUSES.map((s) => {
                        const active = s.id === status;
                        return (
                            <button
                                key={s.id}
                                onClick={() => updateNodeData(id, { status: s.id })}
                                style={{
                                    fontSize: 9,
                                    fontWeight: 500,
                                    color: active ? s.color : "#9ca3af",
                                    background: active ? s.bg : "#f9fafb",
                                    border: `1px solid ${active ? s.color : "#e5e7eb"}`,
                                    borderRadius: 999,
                                    padding: "2px 8px",
                                    cursor: "pointer",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {s.label}
                            </button>
                        );
                    })}
                </div>

                <input
                    type="date"
                    className="nodrag"
                    value={d.dueDate ?? ""}
                    onChange={(e) => updateNodeData(id, { dueDate: e.target.value })}
                    style={{
                        alignSelf: "flex-start",
                        fontSize: 8,
                        color: "#6b7280",
                        background: "#f9fafb",
                        border: "1px solid #e5e7eb",
                        borderRadius: 6,
                        padding: "2px 5px",
                        marginBottom: 8,
                        colorScheme: "light",
                    }}
                />

                {suggestions.length > 0 && (
                    <div className="nodrag" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                        {suggestions.map((s) => (
                            <button
                                key={s.iso}
                                onClick={() => updateNodeData(id, { dueDate: s.iso })}
                                title={`Found "${s.text}". Put this note on the calendar.`}
                                style={{
                                    fontSize: 10,
                                    color: "#4338ca",
                                    background: "#eef2ff",
                                    border: "none",
                                    borderRadius: 6,
                                    padding: "2px 8px",
                                    cursor: "pointer",
                                }}
                            >
                                Add {formatDate(s.iso)}
                            </button>
                        ))}
                    </div>
                )}

                {/* Body: fills the remaining space and scrolls when long */}
                <textarea
                    className="nodrag nowheel"
                    value={text}
                    onChange={(e) => updateNodeData(id, { text: e.target.value })}
                    placeholder="Write something..."
                    style={{
                        flex: 1,
                        width: "100%",
                        fontSize: 11,
                        lineHeight: 1.4,
                        color: "#1f2937",
                        background: "transparent",
                        border: "none",
                        outline: "none",
                        padding: 0,
                        resize: "none",
                        fontFamily: "inherit",
                        scrollbarWidth: "thin",
                        scrollbarColor: "#d1d5db transparent",
                    }}
                />
            </div>
        </>
    );
}