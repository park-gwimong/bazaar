import React, { useLayoutEffect, useRef, useState } from 'react';
import { formatNumber } from '../../lib/format';

const formatDigits = (value) => /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : value;

/** Keep the form value unformatted; commas and the won suffix are presentation only. */
export default function WonInput({ value, onChange, max = 999999, className = '', ...props }) {
    const input = useRef(null);
    const [caret, setCaret] = useState(null);
    const raw = String(value ?? '');
    const displayed = formatDigits(raw);
    const message = raw && !/^\d+$/.test(raw) ? '금액은 0 이상의 정수로 입력해주세요.'
        : Number(raw) > max ? `${formatNumber(max)}원 이하로 입력해주세요.` : '';

    useLayoutEffect(() => {
        input.current.setCustomValidity(message);
    }, [message]);
    useLayoutEffect(() => {
        if (!caret || document.activeElement !== input.current) return;
        let position = Math.min(caret.position, displayed.length);
        if (/^\d*$/.test(raw)) {
            position = 0;
            let digits = 0;
            while (position < displayed.length && digits < caret.digits) {
                if (/\d/.test(displayed[position])) digits += 1;
                position += 1;
            }
        }
        input.current.setSelectionRange(position, position);
    }, [displayed, raw, caret]);

    const change = (event) => {
        const text = event.target.value;
        const position = event.target.selectionStart ?? text.length;
        // Allow pasting a displayed won amount, but keep decimals, negatives and exponents invalid.
        const clean = text.replace(/[,\s₩원]/g, '');
        const next = /^\d*$/.test(clean) ? clean.replace(/^0+(?=\d)/, '') : clean;
        const removedZeros = clean.length - next.length;
        setCaret({ position, digits: Math.max(0, text.slice(0, position).replace(/\D/g, '').length - removedZeros) });
        onChange(next);
    };

    return <div className="relative">
        <input {...props} ref={input} type="text" inputMode="numeric" autoComplete="off" value={displayed} onChange={change} className={`field pr-12 text-right font-mono font-semibold ${className}`} />
        <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500">원</span>
    </div>;
}
