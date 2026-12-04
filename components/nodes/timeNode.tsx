"use client";
import { useEffect, useState } from "react";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";
import { useOverFlowing } from "@/lib/useOverFlowing";
import { useDeleteNode } from "@/components/ui/useDeleteNode";

const PRESETS = [
    { label: "5m", seconds: 5 * 60 },
    { label: "10m", seconds: 10 * 60 },
    { label: "25m", seconds: 25 * 60 },
    { label: "45m", seconds: 45 * 60 },
];

const MAX_SECONDS = 99 * 3600 + 59 * 60 + 59;
const DEFAULT_SECONDS = 25 * 60;

function clamp(n: number, min: number, max: number) {
    return Math.min(max, Math.max(min, n));
}

function formatTime(ms: number) {
    const total = Math.ceil(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function TimerNode({ id, selected, data }: NodeProps) {
    const { updateNodeData } = useReactFlow();
    const removeNode = useDeleteNode(id, "timer");
    const [bodyRef, bodyOverflowing] = useOverFlowing<HTMLDivElement>();
    const [now, setNow] = useState(() => Date.now());

    // State lives in node data so it survives reloads and is shared with the canvas
    const duration = typeof data?.duration === "number" ? data.duration : DEFAULT_SECONDS; // seconds
    const endsAt = typeof data?.endsAt === "number" ? data.endsAt : null; // epoch ms while running
    const storedRemaining = typeof data?.remaining === "number" ? data.remaining : duration * 1000;

    const running = endsAt !== null;
    const remaining = running ? Math.max(0, endsAt - now) : storedRemaining;
    const finished = !running && remaining <= 0;
    const progress = duration > 0 ? clamp(1 - remaining / (duration * 1000), 0, 1) : 0;

    // Tick while running, and stop cleanly at zero
    useEffect(() => {
        if (endsAt === null) return;
        const tick = () => {
            const t = Date.now();
            setNow(t);
            if (t >= endsAt) updateNodeData(id, { endsAt: null, remaining: 0 });
        };
        tick();
        const timer = setInterval(tick, 250);
        return () => clearInterval(timer);
    }, [endsAt, id, updateNodeData]);

    function start() {
        const rem = remaining <= 0 ? duration * 1000 : remaining;
        const t = Date.now();
        setNow(t);
        updateNodeData(id, { endsAt: t + rem, remaining: rem });
    }

    function pause() {
        updateNodeData(id, { endsAt: null, remaining });
    }

    function reset() {
        updateNodeData(id, { endsAt: null, remaining: duration * 1000 });
    }

    function setDuration(seconds: number) {
        const s = clamp(Math.floor(seconds) || 0, 1, MAX_SECONDS);
        updateNodeData(id, { duration: s, remaining: s * 1000, endsAt: null });
    }

    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    const accent = finished ? "light-dark(#dc2626, #f87171)" : "var(--n-accent)";

    return (
        <>
            <NodeResizer
                isVisible={selected}
                minWidth={240}
                minHeight={220}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />
            <style>{`
                 tm-btn {
                    background: var(--n-hover); border: 1px solid var(--n-border); color: var(--n-text);
                    cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 500;
                    padding: 6px 12px; border-radius: 8px;
                    transition: background 120ms ease, opacity 120ms ease;
                }
                .tm-btn:hover:not(:disabled) { background: var(--n-accent-soft); }
                .tm-btn:disabled { opacity: 0.4; cursor: default; }
                .tm-primary { background: var(--n-accent); border-color: var(--n-accent); color: #fff; }
                .tm-primary:hover:not(:disabled) { background: var(--n-accent); opacity: 0.88; }
                .tm-preset {
                    background: none; border: 1px solid var(--n-border); color: var(--n-faint);
                    cursor: pointer; font-family: inherit; font-size: 10px; padding: 2px 8px; border-radius: 999px;
                    transition: background 120ms ease, color 120ms ease;
                }
                .tm-preset:hover:not(:disabled) { background: var(--n-hover); color: var(--n-text); }
                .tm-preset:disabled { opacity: 0.4; cursor: default; }
                .tm-input {
                    width: 44px; text-align: center; font-family: inherit; font-size: 12px;
                    color: var(--n-text); background: var(--n-hover); border: 1px solid var(--n-border);
                    border-radius: 6px; padding: 3px 2px; box-sizing: border-box;
                }
                .tm-input:disabled { opacity: 0.5; }
            `}</style>
            <div
                style={{
                    background: "var(--n-bg)",
                    color: "var(--n-text)",
                    border: "1px solid var(--n-border)",
                    borderRadius: 12,
                    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.18)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    padding: 12,
                    fontFamily: "system-ui, sans-serif",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                    <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>Timer</span>
                    <span style={{ fontSize: 11, color: "var(--n-faint)" }}>
                        {finished ? "Done" : running ? "Running" : "Paused"}
                    </span>
                    <button
                        onClick={removeNode}
                        aria-label="Delete timer"
                        style={{
                            background: "none",
                            border: "none",
                            color: "var(--n-faint)",
                            cursor: "pointer",
                            fontSize: 11,
                            padding: "0 2px",
                        }}
                    >
                        🗑
                    </button>
                </div>

                {/* Body */}
                <div
                    ref={bodyRef}
                    className={`nodrag${bodyOverflowing ? " nowheel" : ""}`}
                    style={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 12,
                        padding: 8,
                        borderRadius: 10,
                        background: "var(--n-hover)",
                        scrollbarWidth: "thin",
                        scrollbarColor: "var(--n-scroll) transparent",
                    }}
                >
                    {/* Time display */}
                    <div
                        style={{
                            fontSize: 40,
                            fontWeight: 600,
                            fontVariantNumeric: "tabular-nums",
                            lineHeight: 1,
                            color: finished ? accent : "var(--n-text)",
                        }}
                    >
                        {formatTime(remaining)}
                    </div>

                    {/* Progress bar */}
                    <div
                        style={{
                            width: "100%",
                            height: 4,
                            borderRadius: 2,
                            background: "var(--n-border)",
                            overflow: "hidden",
                        }}
                    >
                        <div
                            style={{
                                width: `${progress * 100}%`,
                                height: "100%",
                                background: accent,
                                transition: "width 250ms linear",
                            }}
                        />
                    </div>

                    {/* Controls */}
                    <div style={{ display: "flex", gap: 6 }}>
                        <button
                            className="tm-btn tm-primary"
                            onClick={running ? pause : start}
                        >
                            {running ? "Pause" : finished ? "Restart" : "Start"}
                        </button>
                        <button
                            className="tm-btn"
                            onClick={reset}
                            disabled={!running && remaining === duration * 1000}
                        >
                            Reset
                        </button>
                    </div>

                    {/* Duration */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <input
                            className="tm-input nodrag"
                            type="number"
                            min={0}
                            max={99 * 60 + 59}
                            value={minutes}
                            disabled={running}
                            aria-label="Minutes"
                            onChange={(e) => setDuration(Number(e.target.value) * 60 + seconds)}
                        />
                        <span style={{ fontSize: 10, color: "var(--n-faint)" }}>min</span>
                        <input
                            className="tm-input nodrag"
                            type="number"
                            min={0}
                            max={59}
                            value={seconds}
                            disabled={running}
                            aria-label="Seconds"
                            onChange={(e) =>
                                setDuration(minutes * 60 + clamp(Number(e.target.value), 0, 59))
                            }
                        />
                        <span style={{ fontSize: 10, color: "var(--n-faint)" }}>sec</span>
                    </div>

                    {/* Presets */}
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "center" }}>
                        {PRESETS.map((p) => (
                            <button
                                key={p.label}
                                className="tm-preset"
                                disabled={running}
                                onClick={() => setDuration(p.seconds)}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
}
