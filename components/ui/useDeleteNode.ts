"use client";
import { useCallback } from "react";
import { useReactFlow } from "@xyflow/react";
import { useDialogs } from "./dialogs"
import { useSettings } from "../settings";
import { preConfirmed } from "@/lib/deleteConfirm";

export function useDeleteNode(id: string, noun: string) {
    const { deleteElements } = useReactFlow();
    const { confirm } = useDialogs();
    const { settings } = useSettings();

    return useCallback(async () => {
        if (settings.confirmDelete) {
            const ok = await confirm({
                title: `Delete this ${noun}?`,
                message: "It will be removed from the canvas. This can't be undone.",
                confirmLabel: "Delete",
                danger: true,
            });
            if (!ok) return;
        }
        preConfirmed.add(id);
        await deleteElements({ nodes: [{ id }] });
        preConfirmed.delete(id);
    }, [confirm, deleteElements, id, noun, settings.confirmDelete]);
}