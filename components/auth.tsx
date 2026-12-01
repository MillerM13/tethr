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
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type AuthResult = { error: string | null; needsConfirmation?: boolean };

type AuthApi = {
    configured: boolean;
    user: User | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<AuthResult>;
    signUp: (email: string, password: string) => Promise<AuthResult>;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthApi | null>(null);

export function useAuth(): AuthApi {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
    return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const client = supabase;
        if (!client) {
            setLoading(false);
            return undefined;
        }
        client.auth.getSession().then(({ data }) => {
            setUser(data.session?.user ?? null);
            setLoading(false);
        });
        const { data } = client.auth.onAuthStateChange((_event, session) => {
            setUser(session?.user ?? null);
        });
        return () => data.subscription.unsubscribe();
    }, []);

    const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
        if (!supabase) return { error: "Accounts aren't set up in this copy of the app." };
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error?.message ?? null };
    }, []);

    const signUp = useCallback(async (email: string, password: string): Promise<AuthResult> => {
        if (!supabase) return { error: "Accounts aren't set up in this copy of the app." };
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin },
        });
        if (error) return { error: error.message };
        // Known quirk: with email confirmation on, an already-registered address comes back
        // as a "user" with no identities instead of an error. Test this once.
        if (data.user && data.user.identities && data.user.identities.length === 0) {
            return { error: "An account with this email already exists. Try signing in." };
        }
        return { error: null, needsConfirmation: !data.session };
    }, []);

    const signOut = useCallback(async () => {
        await supabase?.auth.signOut();
    }, []);

    const api = useMemo(
        () => ({ configured: supabase !== null, user, loading, signIn, signUp, signOut }),
        [user, loading, signIn, signUp, signOut]
    );

    return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}