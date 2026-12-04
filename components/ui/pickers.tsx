"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import {
    MONTH_NAMES,
    addDays,
    addMonths,
    formatDateShort,
    formatDuration,
    formatTime,
    fromISO,
    minutesToTime,
    monthGrid,
    parseDateInput,
    parseTimeInput,
    timeToMinutes,
    toISO,
} from "@/lib/dates";

// Date and time pickers that match tethr, instead of the browser's own.
// Each is a small button; clicking it opens a popover (drawn on top of everything,
// at a readable size however far the canvas is zoomed) where you can click or type.

// ---------- Popover ----------

type Place = { left: number; top: number; up: boolean };

// Keeps the popover next to its button, even while the canvas moves underneath
function usePlacement(anchor: RefObject<HTMLElement | null>, pop: RefObject<HTMLElement | null>, open: boolean) {
    const [place, setPlace] = useState<Place | null>(null);
    useEffect(() => {
        if (!open) return;
        let frame = 0;
        const tick = () => {
            const a = anchor.current?.getBoundingClientRect();
            const p = pop.current;
            if (a && p) {
                const w = p.offsetWidth;
                const h = p.offsetHeight;
                const up = a.bottom + 6 + h > window.innerHeight - 8 && a.top - 6 - h > 8;
                const left = Math.max(8, Math.min(window.innerWidth - w - 8, a.left));
                const top = up ? a.top - 6 - h : Math.min(a.bottom + 6, window.innerHeight - h - 8);
                setPlace((prev) => (prev && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.top - top) < 0.5 && prev.up === up ? prev : { left, top, up }));
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [anchor, pop, open]);
    return open ? place : null;
}

function Popover({
    anchor,
    onClose,
    label,
    children,
}: {
    anchor: RefObject<HTMLElement | null>;
    onClose: () => void;
    label: string;
    children: ReactNode;
}) {
    const pop = useRef<HTMLDivElement>(null);
    const place = usePlacement(anchor, pop, true);

    // Clicking anywhere else closes it
    useEffect(() => {
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (pop.current?.contains(t) || anchor.current?.contains(t)) return;
            onClose();
        };
        window.addEventListener("pointerdown", onDown, true);
        return () => window.removeEventListener("pointerdown", onDown, true);
    }, [anchor, onClose]);

    return createPortal(
        <div
            ref={pop}
            className={`tt-pick-pop${place?.up ? " up" : ""}`}
            role="dialog"
            aria-label={label}
            style={place ? { left: place.left, top: place.top } : { left: -9999, top: -9999 }}
            // Keys and clicks in here belong to the picker, not to the node or canvas behind it
            onKeyDown={(e) => {
                if (e.key === "Escape") {
                    e.preventDefault();
                    onClose();
                }
                e.stopPropagation();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
        >
            {children}
        </div>,
        document.body
    );
}

// ---------- Date picker ----------

export function DatePicker({
    value,
    onChange,
    placeholder,
    icon,
    className = "",
    ariaLabel = "Date",
    allowClear = false,
    tone = true,
}: {
    value?: string;
    onChange: (iso: string | undefined) => void;
    placeholder?: ReactNode;
    icon?: ReactNode;
    className?: string;
    ariaLabel?: string;
    allowClear?: boolean;
    tone?: boolean; // tint overdue / today / tomorrow
}) {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    const today = toISO(new Date());
    const toneClass = tone && value ? (value < today ? " overdue" : value <= toISO(addDays(new Date(), 1)) ? " soon" : "") : "";
    return (
        <>
            <button
                ref={button}
                type="button"
                className={`nodrag tt-pick${value ? "" : " empty"}${toneClass}${open ? " open" : ""} ${className}`}
                onClick={() => setOpen((o) => !o)}
                aria-label={value ? `${ariaLabel}: ${formatDateShort(value)}` : typeof placeholder === "string" ? placeholder : ariaLabel}
                aria-haspopup="dialog"
                aria-expanded={open}
            >
                {icon ?? <CalendarDays size="1.15em" />}
                <span>{value ? formatDateShort(value) : placeholder ?? "Pick a date"}</span>
            </button>
            {open && (
                <Popover anchor={button} onClose={() => setOpen(false)} label={ariaLabel}>
                    <DateGrid
                        value={value}
                        allowClear={allowClear}
                        onPick={(iso) => {
                            onChange(iso);
                            setOpen(false);
                            button.current?.focus();
                        }}
                    />
                </Popover>
            )}
        </>
    );
}

function DateGrid({ value, onPick, allowClear }: { value?: string; onPick: (iso: string | undefined) => void; allowClear: boolean }) {
    const todayISO = toISO(new Date());
    const [month, setMonth] = useState(() => fromISO(value ?? todayISO));
    const [focusISO, setFocusISO] = useState(value ?? todayISO);
    const [typed, setTyped] = useState("");
    const grid = useRef<HTMLDivElement>(null);
    const days = useMemo(() => monthGrid(month), [month]);
    const guess = typed ? parseDateInput(typed) : null;

    // Arrow keys in the grid move the focused day (and the month along with it)
    function moveFocus(iso: string) {
        setFocusISO(iso);
        const d = fromISO(iso);
        if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) setMonth(d);
        // Focus right away when the day is already showing; after a month change, once it's drawn
        const find = () => grid.current?.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`);
        const now = find();
        if (now) now.focus();
        else requestAnimationFrame(() => find()?.focus());
    }
    function onGridKey(e: KeyboardEvent) {
        const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (step[e.key] !== undefined) {
            e.preventDefault();
            moveFocus(toISO(addDays(fromISO(focusISO), step[e.key])));
        } else if (e.key === "PageUp" || e.key === "PageDown") {
            e.preventDefault();
            moveFocus(toISO(addMonths(fromISO(focusISO), e.key === "PageUp" ? -1 : 1)));
        }
    }
    const quick: [string, string][] = [
        ["Today", todayISO],
        ["Tomorrow", toISO(addDays(new Date(), 1))],
        ["Next week", parseDateInput("next week") ?? todayISO],
    ];

    return (
        <div className="tt-pick-date">
            <div className="tt-pick-type">
                <input
                    autoFocus
                    value={typed}
                    placeholder="Type a date, like fri or dec 12"
                    aria-label="Type a date"
                    onChange={(e) => {
                        setTyped(e.target.value);
                        const iso = parseDateInput(e.target.value);
                        if (iso) {
                            setFocusISO(iso);
                            setMonth(fromISO(iso));
                        }
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && guess) {
                            e.preventDefault();
                            onPick(guess);
                        } else if (e.key === "ArrowDown") {
                            e.preventDefault();
                            moveFocus(focusISO);
                        }
                    }}
                />
                {typed && <span className={`tt-pick-guess${guess ? "" : " none"}`}>{guess ? `↵ ${formatDateShort(guess)}` : "?"}</span>}
            </div>
            <div className="tt-pick-head">
                <span>
                    {MONTH_NAMES[month.getMonth()]} <span className="tt-pick-year">{month.getFullYear()}</span>
                </span>
                <button type="button" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month">
                    <ChevronLeft size={16} />
                </button>
                <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">
                    <ChevronRight size={16} />
                </button>
            </div>
            <div className="tt-pick-grid" ref={grid} onKeyDown={onGridKey} role="grid">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                    <span key={i} className="tt-pick-wd" aria-hidden>
                        {d}
                    </span>
                ))}
                {days.map((d) => {
                    const iso = toISO(d);
                    const cls = [
                        "tt-pick-day",
                        d.getMonth() !== month.getMonth() && "out",
                        iso < todayISO && "past",
                        iso === todayISO && "today",
                        iso === value && "on",
                        iso === focusISO && iso !== value && typed && guess === iso && "guess",
                    ]
                        .filter(Boolean)
                        .join(" ");
                    return (
                        <button
                            key={iso}
                            type="button"
                            data-iso={iso}
                            className={cls}
                            tabIndex={iso === focusISO ? 0 : -1}
                            aria-label={fromISO(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                            aria-pressed={iso === value}
                            onClick={() => onPick(iso)}
                        >
                            {d.getDate()}
                        </button>
                    );
                })}
            </div>
            <div className="tt-pick-quick">
                {quick.map(([label, iso]) => (
                    <button key={label} type="button" className={iso === value ? "on" : ""} onClick={() => onPick(iso)}>
                        {label}
                    </button>
                ))}
                {allowClear && value && (
                    <button type="button" className="clear" onClick={() => onPick(undefined)}>
                        Clear
                    </button>
                )}
            </div>
        </div>
    );
}

// ---------- Time picker ----------

export function TimePicker({
    value,
    onChange,
    after,
    placeholder,
    icon,
    className = "",
    ariaLabel = "Time",
    clearLabel,
}: {
    value?: string;
    onChange: (time: string | undefined) => void;
    after?: string; // an end time: only times after this one, with how long it lasts
    placeholder?: ReactNode;
    icon?: ReactNode;
    className?: string;
    ariaLabel?: string;
    clearLabel?: string; // shows a button that clears the time ("No time", "All day")
}) {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    return (
        <>
            <button
                ref={button}
                type="button"
                className={`nodrag tt-pick${value ? "" : " empty"}${open ? " open" : ""} ${className}`}
                onClick={() => setOpen((o) => !o)}
                aria-label={value ? `${ariaLabel}: ${formatTime(value)}` : ariaLabel}
                aria-haspopup="dialog"
                aria-expanded={open}
            >
                {icon === undefined ? <Clock size="1.1em" /> : icon}
                <span>{value ? formatTime(value) : placeholder ?? "Add time"}</span>
            </button>
            {open && (
                <Popover anchor={button} onClose={() => setOpen(false)} label={ariaLabel}>
                    <TimeList
                        value={value}
                        after={after}
                        clearLabel={clearLabel}
                        onPick={(t) => {
                            onChange(t);
                            setOpen(false);
                            button.current?.focus();
                        }}
                    />
                </Popover>
            )}
        </>
    );
}

const SLOT = 30; // minutes between suggestions

function TimeList({
    value,
    after,
    clearLabel,
    onPick,
}: {
    value?: string;
    after?: string;
    clearLabel?: string;
    onPick: (t: string | undefined) => void;
}) {
    const afterMin = after ? timeToMinutes(after) : -1;
    const slots = useMemo(() => {
        const out: string[] = [];
        const first = after ? Math.ceil((afterMin + 1) / 15) * 15 : 0;
        // End times: every 15 minutes for the first hour, then every half hour
        for (let m = first; m < 24 * 60; m += after && m - afterMin < 60 ? 15 : SLOT) out.push(minutesToTime(m));
        return out;
    }, [after, afterMin]);
    const [typed, setTyped] = useState("");
    const parsed = typed ? parseTimeInput(typed) : null;
    const tooEarly = !!parsed && afterMin >= 0 && timeToMinutes(parsed) <= afterMin;
    const guess = tooEarly ? null : parsed;

    // Which row is highlighted: the current value, else a sensible default
    const start = useMemo(() => {
        if (value && slots.includes(value)) return slots.indexOf(value);
        if (after) return Math.min(slots.length - 1, slots.findIndex((s) => timeToMinutes(s) - afterMin >= 60));
        const now = new Date();
        const nine = slots.indexOf("09:00");
        const nextHalf = slots.findIndex((s) => timeToMinutes(s) > now.getHours() * 60 + now.getMinutes());
        return now.getHours() >= 8 && now.getHours() < 21 && nextHalf >= 0 ? nextHalf : nine;
    }, [value, slots, after, afterMin]);
    const [active, setActive] = useState(start);
    const list = useRef<HTMLDivElement>(null);

    // Scroll the highlighted row into view (centered when the list first opens)
    const first = useRef(true);
    useEffect(() => {
        const row = list.current?.children[active] as HTMLElement | undefined;
        if (!row || !list.current) return;
        if (first.current) {
            list.current.scrollTop = row.offsetTop - list.current.clientHeight / 2 + row.offsetHeight / 2;
            first.current = false;
        } else row.scrollIntoView({ block: "nearest" });
    }, [active]);

    return (
        <div className="tt-pick-time">
            <div className="tt-pick-type">
                <input
                    autoFocus
                    value={typed}
                    placeholder={after ? "Type a time, like 7pm" : "Type a time, like 5pm"}
                    aria-label="Type a time"
                    onChange={(e) => {
                        setTyped(e.target.value);
                        const t = parseTimeInput(e.target.value);
                        if (t) {
                            // Jump the list to the nearest suggestion
                            const i = slots.findIndex((s) => s >= t);
                            if (i >= 0) setActive(i);
                        }
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                            e.preventDefault();
                            setTyped("");
                            setActive((a) => Math.max(0, Math.min(slots.length - 1, a + (e.key === "ArrowDown" ? 1 : -1))));
                        } else if (e.key === "Enter") {
                            e.preventDefault();
                            if (typed && guess) onPick(guess);
                            else if (!typed && slots[active]) onPick(slots[active]);
                        }
                    }}
                />
                {typed && (
                    <span className={`tt-pick-guess${guess ? "" : " none"}`}>
                        {guess ? `↵ ${formatTime(guess)}` : tooEarly ? `after ${formatTime(after!)}` : "?"}
                    </span>
                )}
            </div>
            <div className="tt-pick-slots" ref={list} role="listbox" aria-label="Times">
                {slots.map((t, i) => (
                    <button
                        key={t}
                        type="button"
                        role="option"
                        aria-selected={t === value}
                        className={`tt-pick-slot${t === value ? " on" : ""}${i === active ? " active" : ""}`}
                        onMouseEnter={() => setActive(i)}
                        onClick={() => onPick(t)}
                    >
                        <span>{formatTime(t)}</span>
                        {after && <span className="tt-pick-len">{formatDuration(timeToMinutes(t) - afterMin)}</span>}
                    </button>
                ))}
            </div>
            {clearLabel && value && (
                <div className="tt-pick-quick">
                    <button type="button" className="clear" onClick={() => onPick(undefined)}>
                        {clearLabel}
                    </button>
                </div>
            )}
        </div>
    );
}
