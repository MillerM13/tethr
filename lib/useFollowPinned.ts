import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import type { Node, XYPosition } from "@xyflow/react";

// Quick notes pinned to a node travel with it when you drag that node.
// At the start of a drag, remember where every pinned note of the dragged nodes is;
// on each move, shift them by however far their node has moved.
export function useFollowPinned(setNodes: Dispatch<SetStateAction<Node[]>>, getNodes: () => Node[]) {
    const followers = useRef<{ id: string; host: string; start: XYPosition; hostStart: XYPosition }[]>([]);

    const onStart = useCallback(
        (dragged: Node[]) => {
            const ids = new Set(dragged.map((n) => n.id));
            const all = getNodes();
            const hostStart = new Map(all.filter((n) => ids.has(n.id)).map((n) => [n.id, n.position]));
            followers.current = all
                .filter((n) => {
                    const d = n.data as { pinned?: unknown; attachedTo?: unknown };
                    return n.type === "sticky" && d.pinned === true && typeof d.attachedTo === "string" && ids.has(d.attachedTo) && !ids.has(n.id);
                })
                .map((n) => {
                    const host = (n.data as { attachedTo: string }).attachedTo;
                    return { id: n.id, host, start: n.position, hostStart: hostStart.get(host)! };
                });
        },
        [getNodes]
    );

    const onDrag = useCallback(
        (dragged: Node[]) => {
            if (followers.current.length === 0) return;
            const now = new Map(dragged.map((n) => [n.id, n.position]));
            const moves = new Map<string, XYPosition>();
            for (const f of followers.current) {
                const p = now.get(f.host);
                if (p) moves.set(f.id, { x: f.start.x + p.x - f.hostStart.x, y: f.start.y + p.y - f.hostStart.y });
            }
            if (moves.size) setNodes((ns) => ns.map((n) => (moves.has(n.id) ? { ...n, position: moves.get(n.id)! } : n)));
        },
        [setNodes]
    );

    const onStop = useCallback(() => {
        followers.current = [];
    }, []);

    return { onStart, onDrag, onStop };
}
