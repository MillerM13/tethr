"use client";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";
import { SETTINGS_KEY } from "@/lib/storageKeys";

export type Settings = {
    theme: "system" | "light" | "dark";
    background: "dots" | "lines" | "none";
    showMinimap: boolean;
    snapToGrid: boolean;
    wheel: "auto" | "zoom" | "pan";
    confirmDelete: boolean;
    devMode: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
    theme: "system",
    background: "dots",
    showMinimap: true,
    snapToGrid: false,
    wheel: "auto",
    confirmDelete: true,
    devMode: false,
};

type SettingsApi = {
    settings: Settings;
    update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
    reset: () => void;
}

const SettingsContext = createContext<SettingsApi | null>(null);

export function useSettings(): SettingsApi {
    const ctx = useContext(SettingsContext);
    if (!ctx) throw new Error("useSettings must be used inside <SettingsProvider");
    return ctx;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
    const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
    const [loaded, setLoaded] = useState(false);

    // Load saved settings after mount (localStorage doesn't exist on the server)
    useEffect(() => {
        try {
            const raw = localStorage.getItem(SETTINGS_KEY);
            if (raw) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) })
        } catch {}
        setLoaded(true);
    }, []);

    useEffect(() => {
        if (!loaded) return;
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch {}
    }, [settings, loaded]);

    // "system" removes the attribute so the OS preference decides
    useEffect(() => {
        const root = document.documentElement;
        if (settings.theme === "system") root.removeAttribute("data-theme");
        else root.setAttribute("data-theme", settings.theme);
    }, [settings.theme]);

    const update = useCallback(
        <K extends keyof Settings>(key: K, value: Settings[K]) =>
            setSettings((s) => ({ ...s, [key]: value })),
        []
    );
    const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

    const api = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);

    return <SettingsContext.Provider value={api}>{children}</SettingsContext.Provider>;
}