import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const ToastContext = createContext(null);

/** `const toast = useToast(); toast.success('저장했습니다'); toast.error('실패했습니다');` */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const show = useCallback((type, message) => {
        const id = `${Date.now()}-${Math.random()}`;
        setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
        setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), type === 'error' ? 5000 : 3000);
    }, []);

    const value = useMemo(
        () => ({ success: (message) => show('success', message), error: (message) => show('error', message) }),
        [show]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="fixed bottom-4 inset-x-0 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none" aria-live="polite">
                <AnimatePresence>
                    {toasts.map((toast) => (
                        <motion.div
                            key={toast.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            role={toast.type === 'error' ? 'alert' : 'status'}
                            className={`max-w-md w-full sm:w-auto px-4 py-3 rounded-xl shadow-2xl text-sm font-bold text-white ${
                                toast.type === 'error' ? 'bg-red-600' : 'bg-neutral-800 border border-neutral-600'
                            }`}
                        >
                            {toast.message}
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </ToastContext.Provider>
    );
}
