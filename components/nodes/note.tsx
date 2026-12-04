"use client";
import { Trash2 } from "lucide-react";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";

import { useMemo } from "react";
import { findDatesInText, formatDate, formatTimeRange } from "@/lib/dates";
import {useOverFlowing} from "@/lib/useOverFlowing";
import { useNodeScale } from "@/lib/useNodeScale";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { StatusBar, isStatus } from "./status";
import { ItemHandles, useIsOnBoard } from "./links";
import DueDateField from "./dueDate";
import FarCard, { KindIcon } from "./farCard";


type NoteData = {
    title?: string;
    text?: string;
    dueDate?: string;
    dueTime?: string; // "HH:MM", optional
    dueEnd?: string; // "HH:MM", optional end time
    status?: string;
};

export default function NoteNode({ id, data, selected }: NodeProps) {
    const { updateNodeData } = useReactFlow();
    const d = data as NoteData;
    const title = d.title ?? "Note";
    const text = d.text ?? "";
    const [bodyRef, bodyOverflowing] = useOverFlowing<HTMLTextAreaElement>();
    const removeNode = useDeleteNode(id, "note");
    // Text grows a little as you make the node bigger
    const [scaleRef, scale] = useNodeScale(250, 250);
    const onBoard = useIsOnBoard(id);

    const suggestions = useMemo(
        // (skip anything already set as the due date and time)
        () => findDatesInText(`${title}\n${text}`).filter((f) => !(f.iso === d.dueDate && (f.time ?? "") === (d.dueTime ?? ""))),
        [title, text, d.dueDate, d.dueTime]
    );

    return (
        <>
            <ItemHandles />
            <FarCard
                id={id}
                kind="note"
                title={title.trim() || "Note"}
                preview={text.trim().slice(0, 160) || undefined}
                detail={text.trim() ? undefined : "Empty note"}
                due={d.status === "done" ? undefined : d.dueDate}
            />
            <NodeResizer
                isVisible={selected}
                minWidth={200}
                minHeight={140}
                maxWidth={640}
                maxHeight={760}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />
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
                    padding: 14,
                    fontFamily: "var(--tt-font)",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <KindIcon kind="note" />
                    <input
                        className="nodrag"
                        value={title}
                        onChange={(e) => updateNodeData(id, { title: e.target.value })}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                e.currentTarget.blur(); // Enter finishes the title, like the checklist
                            }
                        }}
                        placeholder="Title"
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
                    <button
                        onClick={removeNode}
                        aria-label="Delete note"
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

                <DueDateField
                    value={d.dueDate}
                    time={d.dueTime}
                    end={d.dueEnd}
                    onChange={(patch) => updateNodeData(id, patch)}
                    marginBottom={8}
                />

                {/* Only shown once the note is linked to a kanban board */}
                {onBoard && (
                    <div style={{ marginBottom: 8 }}>
                        <StatusBar
                            value={isStatus(d.status) ? d.status : "todo"}
                            onChange={(status) => updateNodeData(id, { status })}
                        />
                    </div>
                )}

                {suggestions.length > 0 && (
                    <div className="nodrag" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                        {suggestions.map((s) => (
                            <button
                                key={`${s.iso} ${s.time ?? ""}`}
                                onClick={() => updateNodeData(id, { dueDate: s.iso, dueTime: s.time, dueEnd: s.end })}
                                title={`Found "${s.text}". Put this note on the calendar.`}
                                style={{
                                    fontSize: 10,
                                    color: "var(--n-accent-text)",
                                    background: "var(--n-accent-soft)",
                                    border: "none",
                                    borderRadius: 6,
                                    padding: "2px 8px",
                                    cursor: "pointer",
                                }}
                            >
                                Add {formatDate(s.iso)}
                                {s.time ? `, ${formatTimeRange(s.time, s.end)}` : ""}
                            </button>
                        ))}
                    </div>
                )}


                {/* Body: fills the remaining space and scrolls when long */}
                <textarea
                    ref={bodyRef}
                    className={`nodrag${bodyOverflowing ? " nowheel" : ""}`}
                    value={text}
                    onChange={(e) => updateNodeData(id, { text: e.target.value })}
                    placeholder="Write something..."
                    style={{
                        flex: 1,
                        width: "100%",
                        fontSize: 11,
                        lineHeight: 1.4,
                        color: "var(--n-text)",
                        background: "transparent",
                        border: "none",
                        outline: "none",
                        padding: 0,
                        resize: "none",
                        fontFamily: "inherit",
                        scrollbarWidth: "thin",
                        scrollbarColor: "var(--n-scroll) transparent",
                    }}
                />
            </div>
        </>
    );
}