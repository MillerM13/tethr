"use client";
import { useEffect, useState } from "react";
import { NodeResizer, useReactFlow, type NodeProps } from "@xyflow/react";
import { Pause, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useNodeScale } from "@/lib/useNodeScale";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import FarCard, { KindIcon } from "./farCard";

// A focus timer: set a length (or pick a preset), press start, and it chimes when time's up.
// Good for study sessions next to a checklist ("25 minutes on this list"), timeboxing a
// meeting, or keeping a presentation on time.
//
// Everything lives in the node's data, so a running timer keeps going across reloads:
// while running we store when it ends (endsAt), while paused how much is left (remaining).

const PRESETS = [5, 15, 25, 45]; // minutes
const MAX_SECONDS = 99 * 3600 + 59 * 60 + 59;
const DEFAULT_SECONDS = 25 * 60;

type TimerData = {
    title?: string;
    duration?: number; // seconds
    endsAt?: number | null; // epoch ms while running
    remaining?: number; // ms while paused
    sessions?: { day: string; count: number }; // finished today
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const today = () => new Date().toDateString();

// 1499000 ms -> "24:59", or "1:05:00" past an hour
function formatClock(ms: number) {
    const total = Math.ceil(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

// "25 min", "1 hr 30 min", "45 sec"
function formatLength(seconds: number) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (!h && !m) return `${s} sec`;
    return [h && `${h} hr`, m && `${m} min`, s && `${s} sec`].filter(Boolean).join(" ");
}

// What you might type as a length: "25" (minutes), "1:30" (1 min 30 sec), "1:30:00",
// "90s", "45m", "1h", "1h30", "1.5h"
export function parseLength(raw: string): number | null {
    const t = raw.trim().toLowerCase().replace(/\s+/g, "");
    if (!t) return null;
    let secs: number | null = null;
    const clock = t.match(/^(\d{1,2})(?::(\d{1,2}))(?::(\d{1,2}))?$/);
    if (clock) {
        const parts = [clock[1], clock[2], clock[3]].filter((p) => p !== undefined).map(Number);
        secs = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    } else if (/^\d+(\.\d+)?$/.test(t)) {
        secs = Math.round(Number(t) * 60);
    } else {
        const m = t.match(/^(?:(\d+(?:\.\d+)?)h(?:rs?|ours?)?)?(?:(\d+)m(?:in)?s?)?(?:(\d+)s(?:ec)?s?)?$/);
        if (m && (m[1] || m[2] || m[3])) secs = Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
        // "1h30" = 1 hr 30 min
        const hm = t.match(/^(\d+)h(\d+)$/);
        if (hm) secs = Number(hm[1]) * 3600 + Number(hm[2]) * 60;
    }
    return secs && secs > 0 ? clamp(secs, 1, MAX_SECONDS) : null;
}

// A soft three-note chime, made on the fly (no sound files)
let audio: AudioContext | null = null;
function wakeAudio() {
    try {
        audio ??= new AudioContext();
        if (audio.state === "suspended") void audio.resume();
    } catch {}
}
function chime() {
    if (!audio) return;
    const now = audio.currentTime;
    [880, 1108.7, 1318.5].forEach((freq, i) => {
        const osc = audio!.createOscillator();
        const gain = audio!.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const at = now + i * 0.18;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(0.18, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
        osc.connect(gain).connect(audio!.destination);
        osc.start(at);
        osc.stop(at + 1.2);
    });
}

export default function TimerNode({ id, selected, data }: NodeProps) {
    const { updateNodeData } = useReactFlow();
    const d = data as TimerData;
    const removeNode = useDeleteNode(id, "timer");
    const [scaleRef, scale] = useNodeScale(260, 300);
    const [now, setNow] = useState(() => Date.now());
    const [editing, setEditing] = useState<string | null>(null); // the length being typed
    const [ringing, setRinging] = useState(false);

    const title = d.title ?? "Timer";
    const duration = typeof d.duration === "number" ? d.duration : DEFAULT_SECONDS;
    const endsAt = typeof d.endsAt === "number" ? d.endsAt : null;
    const running = endsAt !== null;
    const remaining = running ? Math.max(0, endsAt - now) : typeof d.remaining === "number" ? d.remaining : duration * 1000;
    const finished = !running && remaining <= 0;
    const fresh = !running && remaining === duration * 1000;
    const progress = duration > 0 ? clamp(1 - remaining / (duration * 1000), 0, 1) : 0;
    const sessionsToday = d.sessions?.day === today() ? d.sessions.count : 0;

    // Tick while running; at zero, stop, chime and count the session
    useEffect(() => {
        if (endsAt === null) return;
        const tick = () => {
            const t = Date.now();
            setNow(t);
            if (t >= endsAt) {
                // Only make noise if it ran out just now (not if the page was closed at the time)
                const live = t - endsAt < 3000;
                updateNodeData(id, (node) => {
                    const s = (node.data as TimerData).sessions;
                    const count = s?.day === today() ? s.count : 0;
                    return { endsAt: null, remaining: 0, ...(live ? { sessions: { day: today(), count: count + 1 } } : {}) };
                });
                if (live) {
                    chime();
                    setRinging(true);
                }
            }
        };
        tick();
        const timer = setInterval(tick, 250);
        return () => clearInterval(timer);
    }, [endsAt, id, updateNodeData]);

    useEffect(() => {
        if (!ringing) return;
        const t = setTimeout(() => setRinging(false), 4000);
        return () => clearTimeout(t);
    }, [ringing]);

    function start() {
        wakeAudio(); // browsers only allow sound after a click, so get it ready now
        const rem = remaining <= 0 ? duration * 1000 : remaining;
        const t = Date.now();
        setNow(t);
        setRinging(false);
        updateNodeData(id, { endsAt: t + rem, remaining: rem });
    }
    const pause = () => updateNodeData(id, { endsAt: null, remaining });
    const reset = () => {
        setRinging(false);
        updateNodeData(id, { endsAt: null, remaining: duration * 1000 });
    };
    const addMinute = () =>
        running
            ? updateNodeData(id, { endsAt: endsAt + 60_000 })
            : updateNodeData(id, { remaining: Math.min(MAX_SECONDS * 1000, Math.max(0, remaining) + 60_000), duration: Math.max(duration, Math.ceil((Math.max(0, remaining) + 60_000) / 1000)) });
    const setLength = (seconds: number) => updateNodeData(id, { duration: seconds, remaining: seconds * 1000, endsAt: null });

    function commitEdit() {
        const secs = editing === null ? null : parseLength(editing);
        if (secs) setLength(secs);
        setEditing(null);
    }

    const status = finished ? "Time's up" : running ? "Running" : fresh ? "Ready" : "Paused";
    const R = 46;
    const C = 2 * Math.PI * R;

    return (
        <>
            <FarCard
                id={id}
                kind="timer"
                // Zoomed out, the time is what you want to see
                title={finished ? "Time's up" : formatClock(remaining)}
                detail={`${title.trim() || "Timer"} · ${status.toLowerCase()}`}
            />
            <NodeResizer
                isVisible={selected}
                minWidth={220}
                minHeight={260}
                maxWidth={520}
                maxHeight={600}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />
            <div
                ref={scaleRef}
                className={`tt-node-body tt-timer${running ? " running" : ""}${finished ? " finished" : ""}${ringing ? " ringing" : ""}`}
                style={{
                    zoom: scale,
                    background:
                        "radial-gradient(120% 55% at 0% 0%, color-mix(in srgb, var(--n-accent) 11%, transparent), transparent 70%), var(--n-bg)",
                    color: "var(--n-text)",
                    border: "1px solid color-mix(in srgb, var(--n-accent) 18%, var(--n-border))",
                    borderRadius: 12,
                    boxShadow: "inset 0 3px 0 var(--n-accent), 0 6px 18px -6px rgba(0, 0, 0, 0.22), 0 1px 3px rgba(0, 0, 0, 0.08)",
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxSizing: "border-box",
                    padding: 14,
                    fontFamily: "var(--tt-font)",
                }}
            >
                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <KindIcon kind="timer" />
                    <input
                        className="nodrag"
                        value={title}
                        onChange={(e) => updateNodeData(id, { title: e.target.value })}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                e.currentTarget.blur();
                            }
                        }}
                        placeholder="Timer"
                        aria-label="Timer name"
                        style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: 16,
                            fontWeight: 600,
                            color: "var(--n-text)",
                            background: "transparent",
                            border: "none",
                            outline: "none",
                            padding: 0,
                            fontFamily: "inherit",
                        }}
                    />
                    <span className="tt-timer-status">{status}</span>
                    <button onClick={removeNode} aria-label="Delete timer" className="tt-node-trash tt-timer-trash">
                        <Trash2 size={13} />
                    </button>
                </div>

                {/* The ring, with the time inside it */}
                <div className="tt-timer-face">
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                        <circle cx="50" cy="50" r={R} className="track" />
                        <circle cx="50" cy="50" r={R} className="fill" strokeDasharray={C} strokeDashoffset={C * progress} />
                    </svg>
                    <div className="tt-timer-center">
                        {editing !== null ? (
                            <input
                                className="nodrag tt-timer-edit"
                                autoFocus
                                value={editing}
                                aria-label="Timer length"
                                placeholder="25"
                                onChange={(e) => setEditing(e.target.value)}
                                onBlur={commitEdit}
                                onFocus={(e) => e.currentTarget.select()}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") e.currentTarget.blur();
                                    if (e.key === "Escape") {
                                        e.stopPropagation();
                                        setEditing(null);
                                    }
                                }}
                            />
                        ) : (
                            <button
                                className="nodrag tt-timer-time"
                                disabled={running}
                                title={running ? undefined : "Click to set the length"}
                                onClick={() => setEditing(String(Math.round(duration / 60) || 1))}
                            >
                                {formatClock(remaining)}
                            </button>
                        )}
                        <span className="tt-timer-sub">
                            {editing !== null
                                ? (() => {
                                      const secs = parseLength(editing);
                                      return secs ? formatLength(secs) : "minutes, or 1:30, 1h…";
                                  })()
                                : finished
                                  ? "Nice work"
                                  : `of ${formatLength(duration)}`}
                        </span>
                    </div>
                </div>

                {/* Controls */}
                <div className="tt-timer-controls">
                    <button className="nodrag tt-timer-side" onClick={reset} disabled={fresh} aria-label="Reset" title="Reset">
                        <RotateCcw size={15} />
                    </button>
                    <button
                        className="nodrag tt-timer-go"
                        onClick={running ? pause : start}
                        aria-label={running ? "Pause" : finished ? "Start again" : "Start"}
                        title={running ? "Pause" : finished ? "Start again" : "Start"}
                    >
                        {running ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
                    </button>
                    <button className="nodrag tt-timer-side" onClick={addMinute} aria-label="Add a minute" title="Add a minute">
                        <Plus size={13} strokeWidth={2.6} />
                        <span>1</span>
                    </button>
                </div>

                {/* Presets */}
                <div className="tt-timer-presets">
                    {PRESETS.map((m) => (
                        <button
                            key={m}
                            className={`nodrag${duration === m * 60 ? " on" : ""}`}
                            disabled={running}
                            onClick={() => setLength(m * 60)}
                        >
                            {m} min
                        </button>
                    ))}
                </div>
                {sessionsToday > 0 && (
                    <div className="tt-timer-done">
                        {sessionsToday} {sessionsToday === 1 ? "session" : "sessions"} finished today
                    </div>
                )}
            </div>
        </>
    );
}
