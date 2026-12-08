import { useState, useEffect, useCallback, useRef } from 'react';
import { socket } from '../lib/socket';

/** Cursor-based catalog pages with explicit load-more and retry controls. */
export default function useItemPages(fetchPage, pageLimit = 9) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [nextCursor, setNextCursor] = useState(null);
    const requestId = useRef(0);
    const pending = useRef(false);
    const retryCursor = useRef(null);

    const fetchItems = useCallback(async (cursor = null) => {
        const id = ++requestId.current;
        pending.current = true;
        retryCursor.current = cursor;
        setLoading(true);
        setError(null);
        try {
            const result = await fetchPage({ limit: pageLimit, ...(cursor ? { cursor } : {}) });
            if (id !== requestId.current) return;
            setItems((previous) => cursor ? [...previous, ...result.items] : result.items);
            setNextCursor(result.nextCursor);
        } catch (err) {
            if (id === requestId.current) setError(err);
        } finally {
            if (id === requestId.current) {
                pending.current = false;
                setLoading(false);
            }
        }
    }, [fetchPage, pageLimit]);

    useEffect(() => {
        fetchItems();
        const refresh = () => fetchItems();
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        socket.on('items:update', refresh);
        socket.on('connect', refresh);
        document.addEventListener('visibilitychange', visible);
        return () => {
            requestId.current += 1;
            socket.off('items:update', refresh);
            socket.off('connect', refresh);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [fetchItems]);

    const loadMore = () => {
        if (!pending.current && nextCursor) fetchItems(nextCursor);
    };
    const retry = () => {
        if (!pending.current) fetchItems(retryCursor.current);
    };
    /** Patches one loaded item in place, e.g. after a like. */
    const updateItem = useCallback((id, patch) => {
        setItems((previous) => previous.map((item) => item.id === id ? { ...item, ...patch } : item));
    }, []);
    return { items, loading, error, hasMore: !!nextCursor, loadMore, retry, refresh: fetchItems, updateItem };
}
