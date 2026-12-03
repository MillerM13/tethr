"use client";
import { useEffect, useRef } from "react";
import { ControlButton, useReactFlow, useViewport } from "@xyflow/react";

// Below this zoom, nodes switch to big readable summary cards. Two thresholds
// (in at FAR_IN, back out at FAR_OUT) so hovering right at the edge never flickers.
const FAR_IN = 0.45;
const FAR_OUT = 0.52;

// Lives inside <ReactFlow> so only this tiny component re-renders while you pan and zoom.
// It shares the zoom with CSS (--tt-zoom) and adds "tt-far" to the canvas when zoomed out.
export function ZoomWatcher() {
    const { zoom } = useViewport();
    const far = useRef(false);
    const marker = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        const root = marker.current?.closest<HTMLElement>(".react-flow");
        if (!root) return;
        root.style.setProperty("--tt-zoom", String(zoom));
        const next = far.current ? zoom < FAR_OUT : zoom < FAR_IN;
        if (next !== far.current) {
            far.current = next;
            root.classList.toggle("tt-far", next);
        }
    }, [zoom]);

    return <span ref={marker} hidden />;
}

// Shows the zoom level; click it to go back to 100%
export function ZoomPercent() {
    const { zoom } = useViewport();
    const { zoomTo } = useReactFlow();
    return (
        <ControlButton
            onClick={() => void zoomTo(1, { duration: 300 })}
            title="Zoom to 100% (Shift+0)"
            aria-label={`Zoom ${Math.round(zoom * 100)} percent, click for 100 percent`}
            className="tt-zoom-pct"
        >
            {Math.round(zoom * 100)}%
        </ControlButton>
    );
}
