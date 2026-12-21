import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatDate, formatWon } from '../../lib/format';
import { socket } from '../../lib/socket';
import { groupWinsByPaymentDestination } from '../../lib/settlement';
import { ConfirmModal } from '../common/Modal';
import PaymentStatusBadge from '../common/PaymentStatusBadge';
import { useToast } from '../common/Toast';
import Icon from '../common/Icon';

function PaymentBadge({ status }) {
    if (status === 'PAID') return <span className="badge badge-green">입금 완료</span>;
    if (status === 'REPORTED') return <span className="badge badge-blue">확인 대기</span>;
    if (status === 'PARTIAL') return <span className="badge badge-amber">일부 입금</span>;
    if (status === 'UNPAID') return <span className="badge badge-red">미입금</span>;
    return <span className="text-gray-400">-</span>;
}

const accountText = ({ bank, account, holder }) => `${bank} ${account} · ${holder}`;

function PaymentDestination({ group }) {
    const { donor, name, unpaid } = group;
    const shared = donor?.donationMode === 'BENEFICIARY';
    const setup = shared ? '운영 설정에서 공통 입금 계좌를 등록해주세요.' : '기부자 메뉴에서 입금 계좌를 등록해주세요.';
    return <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b">
        <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-sm min-w-0">{shared ? name : `기부자 ${name}`}</p>
                <span className={`badge ${donor?.donationMode ? 'badge-blue' : 'badge-amber'}`}>
                    {!donor?.donationMode ? '기부 정보 미설정' : shared ? '기부처에 기부' : '자체 기부'}
                </span>
            </div>
            {shared && <p className="text-sm text-gray-600 mt-1">기부처: {donor.beneficiary || '운영 설정에서 등록 예정'}</p>}
            <p className="text-sm text-gray-600 mt-1 break-all">{donor?.bankAccount ? accountText(donor.bankAccount) : setup}</p>
        </div>
        <p className="text-sm text-gray-500">미입금 <strong className="font-mono text-primary">{formatWon(unpaid)}</strong></p>
    </div>;
}

function BulkPaymentButton({ user, paid, disabled, onSelect }) {
    const candidates = user.wonItems.filter((item) => paid ? item.status !== 'PAID' : item.status === 'PAID');
    const items = candidates.filter((item) => item.adminCanConfirm);
    if (!items.length) return null;

    // Keep the same items for the dialog and the request across live list updates.
    const select = () => onSelect({ user, action: paid ? 'confirm' : 'undo', items, excluded: candidates.length - items.length });
    return <button disabled={disabled} aria-haspopup="dialog" onClick={select} className={`btn px-3 ${paid ? 'btn-primary' : 'btn-secondary'}`}>
        {paid ? '전체 입금 확인' : '전체 확인 취소'}
    </button>;
}

