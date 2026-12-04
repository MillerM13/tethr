"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useReactFlow } from "@xyflow/react";
import {
    Check,
    CornerDownLeft,
    ListOrdered,
    Lock,
    Play,
    Redo2,
    Undo2,
    LayoutGrid,
    Map as MapIcon,
    Maximize,
    Monitor,
    Moon,
    Plus,
    LayoutTemplate,
    Search,
    Settings as SettingsIcon,
    Sparkles,
    Compass,
    Sun,
} from "lucide-react";
import { useSettings, type Settings } from "./settings";
import { describeNode } from "@/lib/nodeText";
import { FIT_ALL } from "@/lib/useFlyTo";
import type { AddOption } from "./contextMenu";

type Command = {
    id: string;
    group: string;
    label: string;
    sub?: string;
    icon: ReactNode;
    checked?: boolean;
    rank: number; // higher shows first within its group
    run: () => void;
};

type Props = {
    options: AddOption[];
    canvases: { id: string; name: string }[];
    activeId: string;
    onAdd: (option: AddOption) => void;
    onFly: (id: string) => void;
    onSwitchCanvas: (id: string) => void;
    onNewCanvas: () => void;
    onOpenSettings: () => void;
    onUndo: () => void;
    onRedo: () => void;
    allLocked: boolean;
    onToggleLockAll: () => void;
    onPresent: () => void;
    onArrangePresentation: () => void;
    onTidy: () => void;
    onNewFromTemplate: () => void;
    onTour: () => void;
    onClose: () => void;
};

const GROUP_ORDER = ["Jump to", "Add", "Canvases", "View"];

// Every query word must appear somewhere; title matches rank above content matches
function match(query: string, title: string, body = "") {
    const q = query.trim().toLowerCase();
    if (!q) return { ok: true, rank: 0, snippet: "" };
    const t = title.toLowerCase();
    const all = `${t}\n${body.toLowerCase()}`;
    const words = q.split(/\s+/);
    if (!words.every((w) => all.includes(w))) return { ok: false, rank: 0, snippet: "" };
    const rank = t.startsWith(q) ? 3 : t.includes(q) ? 2 : 1;
    let snippet = "";
    if (rank === 1 && body) {
        const line = body.split("\n").find((l) => l.toLowerCase().includes(words[0])) ?? "";
        snippet = line.length > 70 ? line.slice(0, 67) + "..." : line;
    }
    return { ok: true, rank, snippet };
}

