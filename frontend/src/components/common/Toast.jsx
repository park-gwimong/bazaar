import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const viewport = useRef(null);
    const timers = useRef(new Set());
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    useEffect(() => {
        const node = viewport.current;
        if (typeof node.showPopover !== 'function') return;
        if (node.matches(':popover-open')) node.hidePopover();
        if (toasts.length) node.showPopover();
    }, [toasts]);
    const show = useCallback((type, message) => {
        const id = `${Date.now()}-${Math.random()}`;
        setToasts((previous) => [...previous.filter((toast) => toast.message !== message).slice(-2), { id, type, message }]);
        const timer = setTimeout(() => {
            setToasts((previous) => previous.filter((toast) => toast.id !== id));
            timers.current.delete(timer);
        }, type === 'error' ? 5000 : 3000);
        timers.current.add(timer);
    }, []);
    const value = useMemo(() => ({ success: (message) => show('success', message), error: (message) => show('error', message) }), [show]);
    return (
        <ToastContext.Provider value={value}>
            {children}
            <div ref={viewport} popover="manual" className="toast-viewport" aria-live="polite">
                <AnimatePresence>{toasts.map((toast) => <motion.div key={toast.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role={toast.type === 'error' ? 'alert' : 'status'} className="max-w-md px-5 py-4 rounded-2xl shadow-lg text-sm text-white bg-gray-900 flex items-start gap-3"><Icon name={toast.type === 'error' ? 'info' : 'check'} size={20} className="shrink-0" /><span>{toast.message}</span></motion.div>)}</AnimatePresence>
            </div>
        </ToastContext.Provider>
    );
}
