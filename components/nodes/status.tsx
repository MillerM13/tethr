"use client";

export type Status = "todo" | "in-progress" | "done";

export const STATUSES: { value: Status; label: string; color: string }[] = [
    { value: "todo", label: "To do", color: "light-dark(#6b7280, #9ca3af)" },
    { value: "in-progress", label: "In progress", color: "light-dark(#d97706, #fbbf24)" },
    { value: "done", label: "Completed", color: "light-dark(#16a34a, #4ade80)" },
];

export function isStatus(v: unknown): v is Status {
    return v === "todo" || v === "in-progress" || v === "done";
}

// Older checklist items only have `done`, so fall back to that
export function itemStatus(item: { status?: unknown; done?: boolean }): Status {
    if (isStatus(item.status)) return item.status;
    return item.done ? "done" : "todo";
}

export function statusColor(s: Status) {
    return STATUSES.find((x) => x.value === s)!.color;
}

/** Three-button segmented control: To do / In progress / Completed */
export function StatusBar({
    value,
    onChange,
    compact = false,
}: {
    value: Status;
    onChange: (s: Status) => void;
    compact?: boolean;
}) {
    return (
        <div
            className="nodrag"
            role="radiogroup"
            aria-label="Status"
            style={{
                display: "flex",
                gap: 2,
                padding: 2,
                background: "var(--n-hover)",
                borderRadius: 6,
            }}
        >
            {STATUSES.map((s) => {
                const active = s.value === value;
                return (
                    <button
                        key={s.value}
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(s.value)}
                        style={{
                            flex: 1,
                            border: "none",
                            borderRadius: 4,
                            padding: compact ? "1px 4px" : "2px 6px",
                            fontSize: compact ? 8 : 9,
                            fontWeight: 500,
                            whiteSpace: "nowrap",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            background: active ? "var(--n-bg)" : "transparent",
                            color: active ? s.color : "var(--n-faint)",
                            boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                            transition: "background 120ms ease, color 120ms ease",
                        }}
                    >
                        {s.label}
                    </button>
                );
            })}
        </div>
    );
}
