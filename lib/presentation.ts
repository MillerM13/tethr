import type { Node } from "@xyflow/react";
import { readingOrder } from "./layers";

// Each node remembers its place in the presentation in its own data, so the order
// saves with the canvas and a deleted node simply drops out:
//   presentOrder = 0, 1, 2...  its slide position
//   presentOrder = -1          skipped
//   no presentOrder            not arranged yet, so it goes at the end in reading order
//                              (sticky notes are annotations, so they start out skipped)
const orderOf = (n: Node) => {
    const order = (n.data as { presentOrder?: unknown })?.presentOrder;
    return order === undefined && n.type === "sticky" ? -1 : order;
};

export function slideOrder(nodes: Node[]) {
    const reading = readingOrder(nodes);
    const placed = reading
        .filter((n) => typeof orderOf(n) === "number" && (orderOf(n) as number) >= 0)
        .sort((a, b) => (orderOf(a) as number) - (orderOf(b) as number));
    const fresh = reading.filter((n) => orderOf(n) === undefined);
    const skipped = reading.filter((n) => orderOf(n) === -1);
    return { slides: [...placed, ...fresh], skipped };
}

// Save a new order: the given ids become slides 0..n, everything else is skipped
export function withSlideOrder(nodes: Node[], slideIds: string[]): Node[] {
    const position = new Map(slideIds.map((id, i) => [id, i]));
    return nodes.map((n) => {
        const next = position.get(n.id) ?? -1;
        return orderOf(n) === next ? n : { ...n, data: { ...n.data, presentOrder: next } };
    });
}

// Forget any custom order (everything back to reading order)
export function clearSlideOrder(nodes: Node[]): Node[] {
    return nodes.map((n) => {
        if (orderOf(n) === undefined) return n;
        const data = { ...n.data };
        delete (data as { presentOrder?: unknown }).presentOrder;
        return { ...n, data };
    });
}

export type PresentOptions = { overviewFirst: boolean; overviewLast: boolean; dimOthers: boolean };
export const DEFAULT_PRESENT_OPTIONS: PresentOptions = { overviewFirst: true, overviewLast: true, dimOthers: true };
const OPTIONS_KEY = "tethr-present-options";

export function loadPresentOptions(): PresentOptions {
    try {
        const raw = localStorage.getItem(OPTIONS_KEY);
        return raw ? { ...DEFAULT_PRESENT_OPTIONS, ...JSON.parse(raw) } : DEFAULT_PRESENT_OPTIONS;
    } catch {
        return DEFAULT_PRESENT_OPTIONS;
    }
}

export function savePresentOptions(options: PresentOptions) {
    try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
    } catch {}
}
