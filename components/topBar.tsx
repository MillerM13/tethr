"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, ChevronDown, Cloud, CloudOff, HardDrive, LayoutTemplate, ListOrdered, LogOut, Pencil, Play, Plus, Search, Settings, Trash2 } from "lucide-react";
import { isMac } from "./contextMenu";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

type CanvasInfo = { id: string; name: string };

type TopBarProps = {
    canvases: CanvasInfo[];
    activeId: string;
    path?: CanvasInfo[]; // the trail from the top-level canvas to the one you're in
    userEmail: string | null;
    onSwitch: (id: string) => void;
    onNew: () => void;
    onNewFromTemplate: () => void;
    onRename: () => void;
    onDelete: () => void;
    onOpenSettings: () => void;
    onSearch: () => void;
    onPresent: () => void;
    onArrangeSlides: () => void;
    onSignIn: () => void;
    onSignOut: () => void;
    saveStatus: SaveStatus;
};

// Close a dropdown on outside click or Escape
function useDismiss(open: boolean, close: () => void, ref: RefObject<HTMLElement | null>) {
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            if (!ref.current?.contains(e.target as Node)) close();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close();
        };
        // Capture phase (the `true`): the canvas stops mouse events from bubbling,
        // so a normal listener would never hear clicks on it
        document.addEventListener("pointerdown", onDown, true);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDown, true);
            document.removeEventListener("keydown", onKey);
        };
    }, [open, close, ref]);
}

// When the canvas list opens scrolled, bring the canvas you're on into view
function showCurrentCanvas(list: HTMLDivElement | null) {
    list?.querySelector(".current")?.scrollIntoView({ block: "nearest" });
}

