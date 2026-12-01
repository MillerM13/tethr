"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Pencil, Plus, Settings, Trash2 } from "lucide-react";

type CanvasInfo = { id: string; name: string };

type TopBarProps = {
    canvases: CanvasInfo[];
    activeId: string;
    onSwitch: (id: string) => void;
    onNew: () => void;
    onRename: () => void;
    onDelete: () => void;
    onOpenSettings: () => void;
};

export default function TopBar({
                                   canvases,
                                   activeId,
                                   onSwitch,
                                   onNew,
                                   onRename,
                                   onDelete,
                                   onOpenSettings,
                               }: TopBarProps) {
    const [open, setOpen] = useState(false);
    const wrapRef = useRef<HTMLDivElement>(null);
    const active = canvases.find((c) => c.id === activeId);

    // Close the dropdown on outside click or Escape
    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    function run(action: () => void) {
        setOpen(false);
        action();
    }

    return (
        <header className="tt-topbar">
            <div className="tt-brand">
                <span className="tt-logo" />
                tethr
            </div>
            <div className="tt-sep" />

            <div ref={wrapRef} style={{ position: "relative" }}>
                <button
                    className="tt-chip"
                    onClick={() => setOpen(!open)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                >
                    <span className="tt-chip-name">{active?.name ?? "Canvas"}</span>
                    <ChevronDown size={14} />
                </button>

                {open && (
                    <div className="tt-menu" role="menu">
                        <div className="tt-menu-label">Canvases</div>
                        {canvases.map((c) => (
                            <button
                                key={c.id}
                                className="tt-menu-item"
                                role="menuitem"
                                onClick={() => run(() => onSwitch(c.id))}
                            >
                                <span className={`tt-menu-check${c.id === activeId ? " on" : ""}`}>
                                    {c.id === activeId && <Check size={14} />}
                                </span>
                                <span className="tt-menu-text">{c.name}</span>
                            </button>
                        ))}
                        <div className="tt-menu-divider" />
                        <button className="tt-menu-item" role="menuitem" onClick={() => run(onNew)}>
                            <span className="tt-menu-check"><Plus size={14} /></span>
                            New canvas
                        </button>
                        <button className="tt-menu-item" role="menuitem" onClick={() => run(onRename)}>
                            <span className="tt-menu-check"><Pencil size={14} /></span>
                            Rename canvas
                        </button>
                        <button className="tt-menu-item danger" role="menuitem" onClick={() => run(onDelete)}>
                            <span className="tt-menu-check"><Trash2 size={14} /></span>
                            Delete canvas
                        </button>
                    </div>
                )}
            </div>

            <div style={{ flex: 1 }} />

            {/* Account button goes here in the accounts step */}

            <button className="tt-icon-btn" onClick={onOpenSettings} aria-label="Settings" title="Settings">
                <Settings size={18} />
            </button>
        </header>
    );
}