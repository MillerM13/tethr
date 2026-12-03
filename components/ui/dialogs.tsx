"use client";
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from "react";
import Modal from "./modal";

type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; danger?: boolean };
type PromptOptions = {
    title: string;
    message?: string;
    label?: string;
    placeholder?: string;
    defaultValue?: string;
    confirmLabel?: string;
};

type Active =
    | { kind: "confirm"; opts: ConfirmOptions; resolve: (value: boolean) => void; key: number }
    | { kind: "prompt"; opts: PromptOptions; resolve: (value: string | null) => void; key: number };

type DialogApi = {
    confirm: (opts: ConfirmOptions) => Promise<boolean>;
    prompt: (opts: PromptOptions) => Promise<string | null>;
    toast: (text: string, tone?: "error") => void;
};

const DialogContext = createContext<DialogApi | null>(null);

export function useDialogs(): DialogApi {
    const ctx = useContext(DialogContext);
    if (!ctx) throw new Error("useDialogs must be used inside <DialogProvider>");
    return ctx;
}

function ConfirmBody({ opts, onDone}: { opts: ConfirmOptions; onDone: (value: boolean) => void}) {
    return (
        <>
            <h2 className="tt-modal-title">{opts.title}</h2>
            {opts.message && <p className="tt-modal-text">{opts.message}</p>}
            <div className="tt-actions">
                <button className="tt-btn" onClick={() => onDone(false)} autoFocus={opts.danger}>
                    Cancel
                </button>
                <button
                    className={`tt-btn ${opts.danger ? "tt-btn-danger" : "tt-btn-primary"}`}
                    onClick={() => onDone(true)}
                    autoFocus={!opts.danger}
                >
                    {opts.confirmLabel ?? "Confirm"}
                </button>
            </div>
        </>
    );
}

function PromptBody({ opts, onDone}: { opts: PromptOptions; onDone: (value: string | null) => void}) {
    const [value, setValue] = useState(opts.defaultValue ?? "");
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
    }, []);

    function submit(e: FormEvent) {
        e.preventDefault();
        const trimmed = value.trim();
        if (trimmed) onDone(trimmed);
    }

    return (
        <form onSubmit={submit}>
            <h2 className="tt-modal-title">{opts.title}</h2>
            {opts.message && <p className="tt-modal-text">{opts.message}</p>}
            {opts.label && <label className="tt-label">{opts.label}</label>}
            <input
                ref={inputRef}
                className="tt-input"
                value={value}
                maxLength={60}
                placeholder={opts.placeholder}
                onChange={(e) => setValue(e.target.value)}
            />
            <div className="tt-actions">
                <button type="button" className="tt-btn" onClick={() => onDone(null)}>
                    Cancel
                </button>
                <button type="submit" className="tt-btn tt-btn-primary" disabled={!value.trim()}>
                    {opts.confirmLabel ?? "Save"}
                </button>
            </div>
        </form>
    );
}

export function DialogProvider({ children}: { children: ReactNode }) {
    const [active, setActive] = useState<Active | null>(null);
    const [toasts, setToasts] = useState<{ id: number; text: string; tone?: "error" }[]>([]);
    const counter = useRef(0);

    const confirm = useCallback(
        (opts: ConfirmOptions) =>
            new Promise<boolean>((resolve) => {
                setActive({ kind: "confirm", opts, resolve, key: ++counter.current });
            }),
        []
    );

    const prompt = useCallback(
        (opts: PromptOptions) =>
            new Promise<string | null>((resolve) => {
                setActive({ kind: "prompt", opts, resolve, key: ++counter.current });
            }),
        []
    );

    const toast = useCallback((text: string, tone?: "error") => {
        const id = ++counter.current;
        setToasts((t) => [...t, { id, text, tone }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
    }, []);

    const api = useMemo(() => ({ confirm, prompt, toast }), [confirm, prompt, toast]);

    function finishConfirm(value: boolean) {
        if (active?.kind !== "confirm") return;
        active.resolve(value);
        setActive(null);
    }

    function finishPrompt(value: string | null) {
        if (active?.kind !== "prompt") return;
        active.resolve(value);
        setActive(null);
    }

    function cancel() {
        if (active?.kind === "confirm") finishConfirm(false);
        else finishPrompt(null);
    }

    return (
        <DialogContext.Provider value={api}>
            {children}
            <Modal open={active !== null} onClose={cancel} title={active?.opts.title ?? ""}>
                {active?.kind === "confirm" && (
                    <ConfirmBody key={active.key} opts={active.opts} onDone={finishConfirm} />
                )}
                {active?.kind === "prompt" && (
                    <PromptBody key={active.key} opts={active.opts} onDone={finishPrompt} />
                )}
            </Modal>
            <div className="tt-toasts" aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className={`tt-toast${t.tone ? ` ${t.tone}` : ""}`} role={t.tone ? "alert" : undefined}>
                        {t.text}
                    </div>
                ))}
            </div>
        </DialogContext.Provider>
    );
}