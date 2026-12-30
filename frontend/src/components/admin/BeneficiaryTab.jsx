import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../api';
import { formatDate, formatWon } from '../../lib/format';
import { socket } from '../../lib/socket';
import PaymentStatusBadge from '../common/PaymentStatusBadge';

const FILTERS = [
    ['ALL', '전체'], ['REPORTED', '확인 대기'], ['UNPAID', '입금 전'], ['PAID', '입금 확인됨'],
];

function BeneficiaryItems({ items }) {
    return (
        <table aria-label="기부처 낙찰 내역" className="block w-full text-left text-sm [overflow-wrap:anywhere] md:table md:table-fixed">
            <thead className="sr-only md:not-sr-only">
                <tr className="border-b text-gray-600">
                    <th scope="col" className="w-1/4 py-3">물품</th>
                    <th scope="col" className="w-1/6">기부자</th>
                    <th scope="col" className="w-1/6">낙찰자</th>
                    <th scope="col" className="w-1/6 text-right">금액</th>
                    <th scope="col" className="w-1/4 pl-5">상태</th>
                </tr>
            </thead>
            <tbody className="block divide-y md:table-row-group">
                {items.map((item) => (
                    <tr key={item.auctionId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 py-4 md:table-row">
                        <th scope="row" className="text-left font-semibold md:py-4 md:pr-4">{item.title}</th>
                        <td className="col-span-2 md:pr-4">
                            <span aria-hidden="true" className="text-gray-500 md:hidden">기부자 </span>{item.provider}
                        </td>
                        <td className="col-span-2 md:pr-4">
                            <span aria-hidden="true" className="text-gray-500 md:hidden">낙찰자 </span>{item.buyerName}
                        </td>
                        <td className="col-start-2 row-start-1 text-right font-mono font-bold">{formatWon(item.price)}</td>
                        <td className="col-span-2 md:pl-5 md:py-4">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-start">
                                <PaymentStatusBadge status={item.status} />
                                {item.status === 'REPORTED' && item.reportedAt && (
                                    <p className="text-xs text-gray-500">입금 알림 · {formatDate(item.reportedAt)}</p>
                                )}
                                {item.status === 'PAID' && (
                                    <p className="text-xs text-gray-500">{item.confirmedBy ?? '운영자'} · {formatDate(item.paidAt)}</p>
                                )}
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export default function BeneficiaryTab({ state }) {
    const [report, setReport] = useState(null);
    const [loadError, setLoadError] = useState('');
    const loadId = useRef(0);
    const [filter, setFilter] = useState('ALL');
    const [visibleCount, setVisibleCount] = useState(20);

    const load = useCallback(async () => {
        const id = ++loadId.current;
        setLoadError('');
        try {
            const data = await api.admin.getBeneficiaryReport();
            if (id === loadId.current) setReport(data);
        } catch (err) {
            if (id === loadId.current) setLoadError(errorMessage(err));
        }
    }, []);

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

    const errorNotice = loadError && <div className="notice notice-error flex-wrap">
        <p role="alert">{loadError}</p>
        <button onClick={load} className="btn btn-secondary">다시 불러오기</button>
    </div>;
    if (!report) return errorNotice || <div className="empty-state" role="status"><span className="loading-spinner" />기부 내역을 불러오고 있어요</div>;

    const { beneficiary, manager, totals, items } = report;
    const filtered = filter === 'ALL' ? items : items.filter((item) => item.status === filter);
    return (
        <div className="space-y-4">
            {errorNotice}
            <div className="panel p-5 md:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="min-w-0 space-y-1">
                    {beneficiary ? <h2 className="text-lg font-bold">{beneficiary}</h2> : (
                        <p className="notice notice-warning">운영 설정에서 지정 기부처를 등록해주세요.</p>
                    )}
                    <p className="text-sm text-gray-600">담당자: {manager?.name ?? '지정 안 함'}</p>
                </div>
                <a href={api.admin.beneficiaryCsvUrl} className="btn btn-soft sm:shrink-0">기부 내역 내려받기 (CSV)</a>
            </div>

            <dl aria-label="기부처 합계" className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                    ['낙찰 총액', totals.total, 'text-gray-900'],
                    ['입금 확인', totals.paid, 'text-[var(--color-success)]'],
                    ['확인 대기', totals.reported, 'text-primary'],
                    ['입금 전', totals.unpaid, 'text-gold'],
                ].map(([title, amount, color]) => (
                    <div key={title} className="panel p-4 md:p-5">
                        <dt className="text-sm text-gray-600">{title}</dt>
                        <dd className={`font-mono font-bold text-base md:text-xl break-words ${color}`}>{formatWon(amount)}</dd>
                    </div>
                ))}
            </dl>

            <section className="panel p-5 md:p-6 space-y-4" aria-labelledby="beneficiary-list-title">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <h2 id="beneficiary-list-title" className="text-lg font-bold">낙찰 내역 <span className="text-sm text-gray-500 font-normal">{filtered.length}건</span></h2>
                    <div role="group" aria-label="입금 상태 필터" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                        {FILTERS.map(([status, label]) => (
                            <button key={status} aria-pressed={filter === status}
                                className={`btn px-3 ${filter === status ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => { setFilter(status); setVisibleCount(20); }}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                {filtered.length === 0 ? (
                    <p role="status" className="text-gray-500 py-6 text-center">
                        {items.length === 0 ? '기부처 낙찰 내역이 아직 없어요.' : '조건에 맞는 내역이 없어요.'}
                    </p>
                ) : <BeneficiaryItems items={filtered.slice(0, visibleCount)} />}
                {filtered.length > visibleCount && (
                    <button onClick={() => setVisibleCount(visibleCount + 20)} className="btn btn-secondary">
                        기부 내역 더 보기 ({visibleCount}/{filtered.length})
                    </button>
                )}
            </section>
        </div>
    );
}
