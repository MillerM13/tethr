import type { Edge, Node } from "@xyflow/react";
import { MONTH_NAMES, addDays, toISO } from "./dates";

const MONTHS = MONTH_NAMES.map((m) => m.slice(0, 3));
import type { CanvasData } from "./store";

// Ready-made canvases. Each one is built fresh when you pick it, so every node
// gets new ids and due dates are counted from today (a template never goes stale).

export type Template = {
    id: string;
    name: string;
    emoji: string;
    description: string;
    build: () => CanvasData;
};

const SIZE = {
    checklist: { width: 250, height: 250 },
    note: { width: 250, height: 250 },
    calendar: { width: 360, height: 400 },
    kanban: { width: 560, height: 380 },
    sticky: { width: 200, height: 120 },
};

type Kind = keyof typeof SIZE;
type Status = "todo" | "in-progress" | "done";

const newId = () => crypto.randomUUID();
const due = (days: number) => toISO(addDays(new Date(), days));
const item = (text: string, status: Status = "todo") => ({ id: newId(), text, status, done: status === "done" });

// A tiny builder so each template reads like a list of what's on the canvas
function canvas() {
    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const add = (
        type: Kind,
        x: number,
        y: number,
        data: Record<string, unknown> = {},
        size?: { width: number; height: number },
        color?: string // one of the node colors from the right-click menu, as "light-dark(...)"
    ) => {
        const id = newId();
        const style: Record<string, unknown> = { ...(size ?? SIZE[type]) };
        if (color) style["--n-accent"] = color;
        nodes.push({ id, type, position: { x, y }, data, style, zIndex: nodes.length + 1 });
        return id;
    };
    // Checklists and notes link into a board on its facing side
    const link = (itemId: string, boardId: string) => {
        const from = nodes.find((n) => n.id === itemId)!;
        const to = nodes.find((n) => n.id === boardId)!;
        const leftOfBoard = from.position.x < to.position.x;
        edges.push({
            id: `e-${itemId}-${boardId}`,
            source: itemId,
            target: boardId,
            sourceHandle: leftOfBoard ? "r" : "l",
            targetHandle: leftOfBoard ? "l" : "r",
        });
    };
    return { add, link, done: (): CanvasData => ({ nodes, edges }) };
}

