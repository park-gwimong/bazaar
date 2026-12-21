import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import { socket } from '../lib/socket';

export default function useSettlement(userId) {
    const [result, setResult] = useState(null);
    const load = useRef(null);
    const reload = useCallback(() => load.current?.(), []);

    useEffect(() => {
        setResult(null);
        if (!userId) return undefined;

        let requestId = 0;
        load.current = async () => {
            const id = ++requestId;
            try {
                const settlement = await api.getSettlement();
                if (id === requestId) setResult({ userId, settlement, error: '' });
            } catch (err) {
                if (id === requestId) setResult((previous) => ({
                    userId,
                    settlement: previous?.userId === userId ? previous.settlement : null,
                    error: errorMessage(err),
                }));
            }
        };
        reload();
        const visible = () => { if (document.visibilityState === 'visible') reload(); };
        const closed = (snapshot) => { if (snapshot.event?.type === 'end') reload(); };
        socket.on('settlement:update', reload);
        socket.on('connect', reload);
        socket.on('auction:snapshot', closed);
        document.addEventListener('visibilitychange', visible);
        return () => {
            requestId += 1;
            load.current = null;
            socket.off('settlement:update', reload);
            socket.off('connect', reload);
            socket.off('auction:snapshot', closed);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [userId, reload]);

    // A different account can render before the old effect has been cleaned up.
    const current = result?.userId === userId ? result : null;
    return { settlement: current?.settlement ?? null, error: current?.error || '', reload };
}
