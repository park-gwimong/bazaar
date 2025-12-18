import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';

export default function useInfiniteScroll(initialUrl, PAGE_LIMIT = 10) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [hasMore, setHasMore] = useState(true);
    const [nextCursor, setNextCursor] = useState(null);
    // Sentinel ref
    const observer = useRef();

    const fetchItems = useCallback(async (cursor = null, isRefresh = false) => {
        setLoading(true);
        setError(null);
        try {
            const params = { limit: PAGE_LIMIT };
            if (cursor) {
                params.cursor = cursor;
            }

            const res = await axios.get(initialUrl, { params });
            const { items: newItems, nextCursor: newNextCursor } = res.data;

            setItems(prev => isRefresh ? newItems : [...prev, ...newItems]);
            setNextCursor(newNextCursor);
            setHasMore(!!newNextCursor);
        } catch (err) {
            console.error(err);
            setError(err);
        } finally {
            setLoading(false);
        }
    }, [initialUrl, PAGE_LIMIT]);

    // Initial load
    useEffect(() => {
        fetchItems(null, true);
    }, [fetchItems]);

    const loadMore = useCallback(() => {
        if (!loading && hasMore && nextCursor) {
            fetchItems(nextCursor);
        }
    }, [loading, hasMore, nextCursor, fetchItems]);

    const lastItemElementRef = useCallback(node => {
        if (loading) return;
        if (observer.current) observer.current.disconnect();

        observer.current = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting && hasMore) {
                loadMore();
            }
        });

        if (node) observer.current.observe(node);
    }, [loading, hasMore, loadMore]);

    return { items, loading, error, hasMore, lastItemElementRef, refresh: () => fetchItems(null, true) };
}
