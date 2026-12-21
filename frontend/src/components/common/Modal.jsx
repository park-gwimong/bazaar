import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

/** Native modal semantics provide background isolation and keyboard focus containment. */
export function Modal({ title, onClose, children, closeDisabled = false }) {
    const dialog = useRef(null);
    const titleId = useId();
    useEffect(() => {
        const node = dialog.current;
        const previouslyFocused = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        node.showModal();
        document.body.style.overflow = 'hidden';
        return () => {
            node.close();
            document.body.style.overflow = previousOverflow;
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, []);

    const closeOnBackdrop = (event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    };

    const trapFocus = (event) => {
        if (event.key !== 'Tab') return;
        const targets = Array.from(dialog.current.querySelectorAll('button, a[href], input, select, textarea, [tabindex]'))
            .filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
        const first = targets[0];
        const last = targets[targets.length - 1];
        if (!first) {
            event.preventDefault();
            dialog.current.focus();
        } else if (event.shiftKey && (document.activeElement === first || !targets.includes(document.activeElement))) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !targets.includes(document.activeElement))) {
            event.preventDefault();
            first.focus();
        }
    };

    return createPortal(
        <dialog ref={dialog} tabIndex={-1} className="dialog" aria-labelledby={titleId} onKeyDown={trapFocus} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={closeOnBackdrop}>
            <div className="dialog-heading"><h2 id={titleId} className="text-2xl font-bold">{title}</h2><button type="button" onClick={onClose} disabled={closeDisabled} className="icon-button" aria-label="닫기"><Icon name="close" /></button></div>
            <div className="dialog-content">{children}</div>
        </dialog>,
        document.body
    );
}

export function ConfirmModal({ title, children, confirmLabel = '확인', cancelLabel = '취소', danger = false, confirmDisabled = false, onConfirm, onClose }) {
    const [pending, setPending] = useState(false);
    const confirm = async () => {
        if (pending || confirmDisabled) return;
        setPending(true);
        try { await onConfirm(); } finally { setPending(false); }
    };
    return (
        <Modal title={title} onClose={pending ? () => {} : onClose} closeDisabled={pending}>
            <div className="text-gray-600 mb-7 text-sm leading-relaxed">{children}</div>
            <div className="flex gap-2 justify-end">
                <button onClick={onClose} disabled={pending} className="btn btn-secondary">{cancelLabel}</button>
                <button onClick={confirm} disabled={pending || confirmDisabled} aria-busy={pending} className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{pending ? '처리 중...' : confirmLabel}</button>
            </div>
        </Modal>
    );
}
