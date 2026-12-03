"use client";
import { Trash2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";
import {useOverFlowing} from "@/lib/useOverFlowing"; // CHANGED: added useReactFlow
import { useNodeScale } from "@/lib/useNodeScale";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { StatusBar, itemStatus, type Status } from "./status";
import { ItemHandles, useIsOnBoard } from "./links";
import FarCard, { KindIcon } from "./farCard";

type Item = { id: string; text: string; done: boolean; status?: Status };

// NEW: shape of the data stored on the node
type ChecklistData = {
    title?: string;
    description?: string;
    items?: Item[];
    dueDate?: string;
};

function autoGrow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = el.scrollHeight + "px";
}

// Title and description are single-line fields that wrap, so Enter (and pasted line breaks) never add new lines
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ");

export default function ChecklistNode({ id, data, selected }: NodeProps) { // CHANGED: added id, data
    // CHANGED: title, description, and items now come from node data instead of useState
    const { updateNodeData } = useReactFlow();
    const d = data as ChecklistData;
    const title = d.title ?? "Checklist";
    const description = d.description ?? "";
    const items = d.items ?? [];
    const [itemsRef, itemsOverflowing] = useOverFlowing<HTMLDivElement>();
    const removeNode = useDeleteNode(id, "checklist");
    // Text grows a little as you make the node bigger
    const [scaleRef, scale] = useNodeScale(250, 250);
    const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
    // Status buttons only matter once this checklist is linked to a kanban board
    const onBoard = useIsOnBoard(id);

    function onTitleKey(e: KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key !== "Enter") return;
        e.preventDefault();
        descriptionRef.current?.focus(); // Enter in the title moves on to the description
    }

    function onDescriptionKey(e: KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.currentTarget.blur();
    }

    const [text, setText] = useState(""); // stays local

    function addItem() {
        if (!text.trim()) return;
        updateNodeData(id, {
            items: [...items, { id: crypto.randomUUID(), text: text.trim(), done: false, status: "todo" }],
        });
        setText("");
    }

    // `done` is kept in sync with status so the checkbox and the status bar always agree
    function setStatus(itemId: string, status: Status) {
        updateNodeData(id, {
            items: items.map((i) => (i.id === itemId ? { ...i, status, done: status === "done" } : i)),
        });
    }

    function toggle(item: Item) {
        setStatus(item.id, itemStatus(item) === "done" ? "todo" : "done");
    }

    function remove(itemId: string) {
        updateNodeData(id, { items: items.filter((i) => i.id !== itemId) });
    }

    const doneCount = items.filter((i) => itemStatus(i) === "done").length;

    return (
        <>
            <ItemHandles />
            <FarCard
                id={id}
                kind="checklist"
                title={title.trim() || "Checklist"}
                detail={items.length ? `${doneCount} of ${items.length} done` : "No items yet"}
                due={doneCount === items.length && items.length > 0 ? undefined : d.dueDate}
                progress={items.length ? doneCount / items.length : undefined}
            />
            <NodeResizer
                isVisible={selected}
                minWidth={200}
                minHeight={160}
                maxWidth={560}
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
                {/* Header (capped so a very long title can't push the list out of the node) */}
                <div style={{ marginBottom: 8, flexShrink: 0, maxHeight: "45%", overflow: "hidden" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <KindIcon kind="checklist" />
        <textarea
            className="nodrag"
            rows={1}
            value={title}
            ref={(el) => { if (el) autoGrow(el); }}
            onKeyDown={onTitleKey}
            onChange={(e) => {
                updateNodeData(id, { title: oneLine(e.target.value) });
                autoGrow(e.target);
            }}
            placeholder="Title"
            style={{
                flex: 1,
                minWidth: 0,
                fontSize: 16,
                fontWeight: 600,
                lineHeight: 1.2,
                color: "var(--n-text)",
                background: "transparent",
                border: "none",
                outline: "none",
                padding: 0,
                margin: 0,
                resize: "none",
                overflow: "hidden",
                fontFamily: "inherit",
                wordBreak: "break-word",
            }}
        />
                        {items.length > 0 && (
                            <span style={{ fontSize: 12, color: "var(--n-faint)", whiteSpace: "nowrap", lineHeight: "20px" }}>
                {doneCount}/{items.length}
            </span>
                        )}

                        <button
                            onClick={removeNode}
                            aria-label="Delete checklist"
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
                    <textarea
                        className="nodrag"
                        rows={1}
                        value={description}
                        ref={(el) => {
                            descriptionRef.current = el;
                            if (el) autoGrow(el);
                        }}
                        onKeyDown={onDescriptionKey}
                        onChange={(e) => {
                            updateNodeData(id, { description: oneLine(e.target.value) });
                            autoGrow(e.target);
                        }}
                        placeholder="Add a description..."
                        style={{
                            display: "block",
                            width: "100%",
                            fontSize: 8,
                            lineHeight: 1.3,
                            color: "var(--n-dim)",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            padding: 0,
                            paddingLeft: 2,
                            paddingTop: 2,
                            margin: 0,
                            resize: "none",
                            overflow: "hidden",
                            fontFamily: "inherit",
                            wordBreak: "break-word",
                        }}
                    />
                </div>

                {/* How far along this list is */}
                {items.length > 0 && (
                    <div className="tt-progress" title={`${doneCount} of ${items.length} done`}>
                        <span style={{ width: `${(doneCount / items.length) * 100}%` }} />
                    </div>
                )}

                <input
                    type="date"
                    className="nodrag"
                    value={d.dueDate ?? ""}
                    onChange={(e) => updateNodeData(id, { dueDate: e.target.value })}
                    style={{
                        alignSelf: "flex-start",
                        fontSize: 8,
                        color: "var(--n-dim)",
                        background: "var(--n-input)",
                        border: "1px solid var(--n-border)",
                        borderRadius: 6,
                        padding: "2px 5px",
                        marginBottom: 6,
                    }}
                />

                {/* Items */}
                <div
                    ref={itemsRef}
                    className={itemsOverflowing ? "nowheel" : undefined}
                    style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        overflowX: "hidden",
                        margin: "0 -6px 10px",
                        padding: "0 6px",
                        scrollbarWidth: "thin",
                        scrollbarColor: "var(--n-scroll) transparent",
                    }}
                >
                    {items.length === 0 && (
                        <div style={{ fontSize: 11, color: "var(--n-faint)", padding: "6px 0" }}>
                            Nothing here yet. Add your first item below.
                        </div>
                    )}
                    {items.map((item) => {
                        const status = itemStatus(item);
                        const done = status === "done";
                        return (
                        <div key={item.id} className="tt-check-row">
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={done}
                                onChange={() => toggle(item)}
                                style={{ accentColor: "var(--n-accent)", width: 16, height: 16, cursor: "pointer" }}
                            />
                            <span style={{ flex: 1, fontSize: 11, lineHeight: 1.3, wordBreak: "break-word" }}>
                                <span
                                    style={{
                                        color: done ? "var(--n-faint)" : "var(--n-text)",
                                        backgroundImage: done
                                            ? "linear-gradient(var(--n-faint), var(--n-faint))"
                                            : "none",
                                        backgroundSize: "100% 1px",
                                        backgroundRepeat: "no-repeat",
                                        backgroundPosition: "0 58%",
                                        boxDecorationBreak: "clone",
                                        WebkitBoxDecorationBreak: "clone",
                                    }}
                                >
                                    {item.text}
                                </span>
                            </span>
                            <button
                                onClick={() => remove(item.id)}
                                aria-label="Remove item"
                                style={{
                                    background: "none",
                                    border: "none",
                                    color: "var(--n-faint)",
                                    cursor: "pointer",
                                    fontSize: 11,
                                    padding: "2px 6px",
                                    borderRadius: 6,
                                }}
                            >
                                ✕
                            </button>
                        </div>
                        {onBoard && (
                            <div style={{ marginLeft: 24, marginTop: 4 }}>
                                <StatusBar compact value={status} onChange={(s) => setStatus(item.id, s)} />
                            </div>
                        )}
                        </div>
                        );
                    })}
                </div>

                {/* Add row */}
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <input
                        className="nodrag"
                        placeholder="Add an item..."
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addItem()}
                        style={{
                            flex: 1,
                            minWidth: 0,
                            padding: "4px 6px",
                            fontSize: 11,
                            color: "var(--n-text)",
                            background: "var(--n-input)",
                            border: "1px solid var(--n-border)",
                            borderRadius: 8,
                            outline: "none",
                        }}
                    />
                    <button
                        onClick={addItem}
                        style={{
                            padding: "2px 12px",
                            fontSize: 11,
                            fontWeight: 500,
                            color: "white",
                            background: "var(--n-accent)",
                            border: "none",
                            borderRadius: 8,
                            cursor: "pointer",
                        }}
                    >
                        Add
                    </button>
                </div>
            </div>
        </>
    );
}