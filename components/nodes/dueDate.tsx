"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Clock, X } from "lucide-react";

export type DuePatch = { dueDate?: string; dueTime?: string; dueEnd?: string };

// Opens the browser's own picker for a date or time field, where allowed
function openPicker(el: HTMLInputElement | null) {
    el?.focus();
    try {
        el?.showPicker();
    } catch {
        // Some browsers only allow the picker on a direct click; the field is focused either way
    }
}

// An optional due date, with an optional time (and end time, for things like a 7–9 meeting).
// Until you add one, it's just a small "Add due date" button, so checklists and notes without
// a deadline stay clean. Once there's a date, "+ time" adds a time, then "+ end" an end time.
// The × removes everything.
export default function DueDateField({
    value,
    time,
    end,
    onChange,
    marginBottom = 6,
}: {
    value?: string;
    time?: string;
    end?: string;
    onChange: (patch: DuePatch) => void;
    marginBottom?: number;
}) {
    const [adding, setAdding] = useState<"date" | "time" | "end" | null>(null);
    const dateInput = useRef<HTMLInputElement>(null);
    const timeInput = useRef<HTMLInputElement>(null);
    const endInput = useRef<HTMLInputElement>(null);

    // Open the right picker as soon as its field appears
    useEffect(() => {
        if (adding === "date" && !value) openPicker(dateInput.current);
        if (adding === "time" && !time) openPicker(timeInput.current);
        if (adding === "end" && !end) openPicker(endInput.current);
    }, [adding, value, time, end]);

    if (!value && adding !== "date") {
        return (
            <button className="nodrag tt-add-date" style={{ marginBottom }} onClick={() => setAdding("date")}>
                <CalendarPlus size={11} />
                Add due date
            </button>
        );
    }

    const showTime = !!time || adding === "time" || adding === "end";
    const showEnd = !!end || adding === "end";

    return (
        <span className="tt-date-row" style={{ marginBottom }}>
            <input
                ref={dateInput}
                type="date"
                className="nodrag tt-date-input"
                value={value ?? ""}
                onChange={(e) => onChange({ dueDate: e.target.value || undefined })}
                aria-label="Due date"
            />
            {value && !showTime && (
                <button className="nodrag tt-date-more" onClick={() => setAdding("time")} title="Add a time">
                    <Clock size={10} /> time
                </button>
            )}
            {value && showTime && (
                <input
                    ref={timeInput}
                    type="time"
                    className="nodrag tt-date-input tt-time-input"
                    value={time ?? ""}
                    onChange={(e) => onChange({ dueTime: e.target.value || undefined, ...(e.target.value ? {} : { dueEnd: undefined }) })}
                    aria-label="Time"
                />
            )}
            {value && time && !showEnd && (
                <button className="nodrag tt-date-more" onClick={() => setAdding("end")} title="Add an end time">
                    + end
                </button>
            )}
            {value && time && showEnd && (
                <>
                    <span className="tt-date-dash">–</span>
                    <input
                        ref={endInput}
                        type="time"
                        className="nodrag tt-date-input tt-time-input"
                        value={end ?? ""}
                        min={time}
                        onChange={(e) => onChange({ dueEnd: e.target.value && e.target.value > time ? e.target.value : undefined })}
                        aria-label="End time"
                    />
                </>
            )}
            <button
                className="nodrag tt-date-clear"
                onClick={() => {
                    onChange({ dueDate: undefined, dueTime: undefined, dueEnd: undefined });
                    setAdding(null);
                }}
                aria-label={value ? "Remove due date" : "Cancel"}
                title={value ? "Remove due date" : "Cancel"}
            >
                <X size={10} />
            </button>
        </span>
    );
}
