import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../../api';
import { toLocalInputValue } from '../../lib/format';
import { ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';
import Dropdown from '../common/Dropdown';
import Form from '../common/Form';

const input = 'field';
const label = 'field-label';
const saveButton = 'btn btn-primary';

const STATUS_ACTIONS = [
    {
        status: 'LIVE',
        label: '바자회 시작',
        className: 'btn-primary',
        confirm: '참가자 입장과 경매가 가능해집니다.',
    },
    {
        status: 'ENDED',
        label: '바자회 종료',
        className: 'btn-secondary',
        confirm: '진행 중인 경매가 있으면 현재 최고 입찰자에게 낙찰 처리되고, 참가자 화면이 종료 안내로 바뀝니다.',
    },
    {
        status: 'SCHEDULED',
        label: '시작 전으로 되돌리기',
        className: 'btn-secondary',
        confirm: '참가자 화면이 시작 전 카운트다운으로 돌아갑니다. 진행 중인 경매는 낙찰 처리되며, 기존 낙찰 기록은 유지됩니다.',
    },
];

/** A card with its own form state and save button. */
function Section({ title, description, onSave, children, saveLabel = '저장' }) {
    const toast = useToast();
    const [saving, setSaving] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            await onSave();
            toast.success('저장했습니다.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Form noValidate onSubmit={submit} className="panel p-5 sm:p-7">
            <div>
                <h2 className="text-lg font-bold">{title}</h2>
                {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
            </div>
            {children}
            <button type="submit" disabled={saving} className={saveButton}>
                {saving ? '저장 중...' : saveLabel}
            </button>
        </Form>
    );
}

function BeneficiarySettings() {
    const [beneficiary, setBeneficiary] = useState(null);
    const [users, setUsers] = useState([]);
    const [managerId, setManagerId] = useState('');
    const [loadError, setLoadError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        setLoadError('');
        Promise.all([api.admin.getSettings(), api.admin.getUsers()]).then(([{ settings }, { users }]) => {
            if (!active) return;
            setUsers(users);
            setManagerId(settings.beneficiaryManager?.id ?? '');
            setBeneficiary(settings.designatedBeneficiary ?? { name: '', bankAccount: { bank: '', account: '', holder: '' } });
        }).catch((err) => { if (active) setLoadError(errorMessage(err)); });
        return () => { active = false; };
    }, [attempt]);
    if (loadError) return <div className="panel p-5 space-y-3"><h2 className="text-lg font-bold">바자회 지정 기부처</h2><p className="field-error" role="alert">{loadError}</p><button className="btn btn-secondary" onClick={() => setAttempt(attempt + 1)}>기부처 다시 불러오기</button></div>;
    if (!beneficiary) return <div className="panel p-5" role="status">바자회 지정 기부처를 불러오고 있어요...</div>;
    const setBank = (key) => (event) => setBeneficiary({ ...beneficiary, bankAccount: { ...beneficiary.bankAccount, [key]: event.target.value } });
    const save = () => api.admin.updateSettings({
        designatedBeneficiary: beneficiary,
        beneficiaryManagerUserId: managerId ? Number(managerId) : null,
    });
    return <Section title="바자회 지정 기부처" description="‘기부처에 기부’를 선택한 모든 기부자에게 공통으로 적용돼요. 기부자는 방식만 선택하면 됩니다." saveLabel="지정 기부처 저장" onSave={save}>
        <div><label htmlFor="designated-name" className="field-label">지정 기부처 이름</label><input id="designated-name" className="field" value={beneficiary.name} maxLength={80} placeholder="이 바자회에서 기부할 단체명" required onChange={(event) => setBeneficiary({ ...beneficiary, name: event.target.value })} /></div>
        <div className="bg-gray-50 rounded-2xl p-4 sm:p-5 space-y-4">
            <div><h3 className="font-bold">공통 입금 계좌</h3><p className="field-help">기부처 기부 물품을 낙찰받은 참가자에게 안내할 계좌예요.</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label htmlFor="designated-bank" className="field-label">기부처 은행명</label><input id="designated-bank" className="field" value={beneficiary.bankAccount.bank} maxLength={30} required onChange={setBank('bank')} /></div>
                <div><label htmlFor="designated-holder" className="field-label">기부처 예금주</label><input id="designated-holder" className="field" value={beneficiary.bankAccount.holder} maxLength={30} required onChange={setBank('holder')} /></div>
            </div>
            <div><label htmlFor="designated-account" className="field-label">기부처 계좌번호</label><input id="designated-account" className="field font-mono" value={beneficiary.bankAccount.account} maxLength={40} required onChange={setBank('account')} /></div>
        </div>
        <div>
            <label htmlFor="beneficiary-manager" className="field-label">기부처 담당자</label>
            <Dropdown id="beneficiary-manager" aria-describedby="beneficiary-manager-help" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
                <option value="">지정 안 함 (운영자가 확인)</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </Dropdown>
            <p id="beneficiary-manager-help" className="field-help">담당자를 지정하면 기부처 계좌의 입금은 담당자만 확인할 수 있어요.</p>
        </div>
    </Section>;
}

export default function SettingsTab({ state }) {
    const toast = useToast();
    const [pendingStatus, setPendingStatus] = useState(null);
    const [event, setEvent] = useState({
        eventTitle: state.eventTitle,
        startTime: toLocalInputValue(state.startTime),
    });
    const [rules, setRules] = useState({ auctionDuration: state.auctionDuration, bidIncrement: state.bidIncrement });

    const changeStatus = async () => {
        const { status } = pendingStatus;
        try {
            await api.admin.setStatus(status);
            setPendingStatus(null);
            toast.success('바자회 상태를 변경했습니다.');
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    return (
        <div className="max-w-2xl space-y-6">
            <div className="panel p-5 sm:p-7 space-y-4">
                <h2 className="text-lg font-bold">바자회 진행 상태</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {STATUS_ACTIONS.map((action) => (
                        <button
                            key={action.status}
                            onClick={() => setPendingStatus(action)}
                            disabled={state.bazaarStatus === action.status}
                            className={`btn ${action.className} px-3 py-3`}
                        >
                            {action.label}
                        </button>
                    ))}
                </div>
            </div>

            <Section
                title="행사 정보"
                onSave={() =>
                    api.admin.updateSettings({
                        eventTitle: event.eventTitle,
                        ...(event.startTime ? { startTime: new Date(event.startTime).toISOString() } : {}),
                    })
                }
            >
                <div>
                    <label className={label} htmlFor="event-title">행사명</label>
                    <input id="event-title" className={input} value={event.eventTitle} maxLength={80} required
                        onChange={(e) => setEvent({ ...event, eventTitle: e.target.value })} />
                </div>
                <div>
                    <label className={label} htmlFor="event-start">시작 예정 시간 (시작 전 카운트다운에 표시)</label>
                    <input id="event-start" type="datetime-local" className={input} value={event.startTime}
                        onChange={(e) => setEvent({ ...event, startTime: e.target.value })} />
                </div>
            </Section>

            <BeneficiarySettings />

            <Section
                title="경매 규칙"
                description="다음에 시작하는 경매부터 적용됩니다. 마감 5초 전 입찰은 자동으로 5초 연장됩니다."
                onSave={() =>
                    api.admin.updateSettings({
                        auctionDuration: Number(rules.auctionDuration),
                        bidIncrement: Number(rules.bidIncrement),
                    })
                }
            >
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className={label} htmlFor="rule-duration">경매 시간 (초)</label>
                        <input id="rule-duration" type="number" min={10} max={3600} className={input} value={rules.auctionDuration} required
                            onChange={(e) => setRules({ ...rules, auctionDuration: e.target.value })} />
                    </div>
                    <div>
                        <label className={label} htmlFor="rule-increment">최소 인상폭 (원)</label>
                        <input id="rule-increment" type="number" min={1} max={100000} className={input} value={rules.bidIncrement} required
                            onChange={(e) => setRules({ ...rules, bidIncrement: e.target.value })} />
                    </div>
                </div>
            </Section>

            {pendingStatus && (
                <ConfirmModal
                    title={pendingStatus.label}
                    confirmLabel={pendingStatus.label}
                    danger={pendingStatus.status !== 'LIVE'}
                    onConfirm={changeStatus}
                    onClose={() => setPendingStatus(null)}
                >
                    {pendingStatus.confirm}
                </ConfirmModal>
            )}
        </div>
    );
}
