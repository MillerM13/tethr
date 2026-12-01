"use client";
import { useState, type FormEvent } from "react";
import Modal from "./modal";
import { useDialogs } from "./dialogs";
import { useAuth } from "../auth";

type Mode = "signin" | "signup";

function AuthForm({ onClose }: { onClose: () => void }) {
    const { configured, signIn, signUp } = useAuth();
    const { toast } = useDialogs();
    const [mode, setMode] = useState<Mode>("signin");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sentTo, setSentTo] = useState<string | null>(null);

    function switchMode(next: Mode) {
        setMode(next);
        setError(null);
    }

    async function submit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        const cleanEmail = email.trim();
        if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return setError("Enter a valid email address.");
        if (mode === "signup") {
            if (password.length < 8) return setError("Use at least 8 characters for your password.");
            if (password !== confirm) return setError("Those passwords don't match.");
        } else if (!password) {
            return setError("Enter your password.");
        }

        setBusy(true);
        const result =
            mode === "signin"
                ? await signIn(cleanEmail, password)
                : await signUp(cleanEmail, password);
        setBusy(false);

        if (result.error) return setError(result.error);
        if (mode === "signup" && result.needsConfirmation) {
            setSentTo(cleanEmail);
            return;
        }
        toast(mode === "signin" ? "Signed in" : "Account created");
        onClose();
    }

    if (!configured) {
        return (
            <>
                <h2 className="tt-auth-title">Accounts aren&apos;t set up</h2>
                <p className="tt-auth-sub">
                    This copy of the app has no Supabase keys, so it&apos;s running in guest mode.
                    Your canvases are still saved in this browser.
                </p>
                <button className="tt-btn tt-auth-submit" onClick={onClose}>
                    Continue as guest
                </button>
            </>
        );
    }

    if (sentTo) {
        return (
            <>
                <h2 className="tt-auth-title">Check your email</h2>
                <p className="tt-auth-sub">
                    We sent a confirmation link to {sentTo}. Open it to finish creating your account.
                </p>
                <button className="tt-btn tt-btn-primary tt-auth-submit" onClick={onClose}>
                    Got it
                </button>
            </>
        );
    }

    return (
        <form onSubmit={submit} noValidate>
            <h2 className="tt-auth-title">
                {mode === "signin" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="tt-auth-sub">
                {mode === "signin"
                    ? "Sign in to sync your canvases."
                    : "Save your canvases and use them anywhere."}
            </p>

            <label className="tt-label" htmlFor="auth-email">Email</label>
            <input
                id="auth-email"
                className="tt-input"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />

            <label className="tt-label" htmlFor="auth-password">Password</label>
            <input
                id="auth-password"
                className="tt-input"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
            />

            {mode === "signup" && (
                <>
                    <label className="tt-label" htmlFor="auth-confirm">Confirm password</label>
                    <input
                        id="auth-confirm"
                        className="tt-input"
                        type="password"
                        autoComplete="new-password"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                </>
            )}

            {error && <p className="tt-error" role="alert">{error}</p>}

            <button type="submit" className="tt-btn tt-btn-primary tt-auth-submit" disabled={busy}>
                {busy ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
            </button>

            <div className="tt-divider">or</div>

            <button type="button" className="tt-btn tt-auth-submit" style={{ marginTop: 0 }} onClick={onClose}>
                Continue as guest
            </button>

            <p className="tt-switch-text">
                {mode === "signin" ? "New here? " : "Already have an account? "}
                <button
                    type="button"
                    className="tt-link"
                    onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
                >
                    {mode === "signin" ? "Create an account" : "Sign in"}
                </button>
            </p>
        </form>
    );
}

export default function AuthModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    return (
        <Modal open={open} onClose={onClose} title="Account" width={400}>
            <AuthForm onClose={onClose} />
        </Modal>
    );
}