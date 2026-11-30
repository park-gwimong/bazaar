import { useEffect, useState } from 'react';
import { parseServerDate } from '../lib/format';

const remainingMs = (target, clockOffset) => {
    const date = parseServerDate(target);
    return date ? Math.max(0, date.getTime() - (Date.now() + clockOffset)) : 0;
};

/**
 * Milliseconds left until `target`, measured against the server's clock.
 * `clockOffset` is server time minus device time (see useBazaarState).
 */
export default function useCountdown(target, clockOffset = 0) {
    const [ms, setMs] = useState(() => remainingMs(target, clockOffset));

    useEffect(() => {
        const tick = () => setMs(remainingMs(target, clockOffset));
        tick();
        if (!target) return undefined;
        const interval = setInterval(tick, 250);
        return () => clearInterval(interval);
    }, [target, clockOffset]);

    return ms;
}
