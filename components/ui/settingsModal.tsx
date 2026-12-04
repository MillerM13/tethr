"use client";
import { useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import Modal from "./modal";
import { useDialogs } from "./dialogs";
import { useSettings, type Settings } from "../settings";
import { clearAllData, downloadJson, exportBackup, importBackup } from "@/lib/backup";

type Tab = "appearance" | "canvas" | "data" | "about";

const TABS: { id: Tab; label: string }[] = [
    { id: "appearance", label: "Appearance" },
    { id: "canvas", label: "Canvas" },
    { id: "data", label: "Data" },
    { id: "about", label: "About" },
];

const THEME_OPTIONS: { value: Settings["theme"]; label: string }[] = [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
];
const BACKGROUND_OPTIONS: { value: Settings["background"]; label: string }[] = [
    { value: "dots", label: "Dots" },
    { value: "lines", label: "Lines" },
    { value: "none", label: "None" },
];
const SCROLL_OPTIONS: { value: Settings["wheel"]; label: string }[] = [
    { value: "auto", label: "Auto" },
    { value: "zoom", label: "Zoom" },
    { value: "pan", label: "Pan" },
];

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
    return (
        <div className="tt-row">
            <div>
                <div className="tt-row-title">{title}</div>
                {hint && <div className="tt-row-hint">{hint}</div>}
            </div>
            <div className="tt-row-control">{children}</div>
        </div>
    );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            className={`tt-switch${checked ? " on" : ""}`}
            onClick={() => onChange(!checked)}
        >
            <span />
        </button>
    );
}

function Segmented<T extends string>({
                                         value,
                                         options,
                                         onChange,
                                     }: {
    value: T;
    options: { value: T; label: string }[];
    onChange: (v: T) => void;
}) {
    return (
        <div className="tt-seg">
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    className={o.value === value ? "active" : ""}
                    onClick={() => onChange(o.value)}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { settings, update, reset } = useSettings();
    const { confirm, toast } = useDialogs();
    const [tab, setTab] = useState<Tab>("appearance");
    const fileRef = useRef<HTMLInputElement>(null);

    function onExport() {
        downloadJson(`tethr-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup());
        toast("Backup downloaded");
    }

    async function onImportFile(file: File) {
        try {
            const count = importBackup(await file.text());
            toast(`Imported ${count} canvas${count === 1 ? "" : "es"}`);
            setTimeout(() => window.location.reload(), 900);
        } catch (err) {
            toast(err instanceof Error ? err.message : "Could not read that file");
        }
    }

    async function onClear() {
        const ok = await confirm({
            title: "Delete all local data?",
            message:
                "This removes every canvas and setting saved in this browser. Export a backup first if you want to keep anything.",
            confirmLabel: "Delete everything",
            danger: true,
        });
        if (!ok) return;
        clearAllData();
        window.location.reload();
    }

    async function onReset() {
        reset();
        toast("Settings reset");
    }

    return (
        <Modal open={open} onClose={onClose} title="Settings" width={720} bare>
            <div className="tt-settings">
                <nav className="tt-settings-nav">
                    <div className="tt-settings-heading">Settings</div>
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            className={t.id === tab ? "active" : ""}
                            onClick={() => setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </nav>

                <div className="tt-settings-body">
                    <button className="tt-close" aria-label="Close settings" onClick={onClose}>
                        <X size={18} />
                    </button>

                    {tab === "appearance" && (
                        <>
                            <h2 className="tt-settings-title">Appearance</h2>
                            <p className="tt-settings-sub">How the app and canvas look.</p>
                            <Row title="Theme" hint="Follow your system, or pick one.">
                                <Segmented
                                    value={settings.theme}
                                    options={THEME_OPTIONS}
                                    onChange={(v) => update("theme", v)}
                                />
                            </Row>
                            <Row title="Canvas background" hint="The pattern behind your nodes.">
                                <Segmented
                                    value={settings.background}
                                    options={BACKGROUND_OPTIONS}
                                    onChange={(v) => update("background", v)}
                                />
                            </Row>
                            <Row title="Minimap" hint="A small overview in the corner for jumping around.">
                                <Toggle
                                    label="Minimap"
                                    checked={settings.showMinimap}
                                    onChange={(v) => update("showMinimap", v)}
                                />
                            </Row>
                        </>
                    )}

                    {tab === "canvas" && (
                        <>
                            <h2 className="tt-settings-title">Canvas</h2>
                            <p className="tt-settings-sub">How the canvas behaves.</p>
                            <Row
                                title="Scrolling"
                                hint="Auto: two fingers on a trackpad move around and pinching zooms; a mouse wheel zooms. Ctrl + scroll always zooms."
                            >
                                <Segmented
                                    value={settings.wheel}
                                    options={SCROLL_OPTIONS}
                                    onChange={(v) => update("wheel", v)}
                                />
                            </Row>
                            <Row title="Snap to grid" hint="Nodes snap to a 16px grid while you move them.">
                                <Toggle
                                    label="Snap to grid"
                                    checked={settings.snapToGrid}
                                    onChange={(v) => update("snapToGrid", v)}
                                />
                            </Row>
                            <Row title="Confirm before deleting nodes" hint="Ask first, so you don't lose a checklist by accident.">
                                <Toggle
                                    label="Confirm before deleting nodes"
                                    checked={settings.confirmDelete}
                                    onChange={(v) => update("confirmDelete", v)}
                                />
                            </Row>
                            <Row
                                title="Developer mode"
                                hint="Show what's happening behind the scenes: live canvas stats, every save, and the raw data of the selected node."
                            >
                                <Toggle label="Developer mode" checked={settings.devMode} onChange={(v) => update("devMode", v)} />
                            </Row>
                        </>
                    )}

                    {tab === "data" && (
                        <>
                            <h2 className="tt-settings-title">Data</h2>
                            <p className="tt-settings-sub">Your canvases are saved in this browser.</p>
                            <Row title="Export backup" hint="Download every canvas as a JSON file.">
                                <button className="tt-btn" onClick={onExport}>
                                    Export
                                </button>
                            </Row>
                            <Row title="Import backup" hint="Adds the file's canvases alongside your current ones.">
                                <button className="tt-btn" onClick={() => fileRef.current?.click()}>
                                    Import
                                </button>
                                <input
                                    ref={fileRef}
                                    type="file"
                                    accept="application/json,.json"
                                    hidden
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) onImportFile(file);
                                        e.target.value = "";
                                    }}
                                />
                            </Row>
                            <Row title="Delete all local data" hint="Removes every canvas and setting from this browser.">
                                <button className="tt-btn tt-btn-danger" onClick={onClear}>
                                    Delete
                                </button>
                            </Row>
                        </>
                    )}

                    {tab === "about" && (
                        <>
                            <h2 className="tt-settings-title">About</h2>
                            <p className="tt-settings-sub">Tethr: a node-based workspace that grows with you.</p>
                            <Row title="Reset settings" hint="Put every setting back to its default. Your canvases are not touched.">
                                <button className="tt-btn" onClick={onReset}>
                                    Reset
                                </button>
                            </Row>
                        </>
                    )}
                </div>
            </div>
        </Modal>
    );
}