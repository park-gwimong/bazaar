import React, { useState } from 'react';
import Icon from './Icon';

export default function SecretInput({ className = '', ...props }) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="relative">
            <input {...props} type={visible ? 'text' : 'password'} className={`field pr-14 ${className}`} />
            <button type="button" className="icon-button absolute right-1 top-1" aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'} aria-pressed={visible} onClick={() => setVisible(!visible)}>
                <Icon name={visible ? 'eyeOff' : 'eye'} />
            </button>
        </div>
    );
}
