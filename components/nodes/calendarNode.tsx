"use client";
import { Plus, Trash2 } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { NodeResizer, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { useFromNodes } from "@/lib/useFromNodes";
import {
    MONTH_NAMES,
    WEEKDAYS,
    addDays,
    addMonths,
    formatTime,
    formatTimeRange,
    fromISO,
    isISODate,
    isTime,
    minutesToTime,
    timeToMinutes,
    monthGrid,
    startOfWeek,
    toISO,
} from "@/lib/dates";
import { useOverFlowing } from "@/lib/useOverFlowing";
import { useNodeScale } from "@/lib/useNodeScale";
import { useDeleteNode } from "@/components/ui/useDeleteNode";
import { useFlyTo } from "@/lib/useFlyTo";
import { itemStatus } from "./status";
import FarCard, { DateTile, KindIcon } from "./farCard";

type View = "agenda" | "year" | "month" | "week" | "day";

// An event you add right on a calendar (kept in that calendar's data)
type StoredEvent = { id: string; title: string; date: string; start?: string; end?: string };
type OwnRef = { calendarId: string; eventId: string };

// Everything a calendar shows: checklists and notes with a due date, plus events added on any calendar
type CalendarEvent = {
    id: string; // unique key
    nodeId: string; // the node to show when clicked
    title: string;
    type: string; // "checklist", "note" or "event"
    iso: string;
    done: boolean;
    start?: string; // "HH:MM"
    end?: string; // "HH:MM"
    own?: OwnRef; // set for events added on a calendar (clicking edits them)
};

const VIEWS: View[] = ["agenda", "year", "month", "week", "day"];
const HOUR_PX = 40;

const TYPE_COLOR: Record<string, string> = {
    checklist: "light-dark(#6366f1, #818cf8)",
    note: "light-dark(#d97706, #fbbf24)",
    event: "light-dark(#0891b2, #22d3ee)",
};
const colorOf = (type: string) => TYPE_COLOR[type] ?? "var(--n-accent)";

const ghostButton: CSSProperties = {
    background: "none",
    border: "none",
    color: "var(--n-dim)",
    cursor: "pointer",
    fontSize: 14,
    padding: "2px 8px",
    borderRadius: 6,
    fontFamily: "inherit",
};

function shortDate(d: Date) {
    return `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

function daysBetween(fromIso: string, toIso: string) {
    return Math.round((fromISO(toIso).getTime() - fromISO(fromIso).getTime()) / 86_400_000);
}

// "Today", "Tomorrow", "Friday", "3 days overdue", "Mon, Dec 14"
function relativeLabel(iso: string, todayIso: string) {
    const diff = daysBetween(todayIso, iso);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    if (diff < 0) return `${-diff} days overdue`;
    const d = fromISO(iso);
    if (diff < 7) return WEEKDAYS[d.getDay()];
    return `${WEEKDAYS[d.getDay()]}, ${shortDate(d)}`;
}

// "Tomorrow" reads better as "tomorrow" mid-sentence; day names like "Mon" keep their capital
const lowerIfWord = (label: string) => (/^(Today|Tomorrow|Yesterday)$/.test(label) ? label.toLowerCase() : label);

function isDone(n: Node) {
    if (n.type === "note") return n.data?.status === "done";
    if (n.type === "checklist" && Array.isArray(n.data?.items) && n.data.items.length > 0) {
        return (n.data.items as { done?: boolean; status?: unknown }[]).every((i) => itemStatus(i) === "done");
    }
    return false;
}

// Events stored on a calendar node (ignores anything malformed)
function storedEvents(n: Node): StoredEvent[] {
    const raw = n.data?.events;
    if (!Array.isArray(raw)) return [];
    return raw.filter((e): e is StoredEvent => !!e && typeof e.id === "string" && isISODate(e.date));
}

// Everything with a date, soonest first (things without a time come first on their day)
function collectEvents(nodes: Node[]): CalendarEvent[] {
    const list: CalendarEvent[] = [];
    for (const n of nodes) {
        if (n.type === "calendar") {
            for (const e of storedEvents(n)) {
                const start = isTime(e.start) ? e.start : undefined;
                list.push({
                    id: `${n.id}:${e.id}`,
                    nodeId: n.id,
                    title: e.title?.trim() || "Untitled event",
                    type: "event",
                    iso: e.date,
                    done: false,
                    start,
                    end: start && isTime(e.end) && e.end > start ? e.end : undefined,
                    own: { calendarId: n.id, eventId: e.id },
                });
            }
            continue;
        }
        const due = n.data?.dueDate;
        if (!isISODate(due)) continue;
        const rawTitle = n.data?.title;
        const kind = n.type ? n.type[0].toUpperCase() + n.type.slice(1) : "Untitled";
        const title = typeof rawTitle === "string" && rawTitle.trim() ? rawTitle : kind;
        const start = isTime(n.data?.dueTime) ? n.data.dueTime : undefined;
        const end = start && isTime(n.data?.dueEnd) && n.data.dueEnd > start ? n.data.dueEnd : undefined;
        list.push({ id: n.id, nodeId: n.id, title, type: n.type ?? "node", iso: due, done: isDone(n), start, end });
    }
    return list.sort((a, b) => a.iso.localeCompare(b.iso) || (a.start ?? "").localeCompare(b.start ?? ""));
}

// Side-by-side columns for timed items that overlap in the day view
function layoutLanes(items: { start: number; end: number }[]) {
    const lanes: number[] = []; // when each lane frees up
    const placed = items.map((it) => {
        let lane = lanes.findIndex((free) => free <= it.start);
        if (lane === -1) lane = lanes.length;
        lanes[lane] = it.end;
        return lane;
    });
    return { placed, count: Math.max(1, lanes.length) };
}

export default function CalendarNode({ id, selected }: NodeProps) {
    const { setNodes, updateNodeData, getNode } = useReactFlow();
    const flyTo = useFlyTo();
    // The event open in the editor (it may live on another calendar)
    const [editing, setEditing] = useState<OwnRef | null>(null);
    const [view, setView] = useState<View>("month");
    const [cursor, setCursor] = useState<Date>(() => new Date());
    const [now, setNow] = useState<Date>(() => new Date());
    const [setOverflowEl, bodyOverflowing] = useOverFlowing<HTMLDivElement>();
    const bodyEl = useRef<HTMLDivElement | null>(null);
    const removeNode = useDeleteNode(id, "calendar");
    // Text grows a little as you make the node bigger
    const [scaleRef, scale] = useNodeScale(360, 400);

    // Keep "now" fresh for the time line and the today highlight
    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60_000);
        return () => clearInterval(t);
    }, []);

    const todayISO = toISO(now);

    // Every node on the canvas that has a due date (re-renders only when that list changes)
    const events = useFromNodes(collectEvents);

    const eventsByDate = useMemo(() => {
        const map: Record<string, CalendarEvent[]> = {};
        for (const e of events) (map[e.iso] ??= []).push(e);
        return map;
    }, [events]);

    // Overdue is for unfinished checklists and notes; an event in the past just happened
    const overdue = events.filter((e) => !e.done && !e.own && e.iso < todayISO);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const alreadyOver = (e: CalendarEvent) =>
        e.iso === todayISO && !!e.start && timeToMinutes(e.end ?? e.start) < nowMinutes && (!!e.own || !!e.end);
    const upcoming = events.filter(
        (e) => !e.done && e.iso >= todayISO && daysBetween(todayISO, e.iso) <= 14 && !alreadyOver(e)
    );

    // In day view, scroll the timeline so the current time is in view
    useEffect(() => {
        if (view !== "day" || !bodyEl.current) return;
        const el = bodyEl.current;
        const hour = toISO(cursor) === toISO(new Date()) ? new Date().getHours() : 8;
        el.scrollTop = Math.max(0, hour * HOUR_PX - el.clientHeight / 3);
    }, [view, cursor]);

    function countInMonth(year: number, month: number) {
        const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
        return events.filter((e) => e.iso.startsWith(prefix)).length;
    }

    function goToNode(nodeId: string) {
        // (while presenting nothing gets selected; the presenter shows the node instead)
        if (!document.documentElement.classList.contains("tt-presenting")) {
            setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === nodeId })));
        }
        void flyTo(nodeId);
    }

    // ---------- Events added on a calendar ----------
    function eventsOf(calendarId: string) {
        const n = getNode(calendarId);
        return n ? storedEvents(n) : [];
    }

    // A new event on a day (at a time, if given) opens straight in the editor
    function addEvent(date: string, startMin?: number) {
        const nowMin = now.getHours() * 60 + now.getMinutes();
        const start = startMin ?? (date === todayISO ? Math.min(22 * 60, Math.ceil((nowMin + 1) / 60) * 60) : 9 * 60);
        const event: StoredEvent = {
            id: crypto.randomUUID(),
            title: "",
            date,
            start: minutesToTime(start),
            end: minutesToTime(Math.min(start + 60, 23 * 60 + 59)),
        };
        updateNodeData(id, { events: [...eventsOf(id), event] });
        setEditing({ calendarId: id, eventId: event.id });
    }

    function updateEvent(ref: OwnRef, patch: Partial<StoredEvent>) {
        updateNodeData(ref.calendarId, {
            events: eventsOf(ref.calendarId).map((e) => (e.id === ref.eventId ? { ...e, ...patch } : e)),
        });
    }

    function deleteEvent(ref: OwnRef) {
        updateNodeData(ref.calendarId, { events: eventsOf(ref.calendarId).filter((e) => e.id !== ref.eventId) });
        setEditing(null);
    }

    // Done editing: an event left without a title is dropped (so a stray click leaves nothing behind)
    function closeEditor() {
        if (editing) {
            const e = eventsOf(editing.calendarId).find((x) => x.id === editing.eventId);
            if (e && !e.title.trim()) deleteEvent(editing);
        }
        setEditing(null);
    }

    function openItem(e: CalendarEvent) {
        if (e.own) setEditing(e.own);
        else goToNode(e.nodeId);
    }

    // "5:00 PM" or "7:00 – 9:00 AM"
    const timeLabel = (e: CalendarEvent) => (e.start ? formatTimeRange(e.start, e.end) : undefined);

    function shift(dir: 1 | -1) {
        if (view === "year") setCursor(addMonths(cursor, 12 * dir));
        else if (view === "month" || view === "agenda") setCursor(addMonths(cursor, dir));
        else if (view === "week") setCursor(addDays(cursor, 7 * dir));
        else setCursor(addDays(cursor, dir));
    }

    function zoomOut() {
        if (view === "day") setView("week");
        else if (view === "week") setView("month");
        else if (view === "month") setView("year");
    }

    function headerTitle() {
        if (view === "agenda") return "Coming up";
        if (view === "year") return String(cursor.getFullYear());
        if (view === "month") return `${MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`;
        if (view === "week") {
            const start = startOfWeek(cursor);
            const end = addDays(start, 6);
            return `${shortDate(start)} – ${shortDate(end)}, ${end.getFullYear()}`;
        }
        return cursor.toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
        });
    }

    function renderChip(e: CalendarEvent, extra?: string) {
        return (
            <button
                key={e.id}
                className="cal-chip"
                onClick={() => openItem(e)}
                title={e.own ? "Edit event" : "Show on canvas"}
                style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    textAlign: "left",
                    border: "none",
                    background: "var(--n-accent-soft)",
                    color: "var(--n-text)",
                    borderRadius: 6,
                    padding: "3px 8px",
                    fontSize: 11,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    minWidth: 0,
                    opacity: e.done ? 0.55 : 1,
                }}
            >
                <span style={{ width: 6, height: 6, borderRadius: 3, flexShrink: 0, background: colorOf(e.type) }} />
                <span
                    style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        textDecoration: e.done ? "line-through" : "none",
                    }}
                >
                    {e.title}
                </span>
                {extra && <span style={{ flexShrink: 0, fontSize: 10, color: "var(--n-dim)" }}>{extra}</span>}
            </button>
        );
    }

    function renderAgenda() {
        if (events.length === 0) {
            return <Empty text="Nothing planned yet. Add an event with +, or give a checklist or note a due date." />;
        }
        const groups: { label: string; items: CalendarEvent[]; tone?: string }[] = [
            { label: "Overdue", items: overdue, tone: "light-dark(#dc2626, #f87171)" },
            { label: "Today", items: events.filter((e) => e.iso === todayISO) },
            { label: "This week", items: events.filter((e) => { const d = daysBetween(todayISO, e.iso); return d >= 1 && d <= 7; }) },
            { label: "Later", items: events.filter((e) => daysBetween(todayISO, e.iso) > 7) },
        ];
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {groups
                    .filter((g) => g.items.length > 0)
                    .map((g) => (
                        <div key={g.label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            <div style={{ fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em", color: g.tone ?? "var(--n-faint)" }}>
                                {g.label} · {g.items.length}
                            </div>
                            {g.items.map((e) => renderChip(e, [relativeLabel(e.iso, todayISO), e.start ? formatTime(e.start) : ""].filter(Boolean).join(" · ")))}
                        </div>
                    ))}
                {groups.every((g) => g.items.length === 0) && <Empty text="You're all caught up." />}
            </div>
        );
    }

    function renderYear() {
        const year = cursor.getFullYear();
        return (
            <div
                style={{
                    flex: 1,
                    minHeight: 220,
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gridAutoRows: "1fr",
                    gap: 8,
                }}
            >
                {MONTH_NAMES.map((name, m) => {
                    const count = countInMonth(year, m);
                    const isCurrent = year === now.getFullYear() && m === now.getMonth();
                    const isPast = year < now.getFullYear() || (year === now.getFullYear() && m < now.getMonth());
                    return (
                        <button
                            key={name}
                            className="cal-day"
                            onClick={() => {
                                setCursor(new Date(year, m, 1));
                                setView("month");
                            }}
                            style={{
                                border: isCurrent ? "1.5px solid var(--n-accent)" : "1px solid var(--n-border)",
                                background: isCurrent ? "var(--n-accent-soft)" : "var(--n-input)",
                                borderRadius: 10,
                                cursor: "pointer",
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 4,
                                padding: 6,
                                color: isCurrent ? "var(--n-accent-text)" : "var(--n-text)",
                                fontFamily: "inherit",
                                opacity: isPast ? 0.55 : 1,
                            }}
                        >
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{name.slice(0, 3)}</span>
                            <span style={{ fontSize: 10, color: count ? "var(--n-accent-text)" : "var(--n-faint)" }}>
                                {count ? `${count} planned` : "Nothing planned"}
                            </span>
                        </button>
                    );
                })}
            </div>
        );
    }

    function renderDayCell(d: Date, month: number) {
        const iso = toISO(d);
        const items = eventsByDate[iso] ?? [];
        const inMonth = d.getMonth() === month;
        const isToday = iso === todayISO;
        const isPast = iso < todayISO;
        return (
            <button
                key={iso}
                className="cal-day cal-cell"
                onClick={() => {
                    setCursor(d);
                    setView("day");
                }}
                style={{
                    border: "none",
                    background: "none",
                    borderRadius: 8,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 2,
                    padding: "3px 2px",
                    fontFamily: "inherit",
                    minHeight: 0,
                    minWidth: 0,
                    overflow: "hidden",
                    opacity: isPast && !isToday ? 0.45 : 1,
                }}
            >
                <span
                    style={{
                        width: 20,
                        height: 20,
                        lineHeight: "20px",
                        flexShrink: 0,
                        borderRadius: 10,
                        fontSize: 11,
                        fontWeight: isToday ? 600 : 400,
                        textAlign: "center",
                        background: isToday ? "var(--n-accent)" : "transparent",
                        color: isToday ? "#fff" : inMonth ? "var(--n-text)" : "var(--n-faint)",
                    }}
                >
                    {d.getDate()}
                </span>
                {/* Small calendars show dots; wide ones show titles (see the container query below) */}
                <span className="cal-dots" style={{ display: "flex", gap: 2, height: 5 }}>
                    {items.slice(0, 3).map((e) => (
                        <span key={e.id} style={{ width: 4, height: 4, borderRadius: 2, background: colorOf(e.type) }} />
                    ))}
                </span>
                <span className="cal-titles">
                    {items.slice(0, 2).map((e) => (
                        <span key={e.id} style={{ borderLeftColor: colorOf(e.type) }}>
                            {e.title}
                        </span>
                    ))}
                    {items.length > 2 && <span className="more">+{items.length - 2} more</span>}
                </span>
            </button>
        );
    }

    function renderMonth() {
        const days = monthGrid(cursor);
        const month = cursor.getMonth();
        return (
            <div
                style={{
                    flex: 1,
                    minHeight: 220,
                    display: "grid",
                    gridTemplateColumns: "18px repeat(7, minmax(0, 1fr))",
                    gridTemplateRows: "auto repeat(6, minmax(0, 1fr))",
                    gap: 2,
                }}
            >
                <div />
                {WEEKDAYS.map((w) => (
                    <div
                        key={w}
                        style={{ textAlign: "center", fontSize: 10, fontWeight: 600, color: "var(--n-faint)", padding: "2px 0" }}
                    >
                        {w.slice(0, 2)}
                    </div>
                ))}
                {[0, 1, 2, 3, 4, 5].map((r) => (
                    <Fragment key={r}>
                        <button
                            className="cal-btn"
                            aria-label="Open this week"
                            title="Open this week"
                            onClick={() => {
                                setCursor(days[r * 7]);
                                setView("week");
                            }}
                            style={{
                                border: "none",
                                background: "none",
                                color: "var(--n-accent-light)",
                                cursor: "pointer",
                                fontSize: 13,
                                borderRadius: 4,
                                padding: 0,
                            }}
                        >
                            ›
                        </button>
                        {days.slice(r * 7, r * 7 + 7).map((d) => renderDayCell(d, month))}
                    </Fragment>
                ))}
            </div>
        );
    }

    function renderWeek() {
        const start = startOfWeek(cursor);
        const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
        return (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                {days.map((d) => {
                    const iso = toISO(d);
                    const items = eventsByDate[iso] ?? [];
                    const isToday = iso === todayISO;
                    const isPast = iso < todayISO;
                    return (
                        <div
                            key={iso}
                            style={{
                                flex: "1 0 auto",
                                display: "flex",
                                alignItems: "flex-start",
                                gap: 8,
                                padding: "4px 4px",
                                borderBottom: "1px solid var(--n-hover)",
                                borderRadius: isToday ? 8 : 0,
                                background: isToday ? "var(--n-accent-soft)" : "transparent",
                                opacity: isPast ? 0.5 : 1,
                            }}
                        >
                            <button
                                className="cal-day"
                                onClick={() => {
                                    setCursor(d);
                                    setView("day");
                                }}
                                style={{
                                    width: 36,
                                    flexShrink: 0,
                                    border: "none",
                                    background: "none",
                                    borderRadius: 8,
                                    cursor: "pointer",
                                    padding: "2px 0",
                                    textAlign: "center",
                                    fontFamily: "inherit",
                                }}
                            >
                                <span style={{ display: "block", fontSize: 9, color: "var(--n-faint)", textTransform: "uppercase" }}>
                                    {WEEKDAYS[d.getDay()]}
                                </span>
                                <span
                                    style={{
                                        display: "block",
                                        fontSize: 14,
                                        fontWeight: 600,
                                        color: isToday ? "var(--n-accent)" : "var(--n-text)",
                                    }}
                                >
                                    {d.getDate()}
                                </span>
                            </button>
                            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3, paddingTop: 2 }}>
                                {items.length === 0 ? (
                                    <span style={{ fontSize: 11, color: "var(--n-faint)" }}>Nothing planned</span>
                                ) : (
                                    items.map((e) => renderChip(e, timeLabel(e)))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    function renderDay() {
        const iso = toISO(cursor);
        const items = eventsByDate[iso] ?? [];
        const allDay = items.filter((e) => !e.start);
        const timed = items
            .filter((e) => e.start)
            .map((e) => {
                const s0 = timeToMinutes(e.start!);
                // A deadline with no end time shows as a short block at its time
                return { e, start: s0, end: e.end ? timeToMinutes(e.end) : s0 + 30 };
            })
            .sort((a, b) => a.start - b.start);
        const { placed, count } = layoutLanes(timed);
        const isToday = iso === todayISO;
        const minutes = now.getHours() * 60 + now.getMinutes();

        // Clicking an empty spot on the timeline adds an event there (to the half hour)
        function addAt(e: React.MouseEvent<HTMLDivElement>) {
            const row = e.currentTarget.getBoundingClientRect();
            const hour = Number(e.currentTarget.dataset.hour);
            const within = Math.min(0.99, Math.max(0, (e.clientY - row.top) / row.height));
            addEvent(iso, hour * 60 + Math.floor(within * 2) * 30);
        }

        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {/* Things on this day without a time (or a hint when the day is empty) */}
                {(allDay.length > 0 || items.length === 0) && (
                    <div
                        style={{
                            position: "sticky",
                            top: 0,
                            zIndex: 3,
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                            paddingBottom: 6,
                            background: "var(--n-bg)",
                            borderBottom: "1px solid var(--n-border)",
                        }}
                    >
                        <span style={{ fontSize: 10, fontWeight: 600, color: "var(--n-faint)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            {allDay.length > 0 ? `Due ${isToday ? "today" : "this day"}` : "Nothing planned"}
                        </span>
                        {allDay.map((e) => renderChip(e))}
                        {items.length === 0 && (
                            <span style={{ fontSize: 11, color: "var(--n-faint)" }}>Click a time below to add an event.</span>
                        )}
                    </div>
                )}
                {/* Hour timeline: timed items sit at their time; a red line marks now */}
                <div style={{ position: "relative" }}>
                    {Array.from({ length: 24 }, (_, h) => (
                        <div
                            key={h}
                            data-hour={h}
                            className="cal-hour"
                            onClick={addAt}
                            title="Click to add an event"
                            style={{
                                height: HOUR_PX,
                                display: "flex",
                                gap: 8,
                                borderTop: "1px solid var(--n-hover)",
                                opacity: isToday && h < now.getHours() ? 0.45 : 1,
                                cursor: "pointer",
                            }}
                        >
                            <span style={{ width: 34, fontSize: 9, color: "var(--n-faint)", transform: "translateY(-6px)", background: "var(--n-bg)", pointerEvents: "none" }}>
                                {h === 0 ? "" : `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`}
                            </span>
                        </div>
                    ))}
                    {timed.map(({ e, start, end }, i) => {
                        const lane = placed[i];
                        const height = Math.max(((end - start) / 60) * HOUR_PX, 20);
                        const short = height < 34;
                        return (
                            <button
                                key={e.id}
                                className="cal-block"
                                onClick={() => openItem(e)}
                                title={`${e.title} · ${timeLabel(e)}${e.own ? "" : ". Click to show it on the canvas"}`}
                                style={{
                                    top: (start / 60) * HOUR_PX + 1,
                                    height: height - 2,
                                    left: `calc(42px + (100% - 46px) * ${lane / count})`,
                                    width: `calc((100% - 46px) / ${count} - 2px)`,
                                    borderLeftColor: colorOf(e.type),
                                    background: `color-mix(in srgb, ${colorOf(e.type)} 16%, var(--n-bg))`,
                                    opacity: e.done ? 0.55 : 1,
                                    flexDirection: short ? "row" : "column",
                                    alignItems: short ? "center" : "flex-start",
                                }}
                            >
                                <span className="cal-block-title" style={{ textDecoration: e.done ? "line-through" : "none" }}>
                                    {!e.end && !e.own ? "Due: " : ""}
                                    {e.title}
                                </span>
                                <span className="cal-block-time">{timeLabel(e)}</span>
                            </button>
                        );
                    })}
                    {isToday && (
                        <div
                            className="cal-now"
                            style={{ top: (minutes / 60) * HOUR_PX }}
                            title={now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                        />
                    )}
                </div>
            </div>
        );
    }

    // The editor for an event added on a calendar
    function renderEditor() {
        if (!editing) return null;
        const ev = eventsOf(editing.calendarId).find((e) => e.id === editing.eventId);
        if (!ev) return null;
        const ref = editing;
        return (
            <div
                className="cal-editor-backdrop nodrag nowheel"
                onPointerDown={(e) => {
                    if (e.target === e.currentTarget) closeEditor();
                }}
            >
                <div
                    className="cal-editor"
                    role="dialog"
                    aria-label="Edit event"
                    onKeyDown={(e) => {
                        if (e.key === "Escape" || (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT")) {
                            e.preventDefault();
                            e.stopPropagation();
                            closeEditor();
                        }
                    }}
                >
                    <input
                        autoFocus
                        className="cal-editor-title"
                        placeholder="Event name"
                        value={ev.title}
                        onChange={(e) => updateEvent(ref, { title: e.target.value })}
                    />
                    <div className="cal-editor-row">
                        <input
                            type="date"
                            value={ev.date}
                            aria-label="Date"
                            onChange={(e) => e.target.value && updateEvent(ref, { date: e.target.value })}
                        />
                    </div>
                    <div className="cal-editor-row">
                        <input
                            type="time"
                            value={ev.start ?? ""}
                            aria-label="Starts"
                            onChange={(e) => {
                                const start = e.target.value || undefined;
                                // Keep the same length when moving the start
                                const len = ev.start && ev.end ? timeToMinutes(ev.end) - timeToMinutes(ev.start) : 60;
                                updateEvent(ref, { start, end: start ? minutesToTime(timeToMinutes(start) + len) : undefined });
                            }}
                        />
                        <span>–</span>
                        <input
                            type="time"
                            value={ev.end ?? ""}
                            aria-label="Ends"
                            disabled={!ev.start}
                            onChange={(e) => updateEvent(ref, { end: e.target.value && ev.start && e.target.value > ev.start ? e.target.value : undefined })}
                        />
                        {ev.start && (
                            <button className="cal-editor-link" onClick={() => updateEvent(ref, { start: undefined, end: undefined })}>
                                All day
                            </button>
                        )}
                    </div>
                    <div className="cal-editor-actions">
                        <button className="cal-editor-delete" onClick={() => deleteEvent(ref)}>
                            <Trash2 size={12} /> Delete
                        </button>
                        <button className="cal-editor-done" onClick={closeEditor}>
                            Done
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const next = upcoming[0];

    return (
        <>
            <FarCard
                id={id}
                kind="calendar"
                title={next ? next.title : "Nothing coming up"}
                detail={[
                    next
                        ? `Next up, ${lowerIfWord(relativeLabel(next.iso, todayISO))}${next.start ? ` at ${formatTime(next.start)}` : ""}`
                        : "You're all caught up",
                    overdue.length > 0 ? `${overdue.length} overdue` : "",
                ]
                    .filter(Boolean)
                    .join(" · ")}
                corner={<DateTile date={now} />}
            />
            <NodeResizer
                isVisible={selected}
                minWidth={300}
                minHeight={340}
                maxWidth={960}
                maxHeight={860}
                lineStyle={{ borderColor: "var(--n-accent)" }}
                handleStyle={{ background: "var(--n-accent)", width: 8, height: 8, borderRadius: 2 }}
            />
            <style>{`
                .cal-btn { transition: background 120ms ease, color 120ms ease; }
                .cal-btn:hover:not(:disabled) { background: var(--n-hover) !important; }
                .cal-day { transition: background 120ms ease; }
                .cal-day:hover { background: var(--n-accent-soft) !important; }
                .cal-chip { transition: background 120ms ease; }
                .cal-chip:hover { background: var(--n-accent-soft-2) !important; }
                .cal-fade { animation: calfade 160ms ease; }
                @keyframes calfade {
                    from { opacity: 0; transform: translateY(3px); }
                    to { opacity: 1; transform: none; }
                }
                .cal-body { container-type: inline-size; }
                .cal-titles { display: none; }
                @container (min-width: 470px) {
                    .cal-cell { align-items: stretch !important; }
                    .cal-cell > span:first-child { align-self: flex-start; }
                    .cal-dots { display: none !important; }
                    .cal-titles { display: flex; flex-direction: column; gap: 2px; width: 100%; }
                    .cal-titles span {
                        overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left;
                        font-size: 9px; line-height: 1.4; padding: 0 4px; border-radius: 3px;
                        border-left: 2px solid; background: var(--n-hover); color: var(--n-text);
                    }
                    .cal-titles .more { border: 0; background: none; color: var(--n-faint); }
                }
                .cal-hour:hover { background: linear-gradient(90deg, transparent 42px, var(--n-hover) 42px); }
                .cal-block {
                    position: absolute; z-index: 1; box-sizing: border-box; display: flex; gap: 1px 6px;
                    justify-content: flex-start; overflow: hidden; padding: 2px 6px; text-align: left;
                    border: 0; border-left: 3px solid; border-radius: 5px; cursor: pointer;
                    font-family: inherit; color: var(--n-text); transition: filter 120ms ease;
                }
                .cal-block:hover { filter: brightness(0.97) saturate(1.2); }
                .cal-block-title { font-size: 10.5px; font-weight: 600; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
                .cal-block-time { font-size: 9px; color: var(--n-dim); white-space: nowrap; }
                .cal-editor-backdrop {
                    position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center;
                    padding: 14px; border-radius: 12px; background: color-mix(in srgb, var(--n-bg) 55%, transparent);
                    backdrop-filter: blur(2px);
                }
                .cal-editor {
                    width: 100%; max-width: 290px; display: flex; flex-direction: column; gap: 8px; padding: 12px;
                    background: var(--n-bg); border: 1px solid var(--n-border); border-radius: 12px;
                    box-shadow: inset 0 3px 0 ${"var(--n-accent)"}, 0 12px 32px -8px rgba(0,0,0,0.35);
                    animation: calfade 140ms ease;
                }
                .cal-editor input { font-family: inherit; font-size: 11px; color: var(--n-text); background: var(--n-input); border: 1px solid var(--n-border); border-radius: 7px; padding: 4px 6px; }
                .cal-editor input:focus { outline: 2px solid var(--n-accent-soft-2); border-color: var(--n-accent); }
                .cal-editor .cal-editor-title { font-size: 14px; font-weight: 600; padding: 6px 8px; }
                .cal-editor-row { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--n-faint); }
                .cal-editor-row input[type="time"] { width: 104px; min-width: 0; }
                .cal-editor-link { margin-left: auto; border: 0; background: none; color: var(--n-accent-text); font: inherit; font-size: 10.5px; cursor: pointer; padding: 2px 4px; border-radius: 5px; }
                .cal-editor-link:hover { background: var(--n-accent-soft); }
                .cal-editor-actions { display: flex; justify-content: space-between; margin-top: 2px; }
                .cal-editor-actions button { display: inline-flex; align-items: center; gap: 4px; border: 0; border-radius: 7px; padding: 5px 10px; font: inherit; font-size: 11.5px; font-weight: 600; cursor: pointer; }
                .cal-editor-delete { background: none; color: var(--n-faint); }
                .cal-editor-delete:hover { color: var(--ui-danger); background: color-mix(in srgb, var(--ui-danger) 12%, transparent); }
                .cal-editor-done { background: var(--n-accent); color: #fff; }
                .cal-now {
                    position: absolute; left: 34px; right: 0; height: 2px; pointer-events: none; z-index: 2;
                    background: light-dark(#ef4444, #f87171);
                }
                .cal-now::before {
                    content: ""; position: absolute; left: -4px; top: -3px; width: 8px; height: 8px;
                    border-radius: 50%; background: inherit;
                }
            `}</style>
            <div
                ref={scaleRef}
                className="tt-node-body"
                style={{
                    zoom: scale,
                    // A soft wash of the node's color and a stripe on top, matching its zoomed-out card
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
                    padding: 12,
                    fontFamily: "var(--tt-font)",
                    position: "relative",
                }}
            >
                {renderEditor()}
                {/* Header: title (click to zoom out), add, prev / today / next, delete */}
                <div style={{ display: "flex", alignItems: "center", gap: 2, marginBottom: 8 }}>
                    <KindIcon kind="calendar" />
                    <button
                        className="cal-btn"
                        onClick={zoomOut}
                        disabled={view === "year" || view === "agenda"}
                        title={view === "year" || view === "agenda" ? undefined : "Zoom out"}
                        style={{
                            ...ghostButton,
                            flex: 1,
                            minWidth: 0,
                            textAlign: "left",
                            fontSize: 15,
                            fontWeight: 600,
                            color: "var(--n-text)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            cursor: view === "year" || view === "agenda" ? "default" : "pointer",
                        }}
                    >
                        {headerTitle()}
                    </button>
                    <button
                        className="cal-btn"
                        aria-label="Add event"
                        title="Add an event"
                        onClick={() => addEvent(view === "day" || view === "week" ? toISO(cursor) : todayISO)}
                        style={{ ...ghostButton, display: "inline-flex", alignItems: "center", color: "var(--n-accent-text)" }}
                    >
                        <Plus size={14} />
                    </button>
                    {view !== "agenda" && (
                        <>
                            <button className="cal-btn" aria-label="Previous" onClick={() => shift(-1)} style={ghostButton}>
                                ‹
                            </button>
                            <button className="cal-btn" onClick={() => setCursor(new Date())} style={{ ...ghostButton, fontSize: 11 }}>
                                Today
                            </button>
                            <button className="cal-btn" aria-label="Next" onClick={() => shift(1)} style={ghostButton}>
                                ›
                            </button>
                        </>
                    )}
                    <button
                        className="cal-btn tt-node-trash"
                        aria-label="Delete calendar"
                        onClick={removeNode}
                        style={{ ...ghostButton, fontSize: 11, color: "var(--n-faint)" }}
                    >
                        <Trash2 size={13} />
                    </button>
                </div>

                {/* View switcher */}
                <div style={{ display: "flex", gap: 2, padding: 2, marginBottom: 8, background: "var(--n-hover)", borderRadius: 8 }}>
                    {VIEWS.map((v) => (
                        <button
                            key={v}
                            onClick={() => setView(v)}
                            style={{
                                flex: 1,
                                border: "none",
                                borderRadius: 6,
                                padding: "3px 0",
                                fontSize: 11,
                                fontWeight: 500,
                                cursor: "pointer",
                                textTransform: "capitalize",
                                fontFamily: "inherit",
                                background: view === v ? "var(--n-bg)" : "transparent",
                                color: view === v ? "var(--n-accent-text)" : "var(--n-dim)",
                                boxShadow: view === v ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                                transition: "background 120ms ease, color 120ms ease",
                            }}
                        >
                            {v === "agenda" ? "Upcoming" : v}
                        </button>
                    ))}
                </div>

                {/* Body: the key makes the fade replay whenever the view or date changes */}
                <div
                    ref={(el) => {
                        bodyEl.current = el;
                        setOverflowEl(el);
                    }}
                    key={`${view}-${toISO(cursor)}`}
                    className={`cal-fade cal-body nodrag${bodyOverflowing ? " nowheel" : ""}`}
                    style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflowY: "auto" }}
                >
                    {view === "agenda" && renderAgenda()}
                    {view === "year" && renderYear()}
                    {view === "month" && renderMonth()}
                    {view === "week" && renderWeek()}
                    {view === "day" && renderDay()}
                </div>

                {/* Next thing coming up, plus anything overdue */}
                {view !== "agenda" && (overdue.length > 0 || next) && (
                    <button
                        className="cal-chip nodrag"
                        onClick={() => setView("agenda")}
                        title="See everything coming up"
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            marginTop: 8,
                            padding: "6px 8px",
                            border: "none",
                            borderRadius: 8,
                            background: "var(--n-hover)",
                            color: "var(--n-text)",
                            fontSize: 11,
                            cursor: "pointer",
                            fontFamily: "inherit",
                            textAlign: "left",
                        }}
                    >
                        {next ? (
                            <>
                                <span style={{ color: "var(--n-faint)", flexShrink: 0 }}>Next</span>
                                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 }}>
                                    {next.title}
                                </span>
                                <span style={{ color: "var(--n-accent-text)", flexShrink: 0 }}>
                                    {relativeLabel(next.iso, todayISO)}
                                    {next.start ? `, ${formatTime(next.start)}` : ""}
                                </span>
                            </>
                        ) : (
                            <span style={{ flex: 1 }} />
                        )}
                        {overdue.length > 0 && (
                            <span
                                style={{
                                    flexShrink: 0,
                                    padding: "1px 6px",
                                    borderRadius: 999,
                                    fontSize: 10,
                                    fontWeight: 600,
                                    color: "#fff",
                                    background: "light-dark(#dc2626, #ef4444)",
                                }}
                            >
                                {overdue.length} overdue
                            </span>
                        )}
                    </button>
                )}
            </div>
        </>
    );
}

function Empty({ text }: { text: string }) {
    return (
        <div
            style={{
                flex: 1,
                minHeight: 140,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                padding: "0 16px",
                color: "var(--n-faint)",
                fontSize: 12,
                lineHeight: 1.5,
            }}
        >
            {text}
        </div>
    );
}
