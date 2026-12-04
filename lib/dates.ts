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

// ---------- Times ("HH:MM", 24-hour, the same format as <input type="time">) ----------

export function isTime(s: unknown): s is string {
    return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

// "17:00" -> 1020 (minutes after midnight)
export function timeToMinutes(t: string): number {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
}

export function minutesToTime(min: number): string {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
    return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

// "17:00" -> "5:00 PM"
export function formatTime(t: string): string {
    const min = timeToMinutes(t);
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// "5:00 PM", or "7:00 – 9:00 AM" / "11:00 AM – 1:00 PM" for a range
export function formatTimeRange(start: string, end?: string): string {
    if (!end) return formatTime(start);
    const a = formatTime(start);
    const b = formatTime(end);
    return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`;
}

export type FoundDate = { text: string; iso: string; time?: string; end?: string; at?: number };

// A time written right after a date: "at 5pm", "5:30 PM", "@ 9am", "from 7 to 9am", "7-9:30pm".
// It only counts as a time if it has am/pm or a colon, so "Dec 5 2026" never turns into 8:26.
const TIME_AFTER = /^,?\s*(?:at|@|from)?\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?:\s*(?:-|–|to|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?)?/i;

function to24(h: number, m: number, meridiem?: string): string | undefined {
    if (m > 59) return undefined;
    if (meridiem) {
        if (h < 1 || h > 12) return undefined;
        const pm = meridiem[0].toLowerCase() === "p";
        h = (h % 12) + (pm ? 12 : 0);
    } else if (h > 23) return undefined;
    return minutesToTime(h * 60 + m);
}

function timeAfter(rest: string): { time: string; end?: string; length: number } | null {
    const m = TIME_AFTER.exec(rest);
    if (!m) return null;
    const [, h1, m1, ap1, h2, m2, ap2] = m;
    // "7-9am": the am/pm on the end time applies to the start too
    const startMeridiem = ap1 ?? ap2;
    if (!startMeridiem && m1 === undefined) return null;
    const time = to24(Number(h1), Number(m1 ?? 0), startMeridiem);
    if (!time) return null;
    let end: string | undefined;
    if (h2 !== undefined && (ap2 || m2 !== undefined || startMeridiem)) {
        end = to24(Number(h2), Number(m2 ?? 0), ap2 ?? ap1);
        // "11 to 1pm" style ranges that cross noon: if the end lands before the start, try the other half of the day
        if (end && timeToMinutes(end) <= timeToMinutes(time) && !ap1 && ap2) {
            const alt = to24(Number(h1), Number(m1 ?? 0), ap2[0].toLowerCase() === "p" ? "am" : "pm");
            if (alt && timeToMinutes(alt) < timeToMinutes(end)) return { time: alt, end, length: m[0].length };
        }
        if (end && timeToMinutes(end) <= timeToMinutes(time)) end = undefined;
    }
    return { time, end, length: m[0].length };
}

// Recognizes: 2026-12-04, 12/4, 12/4/26, Dec 4, December 4th, Dec 4, 2026, 4 Dec, 4th of December,
// each optionally followed by a time ("at 5pm", "7-9am", "from 7:00 to 9:00 am")
// If no year is given, a date that already passed this year is assumed to mean next year.
export function findDatesInText(text: string, today: Date = new Date()): FoundDate[] {
    const found: FoundDate[] = [];
    const seen = new Set<string>();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    function add(matched: string, year: number | undefined, month: number, day: number, after = "", at = 0) {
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
        const t = timeAfter(after);
        const key = `${iso} ${t?.time ?? ""}`;
        if (seen.has(key)) return;
        seen.add(key);
        found.push(t ? { text: matched + after.slice(0, t.length), iso, time: t.time, end: t.end, at } : { text: matched, iso, at });
    }
    const rest = (m: RegExpMatchArray) => text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 40);

    for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
        add(m[0], Number(m[1]), Number(m[2]) - 1, Number(m[3]), rest(m), m.index);
    }
    for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, Number(m[1]) - 1, Number(m[2]), rest(m), m.index);
    }
    const monthFirst = new RegExp(
        `\\b${MONTH_PATTERN}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
        "gi"
    );
    for (const m of text.matchAll(monthFirst)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, monthIndex(m[1]), Number(m[2]), rest(m), m.index);
    }
    const dayFirst = new RegExp(
        `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_PATTERN}\\b\\.?(?:,?\\s+(\\d{4}))?\\b`,
        "gi"
    );
    for (const m of text.matchAll(dayFirst)) {
        add(m[0], m[3] ? Number(m[3]) : undefined, monthIndex(m[2]), Number(m[1]), rest(m), m.index);
    }
    // In the order they appear in the text
    return found.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
}