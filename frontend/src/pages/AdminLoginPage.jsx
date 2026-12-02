import React, { useState } from 'react';
import { api, errorMessage } from '../api';
import Icon from '../components/common/Icon';
import SecretInput from '../components/common/SecretInput';

export default function AdminLoginPage({ onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const handleLogin = async (event) => {
        event.preventDefault();
        if (pending) return;
        if (!password) {
            setError('관리자 비밀번호를 입력해주세요.');
            event.currentTarget.elements.namedItem('admin-password').focus();
            return;
        }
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
        <main className="min-h-[100dvh] flex flex-col items-center justify-center p-5">
            <a href="/" className="brand mb-8" aria-label="Bazaar 홈"><span className="brand-mark"><Icon name="heart" size={19} /></span>Bazaar</a>
            <section className="panel w-full max-w-[420px] p-7 sm:p-9">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-5"><Icon name="shield" size={25} /></div>
                <h1 className="text-2xl font-bold">운영자 로그인</h1>
                <p className="text-gray-500 text-sm mt-2 mb-7">따뜻한 나눔을 준비하는 공간이에요.</p>
                <form noValidate onSubmit={handleLogin} className="space-y-5" aria-busy={pending}>
                    <div><label htmlFor="admin-password" className="field-label">관리자 비밀번호</label><SecretInput id="admin-password" name="admin-password" autoComplete="current-password" placeholder="비밀번호를 입력해주세요" value={password} onChange={(event) => setPassword(event.target.value)} aria-invalid={!!error} aria-describedby={error ? 'login-error' : undefined} /></div>
                    {error && <p id="login-error" className="field-error" role="alert">{error}</p>}
                    <button disabled={pending} className="btn btn-primary btn-lg w-full">{pending ? '확인 중...' : '로그인'}</button>
                </form>
            </section>
            <a href="/" className="nav-link mt-5">참가자 화면으로 돌아가기</a>
        </main>
    );
}
