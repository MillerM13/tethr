"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Open modals in the order they opened. Only the top one reacts to Escape,
// so closing a confirm dialog doesn't also close the settings window near it.
const stack: object[] = [];

type ModalProps = {
    open: boolean;
    onClose: () => void;
    title: string;
    width?: number;
    bare?: boolean; // no padding (used by the settings window)
    children: ReactNode;
};

export default function Modal({ open, onClose, title, width = 420, bare = false, children }: ModalProps) {
    const closeRef = useRef(onClose);
    useEffect(() => {
        closeRef.current = onClose;
    });

    useEffect(() => {
        if (!open) return;
        const token = {};
        stack.push(token);
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" && stack[stack.length - 1] === token) closeRef.current();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            const i = stack.indexOf(token);
            if (i >= 0) stack.splice(i, 1);
        };
    }, [open]);

    if (!open) return null;

    return createPortal(
        <div
            className="tt-overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeRef.current();
            }}
        >
            <div
                className={`tt-modal${bare ? " bare" : ""}`}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                style={{ width }}
            >
                {children}
            </div>
        </div>,
        document.body
    );

}