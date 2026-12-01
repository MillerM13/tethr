import { useEffect, useState } from "react";

// Attach the returned ref callback to a scrollable element.
// 'overflowing' is true only while its content is taller than the element
export function useOverFlowing<T extends HTMLElement>() {
    const [el, setEl] = useState<T | null>(null);
    const [overflowing, setOverflowing] = useState(false);

    useEffect(() => {
        if (!el) return;
        const check = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
        check();
        const resize = new ResizeObserver(check);
        resize.observe(el);
        const mutate = new MutationObserver(check);
        mutate.observe(el, { childList: true, subtree: true, characterData: true});
        el.addEventListener("input", check);
        return () => {
            resize.disconnect();
            mutate.disconnect();
            el.removeEventListener("input", check);
        };
    }, [el]);

    return [setEl, overflowing] as const;
}