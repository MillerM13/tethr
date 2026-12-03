"use client";
import { useEffect, useState } from "react";

// How much a node's contents grow as you resize it bigger than its starting size.
// Half as fast as the node itself, and at most 1.45x, so a big node shows more
// AND is easier to read, instead of the same tiny text spread over a big box.
const GROWTH = 0.5;
const MAX_SCALE = 1.45;

// Attach the returned ref to a node's main box and put `zoom: scale` on it
export function useNodeScale(baseWidth: number, baseHeight: number) {
    const [el, setEl] = useState<HTMLElement | null>(null);
    const [scale, setScale] = useState(1);

    useEffect(() => {
        // Watch the React Flow node around it (its size doesn't change when we zoom the inside)
        const node = el?.closest<HTMLElement>(".react-flow__node");
        if (!node) return;
        const update = () => {
            const ratio = Math.min(node.offsetWidth / baseWidth, node.offsetHeight / baseHeight);
            const next = Math.min(MAX_SCALE, Math.max(1, 1 + (ratio - 1) * GROWTH));
            const rounded = Math.round(next * 20) / 20; // steps of 0.05 so text doesn't shimmer while resizing
            setScale((s) => (s === rounded ? s : rounded));
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(node);
        return () => observer.disconnect();
    }, [el, baseWidth, baseHeight]);

    return [setEl, scale] as const;
}
