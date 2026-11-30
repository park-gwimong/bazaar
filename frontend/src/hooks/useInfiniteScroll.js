import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Cursor-based infinite scrolling.
 * `fetchPage({ cursor, limit })` must resolve to `{ items, nextCursor }` (see `api.getItems`).
 * Attach `lastItemElementRef` to a sentinel element below the list.
 */
export default function useInfiniteScroll(fetchPage, pageLimit = 10) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [hasMore, setHasMore] = useState(true);
    const [nextCursor, setNextCursor] = useState(null);
    const observer = useRef();

    const fetchItems = useCallback(async (cursor = null, isRefresh = false) => {
        setLoading(true);
        setError(null);
        try {
            const params = { limit: pageLimit };
            if (cursor) params.cursor = cursor;

            const { items: newItems, nextCursor: newNextCursor } = await fetchPage(params);

            setItems((prev) => (isRefresh ? newItems : [...prev, ...newItems]));
            setNextCursor(newNextCursor);
            setHasMore(!!newNextCursor);
        } catch (err) {
            console.error(err);
            setError(err);
        } finally {
            setLoading(false);
        }
    }, [fetchPage, pageLimit]);

    useEffect(() => {
        fetchItems(null, true);
    }, [fetchItems]);

    const loadMore = useCallback(() => {
        if (!loading && hasMore && nextCursor) {
            fetchItems(nextCursor);
        }
    }, [loading, hasMore, nextCursor, fetchItems]);

    const lastItemElementRef = useCallback((node) => {
        if (loading) return;
        if (observer.current) observer.current.disconnect();

        observer.current = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && hasMore) {
                loadMore();
            }
        });

        if (node) observer.current.observe(node);
    }, [loading, hasMore, loadMore]);

    return { items, loading, error, hasMore, lastItemElementRef, refresh: () => fetchItems(null, true) };
}
