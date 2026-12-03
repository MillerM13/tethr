"use client";
import { useFlyTo } from "@/lib/useFlyTo";

// What a node shows when you zoom far out: its name in big type and one key fact.
// It's always rendered and simply fades in (see .tt-far in ui.css), so nothing
// remounts or jumps when you cross the zoom threshold.
export default function FarCard({
    id,
    title,
    detail,
    progress,
}: {
    id: string;
    title: string;
    detail?: string;
    progress?: number; // 0 to 1, shows a bar
}) {
    const flyTo = useFlyTo();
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
            <div className="tt-far-title">{title}</div>
            {detail && <div className="tt-far-detail">{detail}</div>}
            {progress !== undefined && (
                <div className="tt-far-bar">
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
            )}
        </div>
    );
}

// "Due Dec 14" for a YYYY-MM-DD date
export function dueText(iso?: string) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return `Due ${new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

export const joinParts = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");
