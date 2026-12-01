import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatDate, formatWon } from '../../lib/format';
import { socket } from '../../lib/socket';
import { groupWinsByPaymentDestination } from '../../lib/settlement';
import { ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';
import Icon from '../common/Icon';

function PaymentBadge({ user }) {
    if (user.total === 0) return <span className="text-gray-400">-</span>;
    if (user.unpaidAmount === 0) return <span className="badge badge-green">입금 완료</span>;
    if (user.paidAmount > 0) return <span className="badge badge-amber">일부 입금</span>;
    return <span className="badge badge-red">미입금</span>;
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

    const setPaid = async (user, paid, item) => {
        if (paymentPending.current) return;
        paymentPending.current = true;
        setPaying(true);
        try {
            if (item) await api.admin.setAuctionPaid(item.auctionId, paid);
            else await api.admin.setUserPaid(user.id, paid);
            setPaymentTarget(null);
            toast.success(paid ? `${user.name} 님의 입금을 확인했습니다.` : '입금 확인을 취소했습니다.');
            await load();
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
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
        .filter((user) => !unpaidOnly || user.unpaidAmount > 0);
    const totals = users.reduce(
        (sum, user) => ({ total: sum.total + user.total, paid: sum.paid + user.paidAmount, unpaid: sum.unpaid + user.unpaidAmount }),
        { total: 0, paid: 0, unpaid: 0 }
    );

    return (
        <div className="space-y-4">
            {errorNotice}
            <p className="notice"><Icon name="info" size={18} className="shrink-0" />통장 입금 내역을 확인한 뒤 ‘입금 확인’을 눌러주세요. 물품별로 확인하거나 참가자의 전체 금액을 한 번에 확인할 수 있어요.</p>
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
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                    <div className="relative w-full md:max-w-xs"><Icon name="search" className="absolute left-4 top-3.5 text-gray-500" />
                    <input ref={searchInput}
                        placeholder="이름 검색"
                        aria-label="이름 검색"
                        className="field pl-11 pr-12"
                        value={search}
                        onChange={(event) => { setSearch(event.target.value); setVisibleCount(20); }}
                    />
                    {search && <button type="button" onClick={() => { setSearch(''); setVisibleCount(20); searchInput.current.focus(); }} className="icon-button absolute right-1 top-0.5" aria-label="이름 검색 지우기"><Icon name="close" size={17} /></button>}</div>
                    <label className="flex items-center gap-2 text-sm min-h-[44px]">
                        <input type="checkbox" checked={unpaidOnly} onChange={(event) => { setUnpaidOnly(event.target.checked); setVisibleCount(20); }} />
                        미입금자만 보기
                    </label>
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
                                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                    <div className="text-right">
                                        <p className="font-mono font-bold text-blue-600">{formatWon(user.total)}</p>
                                        {user.paidAmount > 0 && user.unpaidAmount > 0 && (
                                            <p className="text-xs text-red-600 font-mono">미입금 {formatWon(user.unpaidAmount)}</p>
                                        )}
                                    </div>
                                    <PaymentBadge user={user} />
                                </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {user.unpaidAmount > 0 && (
                                        <button disabled={paying} onClick={() => setPaymentTarget({ user, paid: true })} className="btn btn-primary px-3">
                                            전체 입금 확인
                                        </button>
                                    )}
                                    {user.paidAmount > 0 && (
                                        <button disabled={paying} onClick={() => setPaymentTarget({ user })} className="btn btn-secondary px-3">
                                            전체 확인 취소
                                        </button>
                                    )}
                                    <button onClick={() => setResetTarget(user)} className="btn btn-ghost px-3 sm:ml-auto">
                                        PIN 초기화
                                    </button>
                                </div>
                                {user.wonItems.length === 0 ? <p className="text-sm text-gray-500">낙찰 내역이 없어요.</p> : <details open>
                                    <summary className="cursor-pointer text-sm font-semibold py-2">낙찰 {user.wonItems.length}건 · 물품별 입금 현황</summary>
                                    <div className="mt-2 space-y-3">{groupWinsByPaymentDestination(user.wonItems).map((group) => <div key={group.key} className="bg-gray-50 rounded-2xl p-4">
                                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b">
                                            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-bold text-sm break-words">{group.donor?.donationMode === 'BENEFICIARY' ? group.name : `기부자 ${group.name}`}</p><span className={`badge ${group.donor?.donationMode ? 'badge-blue' : 'badge-amber'}`}>{!group.donor?.donationMode ? '기부 정보 미설정' : group.donor.donationMode === 'SELF' ? '자체 기부' : '기부처에 기부'}</span></div>
                                                {group.donor?.donationMode === 'BENEFICIARY' && <p className="text-sm text-gray-600 mt-1 break-words">기부처: {group.donor.beneficiary || '운영 설정에서 등록 예정'}</p>}
                                                <p className="text-sm text-gray-600 mt-1 break-all">{group.donor?.bankAccount ? `${group.donor.bankAccount.bank} ${group.donor.bankAccount.account} · ${group.donor.bankAccount.holder}` : group.donor?.donationMode === 'BENEFICIARY' ? '운영 설정에서 공통 입금 계좌를 등록해주세요.' : '기부자 메뉴에서 입금 계좌를 등록해주세요.'}</p>
                                            </div>
                                            <p className="text-sm text-gray-500 shrink-0">미입금 <strong className="font-mono text-primary">{formatWon(group.unpaid)}</strong></p>
                                        </div>
                                    <ul className="divide-y">
                                        {group.items.map((item) => <li key={item.auctionId} className="py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                                            <div className="min-w-0 flex-1"><p className="text-sm font-semibold break-words">{item.title}</p><p className="text-xs text-gray-500 mt-1 break-words">기부자 {item.provider}</p><p className="text-xs text-gray-500 mt-1">{item.paidAt ? `입금 확인 · ${formatDate(item.paidAt)}` : '아직 입금이 확인되지 않았어요.'}</p></div>
                                            <div className="flex items-center justify-between gap-3"><span className="font-mono font-bold text-sm">{formatWon(item.price)}</span><button disabled={paying} className={`btn px-3 ${item.paid ? 'btn-secondary' : 'btn-soft'}`} aria-label={`${user.name} ${item.title} ${item.paid ? '입금 확인 취소' : '입금 확인'}`} onClick={() => item.paid ? setPaymentTarget({ user, item }) : setPaid(user, true, item)}>{item.paid ? <><Icon name="check" size={16} />확인 취소</> : '입금 확인'}</button></div>
                                        </li>)}
                                    </ul>
                                    </div>)}</div>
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
            {paymentTarget && <ConfirmModal title={paymentTarget.paid ? '전체 입금 확인' : '입금 확인 취소'} confirmLabel={paymentTarget.paid ? '전체 확인' : '확인 취소'} onClose={() => setPaymentTarget(null)} onConfirm={() => setPaid(paymentTarget.user, !!paymentTarget.paid, paymentTarget.item)}>
                {paymentTarget.paid ? <><b>{paymentTarget.user.name}</b> 님이 아래 입금처별 계좌에 입금한 내역을 모두 확인했나요?<ul className="mt-3 space-y-3">{groupWinsByPaymentDestination(paymentTarget.user.wonItems).filter((group) => group.unpaid > 0).map((group) => <li key={group.key}><p className="font-semibold">{group.name} · {formatWon(group.unpaid)}</p><p className="text-sm break-all">{group.donor?.bankAccount ? `${group.donor.bankAccount.bank} ${group.donor.bankAccount.account} · ${group.donor.bankAccount.holder}` : '계좌 미등록 · 실제 입금 내역을 확인해주세요.'}</p></li>)}</ul></> : <><b>{paymentTarget.user.name}</b> 님의 {paymentTarget.item ? `‘${paymentTarget.item.title}’` : '전체 낙찰 내역'}을 미입금 상태로 되돌릴까요? 실제 계좌 이체나 환불은 이루어지지 않습니다.</>}
            </ConfirmModal>}
        </div>
    );
}
