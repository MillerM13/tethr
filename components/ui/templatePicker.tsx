"use client";
import { X } from "lucide-react";
import Modal from "./modal";
import { TEMPLATES, type Template } from "@/lib/templates";

// A grid of ready-made canvases to start from
export default function TemplatePicker({
    open,
    onClose,
    onPick,
}: {
    open: boolean;
    onClose: () => void;
    onPick: (template: Template) => void;
}) {
    return (
        <Modal open={open} onClose={onClose} title="New canvas from a template" width={640}>
            <button className="tt-close" aria-label="Close" onClick={onClose}>
                <X size={18} />
            </button>
            <h2 className="tt-modal-title">Start from a template</h2>
            <p className="tt-modal-text">Each one opens as a new canvas you can change however you like.</p>
            <div className="tt-templates">
                {TEMPLATES.map((t) => (
                    <button key={t.id} className="tt-template" onClick={() => onPick(t)}>
                        <span className="tt-template-emoji" aria-hidden="true">
                            {t.emoji}
                        </span>
                        <span className="tt-template-name">{t.name}</span>
                        <span className="tt-template-desc">{t.description}</span>
                    </button>
                ))}
            </div>
        </Modal>
    );
}
