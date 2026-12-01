export const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Dates are stored as "YYYY-MM-DD" strings and always built in local time,
// which avoids the classis off-by-one-day timezone bug
export function toISO(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

export function fromISO(s: string): Date {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
}

export function isISODate(s: unknown): s is string {
    return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function formatDate(iso: string): string {
    return fromISO(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

export function addDays(d: Date, n: number): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function addMonths(d: Date, n: number): Date {
    const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay));
}

export function startOfWeek(d: Date): Date {
    return addDays(d, -d.getDay());
}

// 42 days (6 weeks) covering the month, starting on a sunday
export function monthGrid(d: Date): Date[] {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const start = startOfWeek(first);
    return Array.from({length: 42}, (_, i) => addDays(start, i));
}

// ---- Finding dates written inside text ----

const MONTH_PATTERN =
    "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthIndex = (name: string) => MONTH_KEYS.indexOf(name.slice(0, 3).toLowerCase());

export type FoundDate = { text: string; iso: string };

// Recognizes: 2026-12-04, 12/4, 12/4/26, Dec 4, December 4th, Dec 4, 2026, 4 Dec, 4th of December
// If no year is given, a date that already passed this year is assumed to mean next year.
export function findDatesInText(text: string, today: Date = new Date()): FoundDate[] {
    const found: FoundDate[] = [];
    const seen = new Set<string>();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    function add(matched: string, year: number | undefined, month: number, day: number) {
        let y = year;
        if (y === undefined) {
            y = startOfToday.getFullYear();
            if (new Date(y, month, day).getTime() < startOfToday.getTime()) y += 1;
        } else if (y < 100) {
            y += 2000;
        }
        const date = new Date(y, month, day);
        // reject impossible dates like Feb 31
        if (date.getFullYear() !== y || date.getMonth() !== month || date.getDate() !== day) return;
        const iso = toISO(date);
        if (seen.has(iso)) return;
        seen.add(iso);
        found.push({ text: matched, iso });
    }

    for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
        add(m[0], Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }
    for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, Number(m[1]) - 1, Number(m[2]));
    }
    const monthFirst = new RegExp(
        `\\b${MONTH_PATTERN}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
        "gi"
    );
    for (const m of text.matchAll(monthFirst)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, monthIndex(m[1]), Number(m[2]));
    }
    const dayFirst = new RegExp(
        `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_PATTERN}\\b\\.?(?:,?\\s+(\\d{4}))?\\b`,
        "gi"
    );
    for (const m of text.matchAll(dayFirst)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, monthIndex(m[2]), Number(m[1]));
    }
    return found;
}