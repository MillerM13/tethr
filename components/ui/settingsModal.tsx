"use client";
import { useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import Modal from "./modal";
import { useDialogs } from "./dialogs";
import { useSettings, type Settings } from "../settings";
import { clearAllData, deleteAllCanvases, downloadJson, exportBackup, exportFrom, importBackup, importInto } from "@/lib/backup";
import { errorMessage, type CanvasStore } from "@/lib/store";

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

export default function SettingsModal({
    open,
    onClose,
    store,
    email,
}: {
    open: boolean;
    onClose: () => void;
    store?: CanvasStore; // where your canvases live: this browser, or your account when signed in
    email?: string;
}) {
    const cloud = store?.kind === "cloud";
    const { settings, update, reset } = useSettings();
    const { confirm, toast } = useDialogs();
    const [tab, setTab] = useState<Tab>("appearance");
    const fileRef = useRef<HTMLInputElement>(null);

    async function onExport() {
        try {
            downloadJson(`tethr-backup-${new Date().toISOString().slice(0, 10)}.json`, cloud ? await exportFrom(store!) : exportBackup());
            toast("Backup downloaded");
        } catch (err) {
            toast(`Couldn't export: ${errorMessage(err)}`, "error");
        }
    }

    // Signed in: delete every canvas in your account (the account itself stays)
    async function onDeleteAccountCanvases() {
        let count = 0;
        try {
            count = (await store!.list()).length;
        } catch (err) {
            return toast(`Couldn't reach your account: ${errorMessage(err)}`, "error");
        }
        const ok = await confirm({
            title: "Delete every canvas in your account?",
            message: `This permanently deletes ${count === 1 ? "your 1 canvas" : `all ${count} of your canvases`} on every device you sign in on. It can't be undone, so export a backup first if you want to keep anything.`,
            confirmLabel: "Delete my canvases",
            danger: true,
        });
        if (!ok) return;
        try {
            await deleteAllCanvases(store!);
            window.location.reload();
        } catch (err) {
            toast(`Couldn't delete everything: ${errorMessage(err)}`, "error");
        }
    }

    async function onImportFile(file: File) {
        try {
            const text = await file.text();
            const count = cloud ? await importInto(store!, text) : await importBackup(text);
            toast(`Imported ${count} canvas${count === 1 ? "" : "es"}`);
            setTimeout(() => window.location.reload(), 900);
        } catch (err) {
            toast(err instanceof Error ? err.message : "Could not read that file");
        }
    }

    async function onClear() {
        const ok = await confirm(
            cloud
                ? {
                      title: "Delete data on this browser?",
                      message:
                          "This removes guest canvases and settings saved in this browser. You stay signed in, and the canvases in your account aren't touched.",
                      confirmLabel: "Delete browser data",
                      danger: true,
                  }
                : {
                      title: "Delete all local data?",
                      message:
                          "This removes every canvas and setting saved in this browser. Export a backup first if you want to keep anything.",
                      confirmLabel: "Delete everything",
                      danger: true,
                  }
        );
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
                            <p className="tt-settings-sub">
                                {cloud
                                    ? `Your canvases are saved to your account${email ? ` (${email})` : ""}, so they follow you to any device you sign in on.`
                                    : "Your canvases are saved in this browser."}
                            </p>
                            <Row title="Export backup" hint={cloud ? "Download every canvas in your account as a JSON file." : "Download every canvas as a JSON file."}>
                                <button className="tt-btn" onClick={onExport}>
                                    Export
                                </button>
                            </Row>
                            <Row title="Import backup" hint={cloud ? "Adds the file's canvases to your account." : "Adds the file's canvases alongside your current ones."}>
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
                            {cloud && (
                                <Row title="Delete all my canvases" hint="Permanently deletes every canvas in your account, on every device.">
                                    <button className="tt-btn tt-btn-danger" onClick={onDeleteAccountCanvases}>
                                        Delete
                                    </button>
                                </Row>
                            )}
                            <Row
                                title={cloud ? "Delete data on this browser" : "Delete all local data"}
                                hint={
                                    cloud
                                        ? "Removes guest canvases and settings saved in this browser. Your account isn't affected."
                                        : "Removes every canvas and setting from this browser."
                                }
                            >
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