import { useEffect } from 'react';

/** Keep mobile overlays inside the visible area when the on-screen keyboard opens. */
export default function useVisualViewport() {
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!viewport) return undefined;
        const root = document.documentElement;
        let frame;
        const update = () => {
            const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
            root.style.setProperty('--visual-height', `${viewport.height}px`);
            root.style.setProperty('--visual-top', `${viewport.offsetTop}px`);
            root.style.setProperty('--visual-bottom', `${bottom}px`);
            const focused = document.activeElement;
            const editing = focused?.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, [contenteditable="true"]');
            const keyboardOpen = !!editing && bottom > 120 && Math.abs(viewport.scale - 1) < 0.05;
            root.dataset.keyboardOpen = String(keyboardOpen);
            cancelAnimationFrame(frame);
            if (keyboardOpen && focused.closest('.dialog-content')) {
                frame = requestAnimationFrame(() => {
                    if (document.activeElement === focused) focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
                });
            }
        };
        update();
        viewport.addEventListener('resize', update);
        viewport.addEventListener('scroll', update);
        document.addEventListener('focusin', update);
        document.addEventListener('focusout', update);
        return () => {
            cancelAnimationFrame(frame);
            viewport.removeEventListener('resize', update);
            viewport.removeEventListener('scroll', update);
            document.removeEventListener('focusin', update);
            document.removeEventListener('focusout', update);
            for (const name of ['--visual-height', '--visual-top', '--visual-bottom']) root.style.removeProperty(name);
            delete root.dataset.keyboardOpen;
        };
    }, []);
}
