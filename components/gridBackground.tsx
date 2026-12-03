"use client";
import { useId } from "react";
import { useViewport } from "@xyflow/react";

type Props = {
    variant?: "dots" | "lines";
    gap?: number;
    color?: string;
    fixed?: boolean; // true = spacing never changes with zoom
};

// React Flow's <Background> always scales its pattern with the zoom.
// This one keeps dots and lines the same size on screen while still
// moving with the canvas when you pan.
export default function GridBackground({
    variant = "dots",
    gap = 24,
    color = "var(--tt-grid)",
    fixed = false,
}: Props) {
    const { x, y, zoom } = useViewport();
    const id = useId().replace(/:/g, "");

    // Spacing follows the zoom but wraps between gap and 2x gap, and a finer
    // grid fades in as it doubles, so dots never grow but zooming still reads.
    const level = Math.log2(Math.max(zoom, 0.01));
    const t = fixed ? 0 : level - Math.floor(level);
    const size = gap * 2 ** t;
    const layers = [
        { key: "main", s: size, opacity: 1 },
        { key: "fine", s: size / 2, opacity: t },
    ].filter((l) => l.opacity > 0.01);

    return (
        <svg
            className="react-flow__background"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: -1 }}
        >
            <defs>
                {layers.map((l) => (
                    <pattern
                        key={l.key}
                        id={`${id}-${l.key}`}
                        patternUnits="userSpaceOnUse"
                        width={l.s}
                        height={l.s}
                        x={variant === "dots" ? x - l.s / 2 : x}
                        y={variant === "dots" ? y - l.s / 2 : y}
                    >
                        {variant === "dots" ? (
                            <circle cx={l.s / 2} cy={l.s / 2} r={1} style={{ fill: color }} />
                        ) : (
                            <path
                                d={`M ${l.s} 0 L 0 0 0 ${l.s}`}
                                style={{ fill: "none", stroke: color, strokeWidth: 1 }}
                            />
                        )}
                    </pattern>
                ))}
            </defs>
            {layers.map((l) => (
                <rect key={l.key} width="100%" height="100%" fill={`url(#${id}-${l.key})`} opacity={l.opacity} />
            ))}
        </svg>
    );
}
