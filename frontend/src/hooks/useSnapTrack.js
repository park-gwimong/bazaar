import { useCallback, useRef, useState } from 'react';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * A horizontal scroll-snap track showing one of `count` slides at a time.
 * Attach `track` and `followScroll` to the scrolling element; `goTo` moves to a slide (clamped),
 * smoothly unless `instant` or the user prefers reduced motion.
 */
export default function useSnapTrack(count) {
    const track = useRef(null);
    const [index, setIndex] = useState(0);

    const goTo = useCallback((next, instant = false) => {
        const target = Math.min(Math.max(next, 0), Math.max(count - 1, 0));
        const node = track.current;
        if (node) node.scrollTo({ left: target * node.clientWidth, behavior: instant || reducedMotion() ? 'auto' : 'smooth' });
        setIndex(target);
    }, [count]);

    const followScroll = () => {
        const node = track.current;
        if (!node?.clientWidth) return;
        const current = Math.round(node.scrollLeft / node.clientWidth);
        if (current !== index && current >= 0 && current < count) setIndex(current);
    };

    return { track, index, goTo, followScroll };
}