export const TEMPLATES: Template[] = [
    {
        id: "present",
        name: "Present tethr",
        emoji: "🎤",
        description: "A ready-made walkthrough of the app with the slide order already set. Press P to present it.",
        // Three tidy rows. Reading order is the slide order, so the overview reads like the talk.
        build: () => {
            const c = canvas();
            // Row 1: the intro
            c.add("note", 0, 0, {
                title: "Welcome to tethr",
                text: "One canvas for checklists, notes, calendars and boards.\nSimple when you need a quick list, powerful when you need a whole project.",
                presentOrder: 0,
            }, { width: 440, height: 260 });
            c.add("note", 480, 0, {
                title: "Today's agenda",
                text: "1. What tethr is\n2. Live demo\n3. How it's built\n4. What's next",
                dueDate: due(1),
                presentOrder: 1,
            }, { width: 420, height: 260 });
            c.add("checklist", 940, 0, {
                title: "What you can do",
                items: [item("Drop nodes anywhere"), item("Link them to a board"), item("Zoom out for the big picture"), item("Present right from the canvas")],
                presentOrder: 2,
            }, { width: 460, height: 260 });
            // Row 2: the demo
            const build = c.add("checklist", 0, 300, {
                title: "Building tethr",
                description: "Our progress this semester",
                items: [
                    item("Canvas and nodes", "done"),
                    item("Accounts and cloud saving", "done"),
                    item("Polish and presentation mode", "in-progress"),
                    item("AI and live collaboration"),
                ],
                presentOrder: 3,
            }, { width: 360, height: 380 });
            const board = c.add("kanban", 400, 300, { title: "Project board", presentOrder: 4 }, { width: 620, height: 380 });
            c.link(build, board);
            c.add("calendar", 1060, 300, { presentOrder: 5 }, { width: 340, height: 380 });
            // Row 3: the wrap-up
            c.add("note", 0, 720, {
                title: "How it's built",
                text: "Next.js + React for the app\nReact Flow for the canvas\nSupabase for accounts, saving and security\nVercel for hosting",
                presentOrder: 6,
            }, { width: 440, height: 240 });
            c.add("note", 480, 720, {
                title: "What's next",
                text: "Canvases inside canvases\nFrames to group nodes\nVersion history\nAI that builds canvases for you",
                dueDate: due(9),
                presentOrder: 7,
            }, { width: 420, height: 240 });
            // A sticky on the last slide shows up with it when presenting
            c.add("sticky", 916, 720, { text: "Questions? Ask us anything!" }, { width: 200, height: 120 });
            return c.done();
        },
    },
    {
        id: "tour",
        name: "Tour of tethr",
        emoji: "👋",
        description: "A hands-on tutorial: every kind of node explains itself and is ready to try. Press P to walk through it.",
        // Each node is a stop on the tour (in reading order); the quick notes ride along with their node
        build: () => {
            const c = canvas();
            const soon = addDays(new Date(), 7);
            const soonText = `${MONTHS[soon.getMonth()]} ${soon.getDate()} at 3pm`;
            c.add("note", 0, 0, {
                title: "Welcome to tethr 👋",
                text: "This canvas is a quick tour, and everything on it is real, so try things as you go.\n\nPress → (or Space) for the next stop, ← to go back, Esc to leave the tour.",
                presentOrder: 0,
            }, { width: 380, height: 300 });
            const list = c.add("checklist", 420, 0, {
                title: "Checklist",
                description: "For to-dos. Try these:",
                items: [
                    item("Check this one off", "done"),
                    item("Type in the box below and press Enter to add an item"),
                    item("Add a due date (and a time) above the list"),
                    item("Drag it around from anywhere on the node", "in-progress"),
                ],
                presentOrder: 1,
            }, { width: 380, height: 300 });
            c.add("note", 840, 0, {
                title: "Note",
                text: `For anything longer: ideas, meeting notes, plans.\n\nWrite a date and tethr notices it. Like this one: ${soonText}. Click the button above to put it on the calendar.`,
                presentOrder: 2,
            }, { width: 380, height: 300 });

            const board = c.add("kanban", 0, 360, { title: "Kanban board", presentOrder: 3 }, { width: 600, height: 380 });
            c.link(list, board);
            c.add("sticky", 620, 360, {
                text: "Quick notes\nPress S to drop one next to whatever you're working on. Click its tag to pin it to a node.",
                presentOrder: 4,
            }, { width: 220, height: 150 });
            c.add("sticky", 620, 530, {
                text: "This board shows the checklist it's linked to. Drag a card to another column and the checklist updates too.",
            }, { width: 220, height: 150 });
            c.add("calendar", 880, 360, { presentOrder: 5 }, { width: 360, height: 380 });
            c.add("sticky", 880, 760, {
                text: "Everything with a due date shows up here. Click + (or a time in Day view) to add an event.",
            }, { width: 360, height: 100 });

            c.add("note", 0, 900, {
                title: "Handy shortcuts",
                text: "N note · C checklist · S quick note\nCtrl+K search everything\nShift+T tidy up · Shift+1 fit everything\nCtrl+Z undo · P present\nZoom out to see summary cards; double-click one to fly back in.",
                presentOrder: 6,
            }, { width: 600, height: 240 });
            c.add("note", 640, 900, {
                title: "You're ready",
                text: "Keep this canvas as a reference or delete it. Make your own from the canvas menu at the top, start blank, or pick a template.",
                presentOrder: 7,
            }, { width: 600, height: 240 });
            return c.done();
        },
    },
    {
        id: "how-built",
        name: "How tethr is built",
        emoji: "🛠️",
        description: "Twelve plain-English slides on how tethr works under the hood. Press P to present.",
        // A 4 x 3 grid that reads like a slide deck; each color is one part of the story
        build: () => {
            const c = canvas();
            const slides: [string, string][] = [
                // The big picture
                ["How tethr is built", "A look under the hood: the tools we used, how one list of data runs the whole canvas, how your work is saved and kept private, and how we built it as a team."],
                ["The tools", "Next.js + React, in TypeScript: the app and its screens\nReact Flow: panning, zooming, dragging and links\nSupabase: accounts and the database\nVercel: hosting (every push to main updates the live site)"],
                // The data behind it
                ["One list runs everything", "A canvas is two lists: nodes and links.\nEach node has an id, a type, a position and its own data (a checklist's items, a note's text).\nReact Flow draws the lists. Change the data and React redraws the screen."],
                ["Every node is a component", "Checklist, note, calendar, board, timer and quick note are each their own React component.\nA node shows its data, and when you type, tick or drag, it updates that data."],
                // Features that share data
                ["Links and boards", "A link joins a checklist or note to a board.\nThe board keeps no copy: it shows the items of whatever is linked to it.\nMove a card and the item changes on the checklist itself. One source of truth."],
                ["The calendar", "The calendar gathers every due date on the canvas, plus events added on it, and lays them out by day, week, month or what's next.\nA date typed in a note, like \"Dec 10 at 4pm\", becomes a one-click suggestion."],
                // Saving and privacy
                ["Saving your work", "A moment after you stop, the canvas is saved as JSON.\nGuests: saved in this browser.\nSigned in: saved to Supabase, one row per canvas, so it follows you to any device."],
                ["Keeping it private", "The database checks every request against who's signed in (Row Level Security).\nYou can only ever see or change your own canvases, even if someone tampers with the app in their browser."],
                // Presenting and speed
                ["Presenting", "Each node remembers its slide number.\nPresent flies the camera from node to node and dims the rest.\nIt's still the live app, so items can be ticked off mid-talk."],
                ["Staying fast", "Boards and calendars only redraw when something they show changes, not on every drag or keystroke.\nZoomed far out, each node swaps to a simple summary card."],
                // The team
                ["How we worked", "Each feature on its own branch\n→ a Vercel preview link to test it\n→ merged into features for the team\n→ merged into main, the live site"],
                ["See it live", "Settings → Canvas → Developer mode shows it happening: how many nodes and links, every save (where, how big, how fast), and the selected node's actual data."],
            ];
            // One color per part of the story (two slides each)
            const colors = ["#4f46e5,#818cf8", "#0284c7,#38bdf8", "#059669,#34d399", "#d97706,#fbbf24", "#e11d48,#fb7185", "#7c3aed,#a78bfa"];
            slides.forEach(([title, text], i) => {
                const [light, dark] = colors[Math.floor(i / 2)].split(",");
                c.add("note", (i % 4) * 440, Math.floor(i / 4) * 290, { title, text, presentOrder: i }, { width: 410, height: 260 }, `light-dark(${light}, ${dark})`);
            });
            return c.done();
        },
    },
    {
        id: "finals",
        name: "Finals week",
        emoji: "📚",
        description: "Study plan and essay checklists linked to a board, plus a calendar and exam times.",
        build: () => {
            const c = canvas();
            const study = c.add("checklist", 0, 0, {
                title: "Study plan",
                items: [item("Review chapters 8–10"), item("Make flashcards"), item("Take a practice exam")],
                dueDate: due(3),
            });
            const essay = c.add("checklist", 0, 290, {
                title: "Essay",
                items: [item("Outline", "done"), item("First draft", "in-progress"), item("Edit and submit")],
                dueDate: due(5),
            });
            const board = c.add("kanban", 300, 0, { title: "Finals board" });
            c.link(study, board);
            c.link(essay, board);
            c.add("note", 300, 420, { title: "Exam times", text: "Biology: 9am, room 204\nHistory: 1pm, main hall", dueDate: due(2), dueTime: "09:00", dueEnd: "11:00" }, { width: 260, height: 160 });
            c.add("calendar", 900, 0);
            return c.done();
        },
    },
    {
        id: "group",
        name: "Group project",
        emoji: "👥",
        description: "Research, build, and present checklists all feeding one board, with meeting notes and a calendar.",
        build: () => {
            const c = canvas();
            const lists = [
                c.add("checklist", 0, 0, { title: "Research", items: [item("Pick a topic", "done"), item("Find 5 sources")], dueDate: due(2) }),
                c.add("checklist", 0, 290, { title: "Build", items: [item("Split up the work"), item("First version")], dueDate: due(6) }),
                c.add("checklist", 0, 580, { title: "Present", items: [item("Make slides"), item("Practice run")], dueDate: due(9) }),
            ];
            const board = c.add("kanban", 300, 170, { title: "Project board" });
            lists.forEach((l) => c.link(l, board));
            c.add("note", 900, 0, { title: "Meeting notes", text: "Who's doing what:\n- \n- \n- " });
            c.add("note", 900, 290, { title: "Ideas", text: "" }, { width: 250, height: 200 });
            c.add("sticky", 300, 566, { text: "Ask the professor about the rubric" }, { width: 220, height: 120 });
            c.add("calendar", 1180, 0);
            return c.done();
        },
    },
    {
        id: "week",
        name: "Weekly planner",
        emoji: "🗓️",
        description: "A checklist for each weekday, a goals note, and a calendar.",
        build: () => {
            const c = canvas();
            const start = addDays(new Date(), (8 - new Date().getDay()) % 7 || 7); // next Monday
            ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].forEach((day, i) =>
                c.add("checklist", i * 280, 0, { title: day, dueDate: toISO(addDays(start, i)) })
            );
            c.add("note", 0, 290, { title: "This week's goals", text: "1. \n2. \n3. " }, { width: 530, height: 220 });
            c.add("calendar", 560, 290);
            return c.done();
        },
    },
];