export default function CommandPalette({
    options,
    canvases,
    activeId,
    onAdd,
    onFly,
    onSwitchCanvas,
    onNewCanvas,
    onOpenSettings,
    onUndo,
    onRedo,
    allLocked,
    onToggleLockAll,
    onPresent,
    onArrangePresentation,
    onTidy,
    onNewFromTemplate,
    onTour,
    onClose,
}: Props) {
    const { getNodes, fitView } = useReactFlow();
    const { settings, update } = useSettings();
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const listRef = useRef<HTMLDivElement>(null);

    const commands = useMemo(() => {
        const list: Command[] = [];
        const icons = Object.fromEntries(options.map((o) => [o.type, o.icon]));

        // Nodes on this canvas
        for (const n of getNodes()) {
            const info = describeNode(n);
            const m = match(query, info.title, info.body);
            if (!m.ok) continue;
            const Icon = icons[n.type ?? ""] ?? LayoutGrid;
            list.push({
                id: `node-${n.id}`,
                group: "Jump to",
                label: info.title,
                sub: m.snippet ? `${info.kind} · ${m.snippet}` : info.kind,
                icon: <Icon size={16} />,
                rank: m.rank,
                run: () => onFly(n.id),
            });
        }

        // Add a node
        for (const o of options) {
            const m = match(query, `Add ${o.label.toLowerCase()}`, `new ${o.type} create`);
            if (!m.ok) continue;
            const Icon = o.icon;
            list.push({
                id: `add-${o.type}`,
                group: "Add",
                label: `Add ${o.label.toLowerCase()}`,
                icon: <Icon size={16} />,
                rank: m.rank,
                run: () => onAdd(o),
            });
        }

        // Canvases
        for (const c of canvases) {
            if (c.id === activeId) continue;
            const m = match(query, c.name, "canvas switch open");
            if (!m.ok) continue;
            list.push({
                id: `canvas-${c.id}`,
                group: "Canvases",
                label: c.name,
                sub: "Switch canvas",
                icon: <LayoutGrid size={16} />,
                rank: m.rank,
                run: () => onSwitchCanvas(c.id),
            });
        }
        const tplMatch = match(query, "New canvas from template", "create add start finals project planner present");
        if (tplMatch.ok) {
            list.push({
                id: "canvas-template",
                group: "Canvases",
                label: "New canvas from template",
                icon: <LayoutTemplate size={16} />,
                rank: tplMatch.rank,
                run: onNewFromTemplate,
            });
        }
        const newMatch = match(query, "New canvas", "create add");
        if (newMatch.ok) {
            list.push({
                id: "canvas-new",
                group: "Canvases",
                label: "New canvas",
                icon: <Plus size={16} />,
                rank: newMatch.rank,
                run: onNewCanvas,
            });
        }

        // View and settings
        const view: Omit<Command, "group" | "rank">[] = [
            { id: "fit", label: "Fit everything", sub: "Shift+1", icon: <Maximize size={16} />, run: () => void fitView(FIT_ALL) },
            { id: "tidy", label: "Tidy up", sub: "Shift+T", icon: <Sparkles size={16} />, run: onTidy },
            { id: "tour", label: "Take the guided tour", sub: "tutorial help", icon: <Compass size={16} />, run: onTour },
            ...(["light", "dark", "system"] as Settings["theme"][]).map((t) => ({
                id: `theme-${t}`,
                label: `Theme: ${t[0].toUpperCase()}${t.slice(1)}`,
                icon: t === "light" ? <Sun size={16} /> : t === "dark" ? <Moon size={16} /> : <Monitor size={16} />,
                checked: settings.theme === t,
                run: () => update("theme", t),
            })),
            {
                id: "minimap",
                label: settings.showMinimap ? "Hide minimap" : "Show minimap",
                icon: <MapIcon size={16} />,
                run: () => update("showMinimap", !settings.showMinimap),
            },
            ...(["dots", "lines", "none"] as Settings["background"][]).map((b) => ({
                id: `bg-${b}`,
                label: `Background: ${b[0].toUpperCase()}${b.slice(1)}`,
                icon: <LayoutGrid size={16} />,
                checked: settings.background === b,
                run: () => update("background", b),
            })),
            { id: "present", label: "Start presentation", sub: "P", icon: <Play size={16} />, run: onPresent },
            { id: "present-order", label: "Arrange presentation order", icon: <ListOrdered size={16} />, run: onArrangePresentation },
            { id: "undo", label: "Undo", sub: "Ctrl+Z", icon: <Undo2 size={16} />, run: onUndo },
            { id: "redo", label: "Redo", sub: "Ctrl+Shift+Z", icon: <Redo2 size={16} />, run: onRedo },
            { id: "lock-all", label: allLocked ? "Unlock all nodes" : "Lock all nodes", icon: <Lock size={16} />, run: onToggleLockAll },
            { id: "settings", label: "Open settings", icon: <SettingsIcon size={16} />, run: onOpenSettings },
        ];
        for (const v of view) {
            const m = match(query, v.label, "view toggle preference");
            if (m.ok) list.push({ ...v, group: "View", rank: m.rank });
        }

        // Group, then best matches first. With no query, keep the jump list short.
        return GROUP_ORDER.flatMap((g) => {
            const items = list.filter((c) => c.group === g).sort((a, b) => b.rank - a.rank);
            return !query.trim() && g === "Jump to" ? items.slice(0, 6) : items;
        });
    }, [query, options, canvases, activeId, settings, getNodes, fitView, update, onAdd, onFly, onSwitchCanvas, onNewCanvas, onOpenSettings, onUndo, onRedo, allLocked, onToggleLockAll, onPresent, onArrangePresentation, onTidy, onNewFromTemplate, onTour]);

    const current = Math.min(active, Math.max(commands.length - 1, 0));

    // Keep the highlighted row visible while arrowing through the list
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
    }, [current]);

    function choose(cmd: Command | undefined) {
        if (!cmd) return;
        onClose();
        cmd.run();
    }

    function onKeyDown(e: React.KeyboardEvent) {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((current + 1) % Math.max(commands.length, 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((current - 1 + commands.length) % Math.max(commands.length, 1));
        } else if (e.key === "Enter") {
            e.preventDefault();
            choose(commands[current]);
        } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
        }
    }

    return (
        <div className="tt-palette-overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="tt-palette" role="dialog" aria-label="Command palette">
                <div className="tt-palette-search">
                    <Search size={18} />
                    <input
                        autoFocus
                        value={query}
                        placeholder="Search nodes, add things, switch canvases..."
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActive(0);
                        }}
                        onKeyDown={onKeyDown}
                        aria-label="Search"
                    />
                    <kbd>esc</kbd>
                </div>

                <div className="tt-palette-list" ref={listRef} role="listbox">
                    {commands.length === 0 && <div className="tt-palette-empty">No results for “{query}”</div>}
                    {commands.map((cmd, i) => {
                        const header = i === 0 || commands[i - 1].group !== cmd.group ? cmd.group : null;
                        return (
                            <div key={cmd.id}>
                                {header && <div className="tt-palette-group">{header}</div>}
                                <button
                                    data-index={i}
                                    role="option"
                                    aria-selected={i === current}
                                    className={`tt-palette-item${i === current ? " active" : ""}`}
                                    onMouseMove={() => i !== current && setActive(i)}
                                    onClick={() => choose(cmd)}
                                >
                                    <span className="tt-palette-icon">{cmd.icon}</span>
                                    <span className="tt-palette-text">
                                        <span className="tt-palette-label">{cmd.label}</span>
                                        {cmd.sub && <span className="tt-palette-sub">{cmd.sub}</span>}
                                    </span>
                                    {cmd.checked && <Check size={15} className="tt-palette-check" />}
                                    {i === current && <CornerDownLeft size={14} className="tt-palette-enter" />}
                                </button>
                            </div>
                        );
                    })}
                </div>

                <div className="tt-palette-foot">
                    <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
                    <span><kbd>↵</kbd> select</span>
                    <span><kbd>esc</kbd> close</span>
                </div>
            </div>
        </div>
    );
}
