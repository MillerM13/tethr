"use client";
// What a Canvas node needs from the app: the list of canvases (for names), a way to go into one,
// and the store (to peek at what's inside for the summary). CanvasApp provides it.
import { createContext, useContext, useEffect, useState } from "react";
import type { Node } from "@xyflow/react";
import type { CanvasData, CanvasInfo, CanvasStore } from "@/lib/store";
import { CANVAS_NODE } from "@/lib/nesting";

type Nesting = {
    canvases: CanvasInfo[];
    currentId: string;
    store: CanvasStore;
    enter: (canvasId: string) => void;
    rename: (canvasId: string, name: string) => Promise<void>;
};

const NestingContext = createContext<Nesting | null>(null);
export const NestingProvider = NestingContext.Provider;

export function useNesting(): Nesting {
    const value = useContext(NestingContext);
    if (!value) throw new Error("useNesting must be used inside the canvas app");
    return value;
}

// A quick count of what's on a canvas, for the Canvas node's summary line
export type CanvasSummary = {
    nodes: number; // every node except quick notes
    done: number; // checklist items done...
    total: number; // ...out of all checklist items
    canvases: number; // Canvas nodes (canvases inside this one)
};

type ChecklistData = { items?: { done?: boolean }[] };

export function summarize(data: CanvasData): CanvasSummary {
    const summary: CanvasSummary = { nodes: 0, done: 0, total: 0, canvases: 0 };
    for (const n of data.nodes as Node[]) {
        if (n.type === "sticky") continue;
        summary.nodes++;
        if (n.type === CANVAS_NODE) summary.canvases++;
        if (n.type === "checklist") {
            const items = (n.data as ChecklistData).items ?? [];
            summary.total += items.length;
            summary.done += items.filter((i) => i.done).length;
        }
    }
    return summary;
}

// Loads the inner canvas once to count what's on it. null while loading or if it can't be read.
export function useCanvasSummary(canvasId: string | undefined): CanvasSummary | null {
    const { store } = useNesting();
    const [result, setResult] = useState<{ id: string; summary: CanvasSummary } | null>(null);
    useEffect(() => {
        if (!canvasId) return;
        let cancelled = false;
        store
            .load(canvasId)
            .then((data) => {
                if (!cancelled) setResult({ id: canvasId, summary: summarize(data) });
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [store, canvasId]);
    return result && result.id === canvasId ? result.summary : null;
}
