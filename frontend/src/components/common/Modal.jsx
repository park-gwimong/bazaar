import React, { useEffect } from 'react';

/** Light-themed dialog used in the admin dashboard. Closes on Escape or backdrop click. */
export function Modal({ title, onClose, children }) {
    useEffect(() => {
        const onKey = (event) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className="bg-white text-gray-900 rounded-lg p-6 max-w-md w-full shadow-lg max-h-[90vh] overflow-y-auto"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <h3 className="text-lg font-bold mb-4">{title}</h3>
                {children}
            </div>
        </div>
    );
}

/** Asks before a consequential action. */
export function ConfirmModal({ title, children, confirmLabel = '확인', danger = false, onConfirm, onClose }) {
    return (
        <Modal title={title} onClose={onClose}>
            <div className="text-gray-700 mb-6 text-sm leading-relaxed">{children}</div>
            <div className="flex gap-2 justify-end">
                <button onClick={onClose} className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300 font-bold">
                    취소
                </button>
                <button
                    onClick={onConfirm}
                    className={`px-4 py-2 rounded text-white font-bold ${danger ? 'bg-red-500 hover:bg-red-600' : 'bg-blue-600 hover:bg-blue-700'}`}
                >
                    {confirmLabel}
                </button>
            </div>
        </Modal>
    );
}
