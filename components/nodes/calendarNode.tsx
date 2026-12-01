"use client";
import { Fragment, useMemo, useState, type CSSProperties } from "react";
import { NodeResizer, useNodes, useReactFlow, type NodeProps } from "@xyflow/react";
import {
    MONTH_NAMES,
    WEEKDAYS,
    addDays,
    addMonths,
    isISODate,
    monthGrid,
    startOfWeek,
    toISO,
} from "@/lib/dates";
import {useOverFlowing} from "@/lib/useOverFlowing";
import { useDeleteNode} from "@/components/ui/useDeleteNode";

type View = "year" | "month" | "week" | "day";
type CalendarEvent = { id: string; title: string; type: string };

const VIEWS: View[] = ["year", "month", "week", "day"];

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

export default function CalendarNode({ id, selected }: NodeProps) {
    const nodes = useNodes();
    const { setNodes, fitView, deleteElements } = useReactFlow();
    const [view, setView] = useState<View>("month");
    const [cursor, setCursor] = useState<Date>(() => new Date());
    const [bodyRef, bodyOverflowing] = useOverFlowing<HTMLDivElement>();
    const removeNode = useDeleteNode(id, "calendar");

    const todayISO = toISO(new Date());

    // Every node on the canvas that has a dueDate, grouped by date
    const eventsByDate = useMemo(() => {
        const map: Record<string, CalendarEvent[]> = {};
        for (const n of nodes) {
            const due = n.data?.dueDate;
            if (!isISODate(due)) continue;
            const rawTitle = n.data?.title;
            const title =
                typeof rawTitle === "string" && rawTitle.trim() ? rawTitle : n.type ?? "Untitled";
            if (!map[due]) map[due] = [];
            map[due].push({ id: n.id, title, type: n.type ?? "node" });
        }
        return map;
    }, [nodes]);

    function countInMonth(year: number, month: number) {
        const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
        let total = 0;
        for (const key of Object.keys(eventsByDate)) {
            if (key.startsWith(prefix)) total += eventsByDate[key].length;
        }
        return total;
    }

    function goToNode(nodeId: string) {
        setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === nodeId })));
        fitView({ nodes: [{ id: nodeId }], duration: 400, padding: 0.4, maxZoom: 1.2 });
    }

    function shift(dir: 1 | -1) {
        if (view === "year") setCursor(addMonths(cursor, 12 * dir));
        else if (view === "month") setCursor(addMonths(cursor, dir));
        else if (view === "week") setCursor(addDays(cursor, 7 * dir));
        else setCursor(addDays(cursor, dir));
    }

    function zoomOut() {
        if (view === "day") setView("week");
        else if (view === "week") setView("month");
        else if (view === "month") setView("year");
    }

    function headerTitle() {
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

    function renderChip(e: CalendarEvent) {
        return (
            <button
                key={e.id}
                className="cal-chip"
                onClick={() => goToNode(e.id)}
                title="Show on canvas"
                style={{
                    textAlign: "left",
                    border: "none",
                    background: "var(--n-accent-soft)",
                    color: "var(--n-accent-text)",
                    borderRadius: 6,
                    padding: "3px 8px",
                    fontSize: 11,
                    cursor: "pointer",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                }}
            >
                {e.title}
            </button>
        );
    }

    function renderYear() {
        const year = cursor.getFullYear();
        const now = new Date();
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
                    return (
                        <button
                            key={name}
                            className="cal-day"
                            onClick={() => {
                                setCursor(new Date(year, m, 1));
                                setView("month");
                            }}
                            style={{
                                border: isCurrent ? "1px solid var(--n-accent)" : "1px solid var(--n-border)",
                                background: "#fff",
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
                            }}
                        >
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{name.slice(0, 3)}</span>
                            <span style={{ fontSize: 10, color: count ? "var(--n-accent)" : "var(--n-scroll)" }}>
                                {count ? `${count} item${count > 1 ? "s" : ""}` : "none"}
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
        return (
            <button
                key={iso}
                className="cal-day"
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
                    padding: "3px 0",
                    fontFamily: "inherit",
                    minHeight: 0,
                }}
            >
                <span
                    style={{
                        width: 20,
                        height: 20,
                        lineHeight: "20px",
                        borderRadius: 10,
                        fontSize: 11,
                        fontWeight: isToday ? 600 : 400,
                        textAlign: "center",
                        background: isToday ? "var(--n-accent)" : "transparent",
                        color: isToday ? "#fff" : inMonth ? "var(--n-text)" : "var(--n-scroll)",
                    }}
                >
                    {d.getDate()}
                </span>
                <span style={{ display: "flex", gap: 2, height: 5 }}>
                    {items.slice(0, 3).map((e) => (
                        <span
                            key={e.id}
                            style={{ width: 4, height: 4, borderRadius: 2, background: "var(--n-accent)" }}
                        />
                    ))}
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
                    gridTemplateColumns: "18px repeat(7, 1fr)",
                    gridTemplateRows: "auto repeat(6, minmax(0, 1fr))",
                    gap: 2,
                }}
            >
                <div />
                {WEEKDAYS.map((w) => (
                    <div
                        key={w}
                        style={{
                            textAlign: "center",
                            fontSize: 10,
                            fontWeight: 600,
                            color: "var(--n-faint)",
                            padding: "2px 0",
                        }}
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
                    return (
                        <div
                            key={iso}
                            style={{
                                flex: "1 0 auto",
                                display: "flex",
                                alignItems: "flex-start",
                                gap: 8,
                                padding: "4px 0",
                                borderBottom: "1px solid var(--n-hover)",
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
                                <span
                                    style={{
                                        display: "block",
                                        fontSize: 9,
                                        color: "var(--n-faint)",
                                        textTransform: "uppercase",
                                    }}
                                >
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
                            <div
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 3,
                                    paddingTop: 2,
                                }}
                            >
                                {items.length === 0 ? (
                                    <span style={{ fontSize: 11, color: "var(--n-scroll)" }}>Nothing scheduled</span>
                                ) : (
                                    items.map(renderChip)
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    function renderDay() {
        const items = eventsByDate[toISO(cursor)] ?? [];
        if (items.length === 0) {
            return (
                <div
                    style={{
                        flex: 1,
                        minHeight: 160,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "var(--n-faint)",
                        fontSize: 12,
                    }}
                >
                    Nothing scheduled for this day.
                </div>
            );
        }
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {items.map((e) => (
                    <button
                        key={e.id}
                        className="cal-chip"
                        onClick={() => goToNode(e.id)}
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 2,
                            textAlign: "left",
                            border: "1px solid var(--n-accent-soft-2)",
                            background: "var(--n-accent-soft)",
                            color: "var(--n-accent-text)",
                            borderRadius: 10,
                            padding: "8px 10px",
                            cursor: "pointer",
                            fontFamily: "inherit",
                        }}
                    >
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{e.title}</span>
                        <span style={{ fontSize: 10, color: "var(--n-dim)", textTransform: "capitalize" }}>
                            {e.type}
                        </span>
                    </button>
                ))}
            </div>
        );
    }

    return (
        <>
            <NodeResizer
                isVisible={selected}
                minWidth={300}
                minHeight={340}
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
                {/* Header: title (click to zoom out), prev / today / next, delete */}
                <div style={{ display: "flex", alignItems: "center", gap: 2, marginBottom: 8 }}>
                    <button
                        className="cal-btn"
                        onClick={zoomOut}
                        disabled={view === "year"}
                        title={view === "year" ? undefined : "Zoom out"}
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
                            cursor: view === "year" ? "default" : "pointer",
                        }}
                    >
                        {headerTitle()}
                    </button>
                    <button className="cal-btn" aria-label="Previous" onClick={() => shift(-1)} style={ghostButton}>
                        ‹
                    </button>
                    <button
                        className="cal-btn"
                        onClick={() => setCursor(new Date())}
                        style={{ ...ghostButton, fontSize: 11 }}
                    >
                        Today
                    </button>
                    <button className="cal-btn" aria-label="Next" onClick={() => shift(1)} style={ghostButton}>
                        ›
                    </button>
                    <button
                        className="cal-btn"
                        aria-label="Delete calendar"
                        onClick={removeNode}
                        style={{ ...ghostButton, fontSize: 11, color: "var(--n-faint)" }}
                    >
                        🗑
                    </button>
                </div>

                {/* View switcher */}
                <div
                    style={{
                        display: "flex",
                        gap: 2,
                        padding: 2,
                        marginBottom: 8,
                        background: "var(--n-hover)",
                        borderRadius: 8,
                    }}
                >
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
                            {v}
                        </button>
                    ))}
                </div>

                {/* Body: the key makes the fade replay whenever the view or date changes */}
                <div
                    ref={bodyRef}
                    key={`${view}-${toISO(cursor)}`}
                    className={`cal-fade nodrag${bodyOverflowing ? "nowheel" : ""}`}
                    style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflowY: "auto" }}
                >
                    {view === "year" && renderYear()}
                    {view === "month" && renderMonth()}
                    {view === "week" && renderWeek()}
                    {view === "day" && renderDay()}
                </div>
            </div>
        </>
    );
}