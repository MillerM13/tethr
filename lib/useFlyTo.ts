"use client";
import { useCallback } from "react";
import { useReactFlow, type FitViewOptions } from "@xyflow/react";

// Shared by the fit-view button, Shift+1, and the command palette
export const FIT_ALL: FitViewOptions = { duration: 700, interpolate: "smooth", padding: "15%", maxZoom: 1 };

// Briefly pulses a node so your eye finds it after the camera moves
export function flashNode(id: string) {
    const el = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    el.classList.remove("tt-flash");
    void (el as HTMLElement).offsetWidth; // restarts the animation if it's already running
    el.classList.add("tt-flash");
    window.setTimeout(() => el.classList.remove("tt-flash"), 1300);
}

// Smoothly flies the camera to a node (zooms out, travels, zooms back in)
export function useFlyTo() {
    const { fitView } = useReactFlow();
    return useCallback(
        async (id: string) => {
            await fitView({ nodes: [{ id }], duration: 800, interpolate: "smooth", padding: "20%", maxZoom: 1.1 });
            flashNode(id);
        },
        [fitView]
    );
}
