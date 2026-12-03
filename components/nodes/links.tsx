"use client";
import { useMemo } from "react";
import { Handle, Position, useNodeConnections, useNodesData } from "@xyflow/react";

// Connection dots on all four sides. They show when you hover a node;
// drag from one to another node to link them.
export function NodeHandles() {
    return (
        <>
            <Handle type="source" position={Position.Top} id="t" className="tt-handle" />
            <Handle type="source" position={Position.Right} id="r" className="tt-handle" />
            <Handle type="source" position={Position.Bottom} id="b" className="tt-handle" />
            <Handle type="source" position={Position.Left} id="l" className="tt-handle" />
        </>
    );
}

// The ids of every node linked to this one, in either direction
export function useLinkedIds(id: string) {
    const connections = useNodeConnections({ id });
    const ids = connections.map((c) => (c.source === id ? c.target : c.source));
    const key = [...new Set(ids)].sort().join(",");
    return useMemo(() => (key ? key.split(",") : []), [key]);
}

// The types of the linked nodes, e.g. a checklist checks whether it's on a kanban board
export function useLinkedTypes(id: string) {
    const ids = useLinkedIds(id);
    const linked = useNodesData(ids);
    const key = linked
        .map((n) => n.type ?? "")
        .sort()
        .join(",");
    return useMemo(() => new Set(key ? key.split(",") : []), [key]);
}
