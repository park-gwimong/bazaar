import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../../api';
import { Modal } from '../common/Modal';
import Form from '../common/Form';
import { useToast } from '../common/Toast';

export default function LinkDonorModal({ donor, onClose, onChanged }) {
    const [users, setUsers] = useState(null);
    const [userId, setUserId] = useState(donor.ownerUserId || '');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const toast = useToast();
    useEffect(() => {
        let active = true;
        setError('');
        api.admin.getUsers().then((data) => { if (active) setUsers(data.users); }).catch((err) => { if (active) setError(errorMessage(err)); });
        return () => { active = false; };
    }, [attempt]);
    const save = async () => {
        setSaving(true);
        try {
            await api.admin.setDonorOwner(donor.id, userId ? Number(userId) : null);
            toast.success(userId ? '본인 계정을 연결했습니다.' : '계정 연결을 해제했습니다.');
            await onChanged();
            onClose();
        } finally { setSaving(false); }
    };
    return <Modal title="기부자 본인 계정 연결" onClose={saving ? () => {} : onClose} closeDisabled={saving}>
        <p className="text-sm text-gray-600 mb-5"><strong>{donor.name}</strong> 님이 직접 기부 방식과 계좌를 수정할 수 있도록 등록한 계정을 연결해주세요. 연결 전에 본인 이름과 소속을 확인해주세요.</p>
        {error ? <div className="notice notice-error flex-col"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>다시 불러오기</button></div> : users === null ? <p role="status">등록된 계정을 불러오고 있어요...</p> : <Form noValidate onSubmit={save}>
            <div><label htmlFor="donor-owner" className="field-label">본인 계정</label><select id="donor-owner" className="field" value={userId} onChange={(event) => setUserId(event.target.value)}><option value="">연결 안 함</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></div>
            <p className="field-help">목록에 없다면 첫 화면에서 참여자로 먼저 등록하도록 안내해주세요. 계정 하나에는 기부자 한 명을 연결할 수 있어요.</p>
            <div className="flex justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={onClose}>취소</button><button className="btn btn-primary">연결 저장</button></div>
        </Form>}
    </Modal>;
}
