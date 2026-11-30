import React, { useState } from 'react';
import { api, errorMessage } from '../api';

export default function AdminLoginPage({ onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    const handleLogin = async (event) => {
        event.preventDefault();
        setPending(true);
        setError('');
        try {
            await api.admin.login(password);
            await onLogin();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    };

    return (
        <div className="min-h-screen bg-black flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-neutral-900 p-8 rounded-xl border border-neutral-800">
                <h2 className="text-2xl font-bold text-white mb-6">관리자 로그인</h2>
                <form onSubmit={handleLogin} className="space-y-4">
                    <input
                        type="password"
                        placeholder="비밀번호"
                        aria-label="관리자 비밀번호"
                        autoFocus
                        className="w-full bg-black border border-neutral-700 rounded p-3 text-white"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                    />
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button disabled={pending} className="w-full bg-white text-black font-bold py-3 rounded disabled:opacity-50">
                        {pending ? '확인 중...' : '로그인'}
                    </button>
                </form>
            </div>
        </div>
    );
}
