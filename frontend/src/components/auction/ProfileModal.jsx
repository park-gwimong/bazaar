import React, { useState } from 'react';
import { api, errorMessage } from '../../api';
import { useToast } from '../common/Toast';
import { Modal } from '../common/Modal';
import MyDonorSection from './MyDonorSection';

export default function ProfileModal({ user, onRenamed, onLoggedOut, onClose }) {
    const toast = useToast();
    const [name, setName] = useState(user.name);
    const [renameError, setRenameError] = useState('');
    const [saving, setSaving] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [donorSaving, setDonorSaving] = useState(false);
    const rename = async (event) => {
        event.preventDefault();
        if (saving || !name.trim()) return;
        setSaving(true);
        setRenameError('');
        try {
            const data = await api.rename(name);
            onRenamed(data.user);
            setName(data.user.name);
            toast.success('이름을 변경했습니다.');
        } catch (err) {
            setRenameError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };
    const logout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        try {
            await api.logout();
            onLoggedOut();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setLoggingOut(false);
        }
    };
    const busy = saving || loggingOut || donorSaving;
    return (
        <Modal title="내 정보" onClose={busy ? () => {} : onClose} closeDisabled={busy}>
            <div className="flex items-center gap-3 mb-6"><span className="avatar">{user.name.charAt(0)}</span><div><p className="font-bold">{user.name} 님</p><p className="text-sm text-gray-500">함께해 주셔서 고마워요</p></div></div>
            <MyDonorSection user={user} onBusyChange={setDonorSaving} />
            <form noValidate onSubmit={rename} className="mb-6" aria-busy={saving}>
                <label htmlFor="profile-name" className="field-label">로그인 이름 변경</label>
                <div className="flex gap-2"><input id="profile-name" value={name} maxLength={20} disabled={busy} onChange={(event) => setName(event.target.value)} className="field" aria-invalid={!!renameError} aria-describedby={renameError ? 'rename-error' : 'rename-help'} /><button disabled={busy || !name.trim() || name.trim() === user.name} className="btn btn-soft shrink-0">{saving ? '저장 중' : '저장'}</button></div>
                <p id="rename-help" className="field-help">다음 로그인부터 변경한 이름과 기존 PIN을 사용해주세요.</p>
                {renameError && <p id="rename-error" className="field-error" role="alert">{renameError}</p>}
            </form>
            <button onClick={logout} disabled={busy} className="btn btn-secondary w-full">{loggingOut ? '나가는 중...' : '이 기기에서 나가기'}</button>
        </Modal>
    );
}
