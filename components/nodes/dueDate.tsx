"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarPlus, X } from "lucide-react";

// An optional due date. Until you add one, it's just a small "Add due date" button,
// so checklists and notes without a deadline stay clean. Clicking it opens the
// date picker; the × removes the date again.
export default function DueDateField({
    value,
    onChange,
    marginBottom = 6,
}: {
    value?: string;
    onChange: (value: string | undefined) => void;
    marginBottom?: number;
}) {
    const [adding, setAdding] = useState(false);
    const input = useRef<HTMLInputElement>(null);

    // Open the browser's date picker as soon as the field appears
    useEffect(() => {
        if (!adding || value) return;
        input.current?.focus();
        try {
            input.current?.showPicker();
        } catch {
            // Some browsers only allow the picker on a direct click; the field is focused either way
        }
    }, [adding, value]);

    if (!value && !adding) {
        return (
            <button className="nodrag tt-add-date" style={{ marginBottom }} onClick={() => setAdding(true)}>
                <CalendarPlus size={11} />
                Add due date
            </button>
        );
    }

    return (
        <span className="tt-date-row" style={{ marginBottom }}>
            <input
                ref={input}
                type="date"
                className="nodrag tt-date-input"
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value || undefined)}
                aria-label="Due date"
            />
            <button
                className="nodrag tt-date-clear"
                onClick={() => {
                    onChange(undefined);
                    setAdding(false);
                }}
                aria-label={value ? "Remove due date" : "Cancel"}
                title={value ? "Remove due date" : "Cancel"}
            >
                <X size={10} />
            </button>
        </span>
    );
}
