"use client";
import { CalendarPlus, Clock, X } from "lucide-react";
import { DatePicker, TimePicker } from "@/components/ui/pickers";
import { minutesToTime, timeToMinutes } from "@/lib/dates";

export type DuePatch = { dueDate?: string; dueTime?: string; dueEnd?: string };

// An optional due date, with an optional time (and end time, for things like a 7–9 meeting).
// Until you add one, it's just a small "Add due date" button, so checklists and notes without
// a deadline stay clean. Each part opens tethr's own picker, where you can click or type
// ("fri", "dec 12", "5pm"). The × removes everything.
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
    if (!value) {
        return (
            <span className="tt-date-row" style={{ marginBottom }}>
                <DatePicker
                    className="tt-due-chip tt-add-date"
                    icon={<CalendarPlus size="1.2em" />}
                    placeholder="Add due date"
                    ariaLabel="Due date"
                    onChange={(iso) => iso && onChange({ dueDate: iso })}
                />
            </span>
        );
    }

    return (
        <span className="tt-date-row" style={{ marginBottom }}>
            <DatePicker className="tt-due-chip" value={value} ariaLabel="Due date" onChange={(iso) => iso && onChange({ dueDate: iso })} />
            <TimePicker
                className={`tt-due-chip${time ? "" : " tt-date-more"}`}
                value={time}
                icon={time ? undefined : <Clock size="1.1em" />}
                placeholder="time"
                ariaLabel="Time"
                clearLabel="No time"
                // Moving the time keeps the same length if there's an end time
                onChange={(t) => {
                    if (!t) return onChange({ dueTime: undefined, dueEnd: undefined });
                    if (time && end) {
                        const newEnd = timeToMinutes(t) + timeToMinutes(end) - timeToMinutes(time);
                        return onChange({ dueTime: t, dueEnd: newEnd < 24 * 60 ? minutesToTime(newEnd) : undefined });
                    }
                    onChange({ dueTime: t });
                }}
            />
            {time && (
                <>
                    {end && <span className="tt-date-dash">–</span>}
                    <TimePicker
                        className={`tt-due-chip${end ? "" : " tt-date-more"}`}
                        value={end}
                        after={time}
                        icon={null}
                        placeholder="+ end"
                        ariaLabel="End time"
                        clearLabel="No end time"
                        onChange={(t) => onChange({ dueEnd: t })}
                    />
                </>
            )}
            <button
                className="nodrag tt-date-clear"
                onClick={() => onChange({ dueDate: undefined, dueTime: undefined, dueEnd: undefined })}
                aria-label="Remove due date"
                title="Remove due date"
            >
                <X size={10} />
            </button>
        </span>
    );
}
