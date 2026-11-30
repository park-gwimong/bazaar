import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { socket } from '../lib/socket';

/**
 * The single source of truth for the UI, mirrored from the server.
 *
 * - Loads the full state on mount, whenever the socket (re)connects, and whenever the tab
 *   becomes visible again — so a phone that slept or changed networks catches up immediately.
 * - Applies the complete snapshots the server pushes; nothing is patched together client-side.
 * - Tracks `clockOffset` (server clock minus device clock) so countdowns ignore a wrong device clock.
 */
export default function useBazaarState() {
    const [state, setState] = useState(null);
    const [lastEvent, setLastEvent] = useState(null);
    const [failed, setFailed] = useState(false);

    const apply = useCallback((incoming) => {
        const { event, ...data } = incoming;
        setState((prev) => {
            // Ignore payloads older than what we already show (a slow response racing a push).
            if (prev && data.serverTime < prev.serverTime) {
                return 'currentUser' in data ? { ...prev, currentUser: data.currentUser, isAdmin: data.isAdmin } : prev;
            }
            return { ...prev, ...data, clockOffset: data.serverTime - Date.now() };
        });
        if (event) setLastEvent({ ...event, at: Date.now() });
    }, []);

    const refresh = useCallback(async () => {
        try {
            apply(await api.getState());
            setFailed(false);
        } catch (err) {
            setFailed(true);
        }
    }, [apply]);

    useEffect(() => {
        refresh();

        const onVisible = () => {
            if (document.visibilityState === 'visible') refresh();
        };

        socket.on('connect', refresh);
        socket.on('settings:update', apply);
        socket.on('auction:snapshot', apply);
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('online', refresh);

        return () => {
            socket.off('connect', refresh);
            socket.off('settings:update', apply);
            socket.off('auction:snapshot', apply);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('online', refresh);
        };
    }, [refresh, apply]);

    const setUser = useCallback((currentUser) => setState((prev) => ({ ...prev, currentUser })), []);

    return { state, lastEvent, failed, refresh, setUser };
}
