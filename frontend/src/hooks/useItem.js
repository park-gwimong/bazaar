import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { socket } from '../lib/socket';

/**
 * One public item. Reloads when items change, when an auction starts, ends or changes its next item,
 * on reconnect and on returning to the tab. A failed reload keeps the item already shown.
 */
export default function useItem(id) {
    const [item, setItem] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const requestId = useRef(0);

    const load = useCallback(async () => {
        const current = ++requestId.current;
        setLoading(true);
        try {
            const data = await api.getItem(id);
            if (current !== requestId.current) return;
            setItem(data.item);
            setError(null);
        } catch (err) {
            if (current !== requestId.current) return;
            // A deleted item must not linger on screen; other failures keep what is shown.
            if (err?.response?.status === 404) setItem(null);
            setError(err);
        } finally {
            if (current === requestId.current) setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        load();
        const refresh = () => load();
        const auctionChanged = (snapshot) => {
            if (['start', 'standby', 'end'].includes(snapshot.event?.type)) refresh();
        };
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        socket.on('items:update', refresh);
        socket.on('connect', refresh);
        socket.on('auction:snapshot', auctionChanged);
        document.addEventListener('visibilitychange', visible);
        return () => {
            requestId.current += 1;
            socket.off('items:update', refresh);
            socket.off('connect', refresh);
            socket.off('auction:snapshot', auctionChanged);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [load]);

    /** Patches the item in place, e.g. after a like (same signature as useItemPages' updateItem). */
    const updateItem = useCallback((itemId, patch) => {
        setItem((previous) => previous && previous.id === itemId ? { ...previous, ...patch } : previous);
    }, []);

    return { item, error, loading, retry: load, updateItem };
}
