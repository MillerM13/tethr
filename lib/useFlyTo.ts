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

// While presenting, jumping to a node (a board card, a calendar event) becomes a "detour":
// the presenter shows that node and offers a way back to the slide, instead of the camera
// wandering off on its own
export const DETOUR_EVENT = "tt-present-detour";

// Smoothly flies the camera to a node (zooms out, travels, zooms back in)
export function useFlyTo() {
    const { fitView } = useReactFlow();
    return useCallback(
        async (id: string) => {
            if (document.documentElement.classList.contains("tt-presenting")) {
                window.dispatchEvent(new CustomEvent(DETOUR_EVENT, { detail: id }));
                return;
            }
            await fitView({ nodes: [{ id }], duration: 800, interpolate: "smooth", padding: "20%", maxZoom: 1.1 });
            flashNode(id);
        },
        [fitView]
    );
}
