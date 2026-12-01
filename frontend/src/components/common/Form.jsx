import React, { useId, useRef, useState } from 'react';
import { errorMessage } from '../../api';

/** Retains native constraints while presenting validation inside the application. */
export default function Form({ children, onSubmit, className = '', noValidate = true, disabled = false }) {
    const errorId = useId();
    const invalid = useRef(null);
    const inFlight = useRef(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const clearError = () => {
        if (invalid.current) {
            const { element, description } = invalid.current;
            element.removeAttribute('aria-invalid');
            if (description) element.setAttribute('aria-describedby', description);
            else element.removeAttribute('aria-describedby');
            invalid.current = null;
        }
        setError('');
    };
    const submit = async (event) => {
        event.preventDefault();
        if (inFlight.current || disabled) return;
        clearError();
        const field = Array.from(event.currentTarget.elements).find((element) => element.willValidate && (!element.validity.valid || (element.required && !element.value.trim())));
        if (field) {
            const label = field.labels?.[0]?.textContent || field.getAttribute('aria-label') || '입력값';
            const message = field.validity.customError ? `${label}: ${field.validationMessage}` : field.validity.rangeUnderflow ? `${label}: ${field.min} 이상으로 입력해주세요.` : field.validity.rangeOverflow ? `${label}: ${field.max} 이하로 입력해주세요.` : field.validity.stepMismatch || field.validity.badInput ? `${label}: 올바른 숫자를 입력해주세요.` : `${label} 항목을 확인해주세요.`;
            invalid.current = { element: field, description: field.getAttribute('aria-describedby') };
            field.setAttribute('aria-invalid', 'true');
            field.setAttribute('aria-describedby', errorId);
            setError(message);
            field.focus();
            return;
        }
        inFlight.current = true;
        setPending(true);
        try { await onSubmit(event); } catch (err) { setError(errorMessage(err)); } finally { inFlight.current = false; setPending(false); }
    };
    return (
        <form noValidate={noValidate} onSubmit={submit} onInput={clearError} className={className} aria-busy={pending}>
            <fieldset disabled={pending || disabled} className="min-w-0 space-y-4">{children}</fieldset>
            {error && <p id={errorId} role="alert" className="field-error">{error}</p>}
            {pending && <p className="text-sm text-primary mt-2" role="status">처리하고 있어요...</p>}
        </form>
    );
}