export default function TopBar({
                                   canvases,
                                   activeId,
                                   path = [],
                                   userEmail,
                                   onSwitch,
                                   onNew,
                                   onNewFromTemplate,
                                   onRename,
                                   onDelete,
                                   onOpenSettings,
                                   onSearch,
                                   onPresent,
                                   onArrangeSlides,
                                   onSignIn,
                                   onSignOut,
                                   saveStatus,
                               }: TopBarProps) {
    const [canvasOpen, setCanvasOpen] = useState(false);
    const [accountOpen, setAccountOpen] = useState(false);
    const canvasRef = useRef<HTMLDivElement>(null);
    const accountRef = useRef<HTMLDivElement>(null);
    const active = canvases.find((c) => c.id === activeId);

    useDismiss(canvasOpen, () => setCanvasOpen(false), canvasRef);
    useDismiss(accountOpen, () => setAccountOpen(false), accountRef);

    function runCanvas(action: () => void) {
        setCanvasOpen(false);
        action();
    }

    return (
        <header className="tt-topbar">
            <div className="tt-brand">
                <span className="tt-logo" />
                tethr
            </div>
            <div className="tt-sep" />

            <div ref={canvasRef} style={{ position: "relative" }}>
                <button
                    className="tt-chip"
                    onClick={() => setCanvasOpen(!canvasOpen)}
                    aria-haspopup="menu"
                    aria-expanded={canvasOpen}
                >
                    <span className="tt-chip-name">{active?.name ?? "Canvas"}</span>
                    <ChevronDown size={14} />
                </button>

                {canvasOpen && (
                    <div className="tt-menu" role="menu">
                        <div className="tt-menu-label">
                            Canvases{canvases.length > 1 && <span className="tt-menu-count">{canvases.length}</span>}
                        </div>
                        {/* Scrolls when there are lots of canvases; the actions below stay put */}
                        <div className="tt-menu-scroll" ref={showCurrentCanvas}>
                            {canvases.map((c) => (
                                <button
                                    key={c.id}
                                    className={`tt-menu-item${c.id === activeId ? " current" : ""}`}
                                    role="menuitem"
                                    title={c.name}
                                    onClick={() => runCanvas(() => onSwitch(c.id))}
                                >
                                    <span className={`tt-menu-check${c.id === activeId ? " on" : ""}`}>
                                        {c.id === activeId && <Check size={14} />}
                                    </span>
                                    <span className="tt-menu-text">{c.name}</span>
                                </button>
                            ))}
                        </div>
                        <div className="tt-menu-divider" />
                        <button className="tt-menu-item" role="menuitem" onClick={() => runCanvas(onNew)}>
                            <span className="tt-menu-check"><Plus size={14} /></span>
                            New canvas
                        </button>
                        <button className="tt-menu-item" role="menuitem" onClick={() => runCanvas(onNewFromTemplate)}>
                            <span className="tt-menu-check"><LayoutTemplate size={14} /></span>
                            New from template
                        </button>
                        <button className="tt-menu-item" role="menuitem" onClick={() => runCanvas(onRename)}>
                            <span className="tt-menu-check"><Pencil size={14} /></span>
                            Rename canvas
                        </button>
                        <button className="tt-menu-item danger" role="menuitem" onClick={() => runCanvas(onDelete)}>
                            <span className="tt-menu-check"><Trash2 size={14} /></span>
                            Delete canvas
                        </button>
                    </div>
                )}
            </div>

            <div style={{ flex: 1 }} />

            {/* Split button: the big part starts presenting, the small part picks the slide order */}
            {/* STUB (Phase 1): breadcrumbs for canvases inside canvases, shown once you're inside one.
                Maverick builds the real ones in Phase 2. */}
            {path.length > 1 && (
                <nav className="tt-crumbs" aria-label="Canvases you're inside" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    {path.map((c, i) => (
                        <span key={c.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            {i > 0 && <span aria-hidden>›</span>}
                            {i === path.length - 1 ? (
                                <span aria-current="page">{c.name}</span>
                            ) : (
                                <button className="tt-btn" onClick={() => onSwitch(c.id)}>
                                    {c.name}
                                </button>
                            )}
                        </span>
                    ))}
                </nav>
            )}

            <div className="tt-present-split">
                <button className="tt-present-btn" onClick={onPresent} title="Start presenting (P)">
                    <Play size={14} />
                    <span>Present</span>
                </button>
                <button className="tt-present-btn tt-present-arrange" onClick={onArrangeSlides} title="Choose slides and their order" aria-label="Choose slides and their order">
                    <ListOrdered size={15} />
                </button>
            </div>

            <button className="tt-search" onClick={onSearch} title="Search and commands">
                <Search size={15} />
                <span className="tt-search-text">Search</span>
                <span className="tt-search-keys">
                    <kbd>{isMac ? "⌘" : "Ctrl"}</kbd>
                    <kbd>K</kbd>
                </span>
            </button>

            {saveStatus !== "idle" && (
                // Signed in: saved to your account. Guest: saved in this browser only.
                <span
                    className={`tt-status ${saveStatus}`}
                    role="status"
                    title={
                        saveStatus === "error"
                            ? "Your last change wasn't saved. Check your connection; it will retry on the next edit."
                            : userEmail
                              ? "Saved to your account"
                              : "Saved in this browser only. Sign in to keep it in your account and use it on other devices."
                    }
                >
                    {saveStatus === "error" ? <CloudOff size={14} /> : userEmail ? <Cloud size={14} /> : <HardDrive size={14} />}
                    <span className="tt-status-text">
                        {saveStatus === "saving"
                            ? "Saving..."
                            : saveStatus === "error"
                              ? "Couldn't save"
                              : userEmail
                                ? "Saved"
                                : "Saved on this device"}
                    </span>
                </span>
            )}

            <button className="tt-icon-btn" onClick={onOpenSettings} aria-label="Settings" title="Settings">
                <Settings size={18} />
            </button>

            {userEmail ? (
                <div ref={accountRef} style={{ position: "relative" }}>
                    <button
                        className="tt-avatar"
                        onClick={() => setAccountOpen(!accountOpen)}
                        aria-haspopup="menu"
                        aria-expanded={accountOpen}
                        aria-label="Account"
                        title={userEmail}
                    >
                        {userEmail[0].toUpperCase()}
                    </button>
                    {accountOpen && (
                        <div className="tt-menu tt-menu-right" role="menu">
                            <div className="tt-menu-label">Signed in as</div>
                            <div className="tt-menu-email">{userEmail}</div>
                            <div className="tt-menu-divider" />
                            <button
                                className="tt-menu-item"
                                role="menuitem"
                                onClick={() => {
                                    setAccountOpen(false);
                                    onSignOut();
                                }}
                            >
                                <span className="tt-menu-check"><LogOut size={14} /></span>
                                Sign out
                            </button>
                        </div>
                    )}
                </div>
            ) : (
                <button className="tt-btn tt-btn-primary tt-btn-sm" onClick={onSignIn}>
                    Sign in
                </button>
            )}
        </header>
    );
}