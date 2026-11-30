import React, { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatWon } from '../../lib/format';
import { ConfirmModal } from '../common/Modal';
import { useToast } from '../common/Toast';

function PaymentBadge({ user }) {
    if (user.total === 0) return <span className="text-gray-400">-</span>;
    if (user.unpaidAmount === 0) return <span className="px-2 py-1 rounded text-xs font-bold bg-green-100 text-green-700">입금 완료</span>;
    if (user.paidAmount > 0) return <span className="px-2 py-1 rounded text-xs font-bold bg-yellow-100 text-yellow-800">일부 입금</span>;
    return <span className="px-2 py-1 rounded text-xs font-bold bg-red-100 text-red-700">미입금</span>;
}

export default function UsersTab({ state }) {
    const toast = useToast();
    const [users, setUsers] = useState(null);
    const [search, setSearch] = useState('');
    const [unpaidOnly, setUnpaidOnly] = useState(false);
    const [resetTarget, setResetTarget] = useState(null);

    const load = useCallback(
        () => api.admin.getUsers().then((data) => setUsers(data.users)).catch((err) => toast.error(errorMessage(err))),
        [toast]
    );

    // Reload whenever an auction closes (the total changes) as well as on first render.
    useEffect(() => {
        load();
    }, [load, state.totalDonation]);

    const setPaid = async (user, paid) => {
        try {
            await api.admin.setUserPaid(user.id, paid);
            await load();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const resetPin = async () => {
        const user = resetTarget;
        setResetTarget(null);
        try {
            await api.admin.resetUserPin(user.id);
            toast.success(`${user.name} 님의 PIN을 초기화했습니다.`);
            await load();
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    if (!users) return <p className="text-gray-500">불러오는 중...</p>;

    const visible = users
        .filter((user) => user.name.toLowerCase().includes(search.trim().toLowerCase()))
        .filter((user) => !unpaidOnly || user.unpaidAmount > 0);
    const totals = users.reduce(
        (sum, user) => ({ total: sum.total + user.total, paid: sum.paid + user.paidAmount, unpaid: sum.unpaid + user.unpaidAmount }),
        { total: 0, paid: 0, unpaid: 0 }
    );

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
                {[
                    ['낙찰 총액', totals.total, 'text-gray-900'],
                    ['입금 확인', totals.paid, 'text-green-600'],
                    ['미입금', totals.unpaid, 'text-red-600'],
                ].map(([title, amount, color]) => (
                    <div key={title} className="bg-white p-4 rounded shadow">
                        <p className="text-xs text-gray-500 font-bold">{title}</p>
                        <p className={`font-mono font-bold text-base md:text-xl ${color}`}>{formatWon(amount)}</p>
                    </div>
                ))}
            </div>

            <div className="bg-white p-4 md:p-6 rounded shadow space-y-4">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                    <input
                        placeholder="이름 검색"
                        aria-label="이름 검색"
                        className="border p-2 rounded w-full md:max-w-xs"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={unpaidOnly} onChange={(event) => setUnpaidOnly(event.target.checked)} />
                        미입금자만 보기
                    </label>
                    <a
                        href={api.admin.settlementCsvUrl}
                        className="md:ml-auto bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded text-sm font-bold text-center"
                    >
                        정산표 내려받기 (CSV)
                    </a>
                </div>

                {visible.length === 0 ? (
                    <p className="text-gray-500 py-6 text-center">조건에 맞는 참가자가 없습니다.</p>
                ) : (
                    <ul className="divide-y">
                        {visible.map((user) => (
                            <li key={user.id} className="py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
                                <div className="md:w-48 min-w-0">
                                    <p className="font-bold truncate">{user.name}</p>
                                    {!user.hasPin && <p className="text-xs text-orange-600">PIN 미설정</p>}
                                </div>

                                <div className="flex-1 min-w-0 text-sm text-gray-600">
                                    {user.wonItems.length === 0 ? (
                                        <span className="text-gray-400">낙찰 없음</span>
                                    ) : (
                                        <details>
                                            <summary className="cursor-pointer hover:text-black">낙찰 {user.wonItems.length}건</summary>
                                            <ul className="mt-2 bg-gray-50 p-2 rounded space-y-1">
                                                {user.wonItems.map((item) => (
                                                    <li key={item.auctionId} className="flex justify-between gap-2">
                                                        <span className="truncate">{item.title}</span>
                                                        <span className="font-mono shrink-0">
                                                            {formatWon(item.price)} {item.paid ? '✅' : ''}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </details>
                                    )}
                                </div>

                                <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                                    <div className="text-right">
                                        <p className="font-mono font-bold text-blue-600">{formatWon(user.total)}</p>
                                        {user.paidAmount > 0 && user.unpaidAmount > 0 && (
                                            <p className="text-xs text-red-600 font-mono">미입금 {formatWon(user.unpaidAmount)}</p>
                                        )}
                                    </div>
                                    <PaymentBadge user={user} />
                                </div>

                                <div className="flex gap-2 shrink-0">
                                    {user.unpaidAmount > 0 && (
                                        <button onClick={() => setPaid(user, true)} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded text-sm font-bold">
                                            입금 확인
                                        </button>
                                    )}
                                    {user.total > 0 && user.unpaidAmount === 0 && (
                                        <button onClick={() => setPaid(user, false)} className="flex-1 bg-gray-200 hover:bg-gray-300 px-3 py-2 rounded text-sm font-bold">
                                            확인 취소
                                        </button>
                                    )}
                                    <button onClick={() => setResetTarget(user)} className="bg-gray-200 hover:bg-gray-300 px-3 py-2 rounded text-sm font-bold">
                                        PIN 초기화
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {resetTarget && (
                <ConfirmModal title="PIN 초기화" confirmLabel="초기화" danger onConfirm={resetPin} onClose={() => setResetTarget(null)}>
                    <b>{resetTarget.name}</b> 님의 PIN을 지웁니다. 이후 이 이름으로 처음 입장하는 사람이 새 PIN을 정하게 되므로,
                    본인이 바로 다시 입장하도록 안내해주세요.
                </ConfirmModal>
            )}
        </div>
    );
}