function PaymentItem({ user, item, disabled, onSelect, onConfirm }) {
    const { status, adminCanConfirm, confirmer, confirmedBy } = item;
    const label = `${user.name} ${item.title}`;
    return <li className="py-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{item.title}</p>
            <p className="text-xs text-gray-500 mt-1">기부자 {item.provider}</p>
            {status === 'REPORTED' && item.reportedAt && <p className="text-xs text-gray-500 mt-1">입금했다고 알림 · {formatDate(item.reportedAt)}</p>}
            {status === 'PAID' && item.paidAt && <p className="text-xs text-gray-500 mt-1">입금 확인 · {formatDate(item.paidAt)}</p>}
            {status === 'PAID' ? (
                <p className="text-sm text-gray-600 mt-1">{confirmedBy === null ? '운영자가 확인' : `${confirmedBy} 님이 확인`}</p>
            ) : !adminCanConfirm && (
                <p className="text-sm text-gray-600 mt-1">{confirmer.role === 'DONOR' ? '기부자' : '담당자'} {confirmer.name} 님 확인 대기</p>
            )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
            <strong className="font-mono text-sm">{formatWon(item.price)}</strong>
            <PaymentStatusBadge status={status} />
        </div>
        {adminCanConfirm && <div className="flex flex-wrap justify-end gap-2">
            {status === 'REPORTED' && <button disabled={disabled} className="btn btn-secondary px-3" aria-label={`${label} 아직 안 들어왔어요`} aria-haspopup="dialog" onClick={() => onSelect({ user, item, action: 'return' })}>
                아직 안 들어왔어요
            </button>}
            {status === 'PAID' ? (
                <button disabled={disabled} className="btn btn-secondary px-3" aria-label={`${label} 입금 확인 취소`} aria-haspopup="dialog" onClick={() => onSelect({ user, item, action: 'undo' })}>
                    <Icon name="check" size={16} />확인 취소
                </button>
            ) : (
                <button disabled={disabled} className="btn btn-soft px-3" aria-label={`${label} 입금 확인`} onClick={() => onConfirm({ user, item, action: 'confirm' })}>
                    입금 확인
                </button>
            )}
        </div>}
    </li>;
}

const paymentDialogs = {
    confirm: { title: '전체 입금 확인', confirmLabel: '전체 확인', question: '아래 입금처별 계좌에 입금한 내역을 모두 확인했나요?' },
    return: { title: '아직 안 들어왔어요', confirmLabel: '아직 안 들어왔어요', question: '입금이 확인되지 않았다고 낙찰자에게 알릴까요?' },
    undo: { title: '입금 확인 취소', confirmLabel: '확인 취소', question: '입금 확인을 취소할까요? 실제 계좌 이체나 환불은 이루어지지 않습니다.' },
};

function PaymentModal({ target, onConfirm, onClose }) {
    const { user, action, item, items, excluded } = target;
    const { title, confirmLabel, question } = paymentDialogs[action];
    return <ConfirmModal title={title} confirmLabel={confirmLabel} onClose={onClose} onConfirm={() => onConfirm(target)}>
        <p className="font-bold mb-2">{user.name} 님</p>
        {item && <p className="mb-2">{item.title} · {formatWon(item.price)}</p>}
        <p>{question}</p>
        {items && <ul className="mt-3 space-y-3">
            {groupWinsByPaymentDestination(items).map((group) => <li key={group.key}>
                <p className="font-semibold">{group.name} · {formatWon(group.total)}</p>
                <p className="text-sm break-all">{group.donor?.bankAccount ? accountText(group.donor.bankAccount) : '계좌 미등록 · 실제 입금 내역을 확인해주세요.'}</p>
            </li>)}
        </ul>}
        {excluded > 0 && <p className="notice mt-4">받는 분이 직접 확인하는 {excluded}건은 제외돼요.</p>}
    </ConfirmModal>;
}

export default function UsersTab({ state }) {
    const toast = useToast();
    const [users, setUsers] = useState(null);
    const [loadError, setLoadError] = useState('');
    const loadId = useRef(0);
    const [search, setSearch] = useState('');
    const searchInput = useRef(null);
    const [visibleCount, setVisibleCount] = useState(20);
    const [unpaidOnly, setUnpaidOnly] = useState(false);
    const [reportedOnly, setReportedOnly] = useState(false);
    const [resetTarget, setResetTarget] = useState(null);
    const [paymentTarget, setPaymentTarget] = useState(null);
    const [paying, setPaying] = useState(false);
    const paymentPending = useRef(false);

    const load = useCallback(async () => {
        const id = ++loadId.current;
        setLoadError('');
        try {
            const data = await api.admin.getUsers();
            if (id === loadId.current) setUsers(data.users);
        } catch (err) {
            if (id === loadId.current) setLoadError(errorMessage(err));
        }
    }, []);

    // Reload whenever an auction closes (the total changes) as well as on first render.
    useEffect(() => {
        load();
        return () => { loadId.current += 1; };
    }, [load, state.totalDonation]);

    useEffect(() => {
        const visible = () => { if (document.visibilityState === 'visible') load(); };
        const closed = (snapshot) => { if (snapshot.event?.type === 'end') load(); };
        socket.on('settlement:update', load);
        socket.on('connect', load);
        socket.on('auction:snapshot', closed);
        document.addEventListener('visibilitychange', visible);
        return () => {
            socket.off('settlement:update', load);
            socket.off('connect', load);
            socket.off('auction:snapshot', closed);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [load]);

    const updatePayment = async ({ user, action, item, items }) => {
        if (paymentPending.current) return;
        paymentPending.current = true;
        setPaying(true);
        try {
            if (action === 'return') {
                await api.admin.returnPayment(item.auctionId);
                toast.success('입금이 확인되지 않았다고 낙찰자에게 알렸어요.');
            } else {
                const paid = action === 'confirm';
                if (item) await api.admin.setAuctionPaid(item.auctionId, paid);
                else await api.admin.setUserPaid(user.id, paid, items.map((win) => win.auctionId));
                toast.success(paid ? `${user.name} 님의 입금을 확인했습니다.` : '입금 확인을 취소했습니다.');
            }
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setPaymentTarget(null);
            await load();
            paymentPending.current = false;
            setPaying(false);
        }
    };

    const resetPin = async () => {
        const user = resetTarget;
        try {
            await api.admin.resetUserPin(user.id);
            setResetTarget(null);
            toast.success(`${user.name} 님의 PIN을 초기화했습니다.`);
            await load();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const errorNotice = loadError && <div className="notice notice-error flex-wrap"><p role="alert">{loadError}</p><button onClick={load} className="btn btn-secondary">다시 불러오기</button></div>;
    if (!users) return errorNotice || <div className="empty-state" role="status"><span className="loading-spinner" />참가자를 불러오고 있어요</div>;

    const visible = users
        .filter((user) => user.name.toLowerCase().includes(search.trim().toLowerCase()))
        .filter((user) => !unpaidOnly || user.unpaidAmount > 0)
        .filter((user) => !reportedOnly || user.reportedAmount > 0);
    const totals = users.reduce(
        (sum, user) => ({ total: sum.total + user.total, paid: sum.paid + user.paidAmount, unpaid: sum.unpaid + user.unpaidAmount }),
        { total: 0, paid: 0, unpaid: 0 }
    );

    return (
        <div className="space-y-4">
            {errorNotice}
            <p className="notice"><Icon name="info" size={18} className="shrink-0" />자체 기부는 기부자가, 기부처 기부는 담당자가 확인해요. 계정이나 담당자가 없는 건만 여기에서 확인해주세요.</p>
            <div className="grid grid-cols-1 min-[480px]:grid-cols-3 gap-3">
                {[
                    ['낙찰 총액', totals.total, 'text-gray-900'],
                    ['입금 확인', totals.paid, 'text-green-700'],
                    ['미입금', totals.unpaid, 'text-red-600'],
                ].map(([title, amount, color]) => (
                    <div key={title} className="panel p-5">
                        <p className="text-xs text-gray-500 font-bold">{title}</p>
                        <p className={`font-mono font-bold text-base md:text-xl ${color}`}>{formatWon(amount)}</p>
                    </div>
                ))}
            </div>

            <div className="panel p-5 md:p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-3">
                    <div className="relative w-full md:max-w-xs"><Icon name="search" className="absolute left-4 top-3.5 text-gray-500" />
                    <input ref={searchInput}
                        placeholder="이름 검색"
                        aria-label="이름 검색"
                        className="field pl-11 pr-12"
                        value={search}
                        onChange={(event) => { setSearch(event.target.value); setVisibleCount(20); }}
                    />
                    {search && <button type="button" onClick={() => { setSearch(''); setVisibleCount(20); searchInput.current.focus(); }} className="icon-button absolute right-1 top-0.5" aria-label="이름 검색 지우기"><Icon name="close" size={17} /></button>}</div>
                    <div className="flex flex-wrap gap-x-4">
                        <label className="flex items-center gap-2 text-sm min-h-[44px]">
                            <input type="checkbox" checked={unpaidOnly} onChange={(event) => { setUnpaidOnly(event.target.checked); setVisibleCount(20); }} />
                            미입금자만 보기
                        </label>
                        <label className="flex items-center gap-2 text-sm min-h-[44px]">
                            <input type="checkbox" checked={reportedOnly} onChange={(event) => { setReportedOnly(event.target.checked); setVisibleCount(20); }} />
                            확인 대기만 보기
                        </label>
                    </div>
                    <a
                        href={api.admin.settlementCsvUrl}
                        className="btn btn-soft md:ml-auto"
                    >
                        정산표 내려받기 (CSV)
                    </a>
                </div>

                {visible.length === 0 ? (
                    <p className="text-gray-500 py-6 text-center">조건에 맞는 참가자가 없습니다.</p>
                ) : (
                    <ul className="divide-y">
                        {visible.slice(0, visibleCount).map((user) => (
                            <li key={user.id} className="py-5 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold break-words">{user.name}</p>
                                        {!user.hasPin && <p className="text-xs text-orange-600">PIN 미설정</p>}
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                                        <div className="text-right">
                                            <p className="font-mono font-bold text-blue-600">{formatWon(user.total)}</p>
                                            {user.paidAmount > 0 && user.unpaidAmount > 0 && (
                                                <p className="text-xs text-red-600 font-mono">미입금 {formatWon(user.unpaidAmount)}</p>
                                            )}
                                        </div>
                                        <PaymentBadge status={user.paymentStatus} />
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <BulkPaymentButton user={user} paid disabled={paying} onSelect={setPaymentTarget} />
                                    <BulkPaymentButton user={user} paid={false} disabled={paying} onSelect={setPaymentTarget} />
                                    <button onClick={() => setResetTarget(user)} className="btn btn-ghost px-3 sm:ml-auto">
                                        PIN 초기화
                                    </button>
                                </div>
                                {user.wonItems.length === 0 ? <p className="text-sm text-gray-500">낙찰 내역이 없어요.</p> : <details open>
                                    <summary className="cursor-pointer text-sm font-semibold py-2 min-h-[44px]">낙찰 {user.wonItems.length}건 · 물품별 입금 현황</summary>
                                    <div className="mt-2 space-y-3">
                                        {groupWinsByPaymentDestination(user.wonItems).map((group) => (
                                            <div key={group.key} className="bg-gray-50 rounded-2xl p-4">
                                                <PaymentDestination group={group} />
                                                <ul className="divide-y">
                                                    {group.items.map((item) => (
                                                        <PaymentItem key={item.auctionId} user={user} item={item} disabled={paying} onSelect={setPaymentTarget} onConfirm={updatePayment} />
                                                    ))}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </details>}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {visible.length > visibleCount && <button onClick={() => setVisibleCount(visibleCount + 20)} className="btn btn-secondary">참가자 더 보기 ({visibleCount}/{visible.length})</button>}

            {resetTarget && (
                <ConfirmModal title="PIN 초기화" confirmLabel="초기화" danger onConfirm={resetPin} onClose={() => setResetTarget(null)}>
                    <b>{resetTarget.name}</b> 님의 PIN을 지웁니다. 이후 이 이름으로 처음 입장하는 사람이 새 PIN을 정하게 되므로,
                    본인이 바로 다시 입장하도록 안내해주세요.
                </ConfirmModal>
            )}
            {paymentTarget && <PaymentModal target={paymentTarget} onClose={() => setPaymentTarget(null)} onConfirm={updatePayment} />}
        </div>
    );
}
