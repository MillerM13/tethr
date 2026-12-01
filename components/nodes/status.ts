export type Status = "todo" | "doing" | "done";

export const STATUSES: { id: Status; label: string; color: string; bg: string }[] = [
    { id: "todo", label: "To Do", color: "#4b5563", bg: "#e5e7eb" },
    { id: "doing", label: "In Progress", color: "#b45309", bg: "#fef3c7" },
    { id: "done", label: "Completed", color: "#047857", bg: "#d1fae5" },
];

export function statusInfo(s: Status) {
    return STATUSES.find((x) => x.id === s) ?? STATUSES[0];
}

export function nextStatus(s: Status): Status {
    const i = STATUSES.findIndex((x) => x.id === s);
    return STATUSES[(i + 1) % STATUSES.length].id;
}

// Checklist items saved before statuses existed only have `done`
export function itemStatus(item: { done: boolean; status?: Status }): Status {
    return item.status ?? (item.done ? "done" : "todo");
}