"use client";
import type { ReactNode } from "react";
import { CalendarDays, FileText, Layers, ListChecks, SquareKanban, StickyNote, Timer, type LucideIcon } from "lucide-react";
import { useFlyTo } from "@/lib/useFlyTo";

type Kind = "checklist" | "note" | "calendar" | "kanban" | "sticky" | "timer" | "canvas";

const KINDS: Record<Kind, { icon: LucideIcon; label: string }> = {
    checklist: { icon: ListChecks, label: "Checklist" },
    note: { icon: FileText, label: "Note" },
    calendar: { icon: CalendarDays, label: "Calendar" },
    kanban: { icon: SquareKanban, label: "Board" },
    sticky: { icon: StickyNote, label: "Quick note" },
    timer: { icon: Timer, label: "Timer" },
    canvas: { icon: Layers, label: "Canvas" },
};

const DAY = 86_400_000;

function parseISO(iso?: string) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
}

// "Overdue", "Due today", "Due tomorrow", "Due Fri", "Due Dec 14", plus how urgent it is
function dueInfo(iso?: string) {
    const date = parseISO(iso);
    if (!date) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((date.getTime() - today.getTime()) / DAY);
    if (diff < 0) return { label: "Overdue", tone: "late" };
    if (diff === 0) return { label: "Due today", tone: "soon" };
    if (diff === 1) return { label: "Due tomorrow", tone: "soon" };
    if (diff < 7) return { label: `Due ${date.toLocaleDateString(undefined, { weekday: "short" })}`, tone: "near" };
    return { label: `Due ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, tone: "far" };
}

function Ring({ value }: { value: number }) {
    const pct = Math.round(value * 100);
    return (
        <div className="tt-far-ring">
            <svg viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="15.9" className="track" />
                <circle cx="18" cy="18" r="15.9" className="fill" strokeDasharray={`${pct} 100`} />
            </svg>
            <span>{pct}%</span>
        </div>
    );
}

// What a node shows when you zoom far out: a bold, readable card with the node's type,
// name, and the one or two things worth knowing at a glance. It's always rendered and
// only fades in (see .tt-far in ui.css), so nothing remounts or jumps at the threshold.
export default function FarCard({
    id,
    kind,
    title,
    detail,
    preview,
    due,
    progress,
    segments,
    corner,
}: {
    id: string;
    kind: Kind;
    title: string;
    detail?: string;
    preview?: string; // a few lines of text, shown as a quote
    due?: string; // YYYY-MM-DD
    progress?: number; // 0 to 1, shown as a ring
    segments?: { value: number; color: string; label: string }[]; // shown as a stacked bar
    corner?: ReactNode; // something for the top-right, like a date tile
}) {
    const flyTo = useFlyTo();
    const { icon: Icon, label } = KINDS[kind];
    const dueBadge = dueInfo(due);
    const total = segments?.reduce((sum, s) => sum + s.value, 0) ?? 0;

    return (
        <div
            className="tt-far-card"
            aria-hidden="true"
            title="Double-click to zoom in"
            onDoubleClick={(e) => {
                e.stopPropagation();
                void flyTo(id);
            }}
        >
            <Icon className="tt-far-watermark" aria-hidden="true" />

            <div className="tt-far-inner">
            <div className="tt-far-top">
                <span className="tt-far-icon">
                    <Icon aria-hidden="true" />
                </span>
                <span className="tt-far-kind">{label}</span>
                <span style={{ flex: 1 }} />
                {dueBadge && <span className={`tt-far-due ${dueBadge.tone}`}>{dueBadge.label}</span>}
                {corner}
            </div>

            <div className="tt-far-main">
                <div className="tt-far-title">{title}</div>
                {preview && <div className="tt-far-preview">{preview}</div>}
                {/* With a progress ring, the detail ("2 of 4 done") sits beside the ring instead */}
                {detail && progress === undefined && <div className="tt-far-detail">{detail}</div>}
            </div>

            {(progress !== undefined || (segments && total > 0)) && (
                <div className="tt-far-bottom">
                    {detail && progress !== undefined && <div className="tt-far-detail">{detail}</div>}
                    {segments && total > 0 && (
                        <div className="tt-far-segments">
                            {segments
                                .filter((s) => s.value > 0)
                                .map((s) => (
                                    <span key={s.label} title={`${s.value} ${s.label}`} style={{ flexGrow: s.value, background: s.color }} />
                                ))}
                        </div>
                    )}
                    {progress !== undefined && <Ring value={progress} />}
                </div>
            )}
            </div>
        </div>
    );
}

// A small "DEC / 2" tile for the calendar's card
export function DateTile({ date }: { date: Date }) {
    return (
        <span className="tt-far-date">
            <span>{date.toLocaleDateString(undefined, { month: "short" })}</span>
            <strong>{date.getDate()}</strong>
        </span>
    );
}

// The small colored icon tile, shared with the full-size nodes so both views match
export function KindIcon({ kind }: { kind: Kind }) {
    const Icon = KINDS[kind].icon;
    return (
        <span className="tt-kind-icon" aria-hidden="true">
            <Icon />
        </span>
    );
}
