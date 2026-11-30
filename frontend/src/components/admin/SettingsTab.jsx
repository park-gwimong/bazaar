import React, { useState } from 'react';
import { api, errorMessage } from '../../api';
import { toLocalInputValue } from '../../lib/format';
import { ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';

const input = 'border p-2 rounded w-full';
const label = 'block text-sm font-medium mb-1';
const saveButton = 'bg-black text-white px-4 py-2 rounded font-bold hover:bg-gray-800 disabled:bg-gray-400';

const STATUS_ACTIONS = [
    {
        status: 'LIVE',
        label: '바자회 시작',
        className: 'bg-red-500 hover:bg-red-600',
        confirm: '참가자 입장과 경매가 가능해집니다.',
    },
    {
        status: 'ENDED',
        label: '바자회 종료',
        className: 'bg-gray-800 hover:bg-gray-900',
        confirm: '진행 중인 경매가 있으면 현재 최고 입찰자에게 낙찰 처리되고, 참가자 화면이 종료 안내로 바뀝니다.',
    },
    {
        status: 'SCHEDULED',
        label: '시작 전으로 되돌리기',
        className: 'bg-green-600 hover:bg-green-700',
        confirm: '참가자 화면이 시작 전 카운트다운으로 돌아갑니다. 진행 중인 경매는 낙찰 처리되며, 기존 낙찰 기록은 유지됩니다.',
    },
];

/** A card with its own form state and save button. */
function Section({ title, description, onSave, children }) {
    const toast = useToast();
    const [saving, setSaving] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
            await onSave();
            toast.success('저장했습니다.');
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="bg-white p-6 rounded shadow space-y-4">
            <div>
                <h2 className="text-lg font-bold">{title}</h2>
                {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
            </div>
            {children}
            <button type="submit" disabled={saving} className={saveButton}>
                {saving ? '저장 중...' : '저장'}
            </button>
        </form>
    );
}

export default function SettingsTab({ state }) {
    const toast = useToast();
    const [pendingStatus, setPendingStatus] = useState(null);
    const [event, setEvent] = useState({
        eventTitle: state.eventTitle,
        beneficiary: state.beneficiary,
        startTime: toLocalInputValue(state.startTime),
    });
    const [rules, setRules] = useState({ auctionDuration: state.auctionDuration, bidIncrement: state.bidIncrement });
    const [bank, setBank] = useState(state.bankAccount || { bank: '', account: '', holder: '' });

    const changeStatus = async () => {
        const { status } = pendingStatus;
        setPendingStatus(null);
        try {
            await api.admin.setStatus(status);
            toast.success('바자회 상태를 변경했습니다.');
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    return (
        <div className="max-w-xl space-y-6">
            <div className="bg-white p-6 rounded shadow space-y-4">
                <h2 className="text-lg font-bold">바자회 진행 상태</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {STATUS_ACTIONS.map((action) => (
                        <button
                            key={action.status}
                            onClick={() => setPendingStatus(action)}
                            disabled={state.bazaarStatus === action.status}
                            className={`${action.className} text-white py-3 rounded font-bold disabled:opacity-30 disabled:cursor-not-allowed`}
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
                        beneficiary: event.beneficiary,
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
                    <label className={label} htmlFor="event-beneficiary">기부처 (비워두면 표시하지 않음)</label>
                    <input id="event-beneficiary" className={input} value={event.beneficiary} maxLength={80} placeholder="예: 세이브더칠드런"
                        onChange={(e) => setEvent({ ...event, beneficiary: e.target.value })} />
                </div>
                <div>
                    <label className={label} htmlFor="event-start">시작 예정 시간 (시작 전 카운트다운에 표시)</label>
                    <input id="event-start" type="datetime-local" className={input} value={event.startTime}
                        onChange={(e) => setEvent({ ...event, startTime: e.target.value })} />
                </div>
            </Section>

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

            <Section
                title="입금 계좌"
                description="낙찰자의 프로필 화면에 표시됩니다. 계좌번호를 비워두면 '운영진이 안내' 문구가 나옵니다."
                onSave={() => api.admin.updateSettings({ bankAccount: bank })}
            >
                <div>
                    <label className={label} htmlFor="bank-name">은행명</label>
                    <input id="bank-name" className={input} value={bank.bank} placeholder="예: 하나은행"
                        onChange={(e) => setBank({ ...bank, bank: e.target.value })} />
                </div>
                <div>
                    <label className={label} htmlFor="bank-account">계좌번호</label>
                    <input id="bank-account" className={input} value={bank.account} placeholder="예: 123-456789-12345"
                        onChange={(e) => setBank({ ...bank, account: e.target.value })} />
                </div>
                <div>
                    <label className={label} htmlFor="bank-holder">예금주</label>
                    <input id="bank-holder" className={input} value={bank.holder}
                        onChange={(e) => setBank({ ...bank, holder: e.target.value })} />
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
