import { useCallback } from "react";
import { useEqualSelector, useNodesStore, type Node, type NodesStore } from "@xyflow/react";

// Same content, compared by value (works for plain lists and objects of strings/numbers)
const sameJson = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

// Work something out from every node on the canvas, and only re-render when the
// result itself changes.
//
// Why: useNodes() re-renders a component on every change anywhere on the canvas,
// including every frame of a drag and every keystroke. With lots of calendars and
// boards that adds up fast. With this, a calendar re-renders when a due date
// changes, a board when one of its linked nodes changes, and nothing on a drag.
//
// `derive` must be stable: define it outside the component, or wrap it in useCallback.
export function useFromNodes<T>(derive: (nodes: Node[]) => T): T {
    const select = useCallback((s: NodesStore) => derive(s.nodes), [derive]);
    return useNodesStore(useEqualSelector(select, sameJson));
}
