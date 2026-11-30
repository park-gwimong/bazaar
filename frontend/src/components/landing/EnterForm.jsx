import React, { useState } from 'react';
import { api, errorMessage } from '../../api';

const inputClass =
    'w-full bg-neutral-900 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-primary transition';

/** Name + 4-digit PIN entry. After the bazaar has ended it doubles as "check my winnings". */
export default function EnterForm({ ended, onEntered }) {
    const [name, setName] = useState('');
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!name.trim()) return setError('이름을 입력해주세요.');
        if (!/^\d{4}$/.test(pin)) return setError('PIN은 숫자 4자리로 입력해주세요.');

        setPending(true);
        setError('');
        try {
            const { user } = await api.enter(name, pin);
            onEntered(user);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-3 text-left">
            <div>
                <label htmlFor="enter-name" className="block text-xs text-gray-400 font-bold mb-1">
                    이름 (실명)
                </label>
                <input
                    id="enter-name"
                    type="text"
                    autoComplete="name"
                    maxLength={20}
                    placeholder="예: 홍길동"
                    className={inputClass}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
            </div>
            <div>
                <label htmlFor="enter-pin" className="block text-xs text-gray-400 font-bold mb-1">
                    PIN (숫자 4자리)
                </label>
                <input
                    id="enter-pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    placeholder="••••"
                    className={`${inputClass} font-mono tracking-[0.5em]`}
                    value={pin}
                    onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                />
                <p className="text-xs text-gray-500 mt-1">
                    처음이라면 직접 정하세요. 다른 기기에서 다시 들어올 때 같은 이름과 PIN을 입력하면 됩니다.
                </p>
            </div>
            {error && <p className="text-red-500 text-sm" role="alert">{error}</p>}
            <button
                type="submit"
                disabled={pending}
                className="w-full bg-primary hover:bg-red-600 text-white font-bold py-3 rounded-lg shadow-lg transition-all disabled:opacity-50"
            >
                {pending ? '확인 중...' : ended ? '내 낙찰 내역 확인하기' : '입장하기'}
            </button>
        </form>
    );
}
