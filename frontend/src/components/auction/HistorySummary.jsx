import React from 'react';
import { formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import PaymentStatusBadge from '../common/PaymentStatusBadge';

export function WinList({ wins, showReturned = false }) {
    return <ul className="divide-y divide-gray-100">
        {wins.map((win) => <li key={win.auctionId} className="py-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{win.title}</p>
                    <p className="text-xs text-gray-500 mt-1">기부자 {win.provider}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <strong className="font-mono">{formatWon(win.finalPrice)}</strong>
                    <PaymentStatusBadge status={win.status} />
                </div>
            </div>
            {showReturned && win.returned && <p className="notice notice-warning mt-3">입금이 확인되지 않았어요. 송금 내역을 확인해주세요.</p>}
        </li>)}
    </ul>;
}

export default function HistorySummary({ history, loadError = '', onRetry, sample = false }) {
    const Heading = sample ? 'h3' : 'h2';
    const total = history?.reduce((sum, win) => sum + win.finalPrice, 0);
    return <section className="max-w-3xl mb-7 space-y-4" aria-labelledby="history-summary-title">
        <Heading id="history-summary-title" className="field-label">나의 낙찰 내역</Heading>
        {loadError && <div className="notice notice-error flex-wrap items-center"><p role="alert">{loadError}</p><button onClick={onRetry} className="btn btn-secondary">다시 불러오기</button></div>}
        {!history && !loadError && <div className="empty-state py-8" role="status"><span className="loading-spinner" />내역을 불러오고 있어요</div>}
        {history?.length === 0 && <div className="bg-gray-100 rounded-2xl empty-state py-7"><Icon name="gift" size={28} /><p className="text-sm">아직 낙찰된 물품이 없어요.</p></div>}
        {history?.length > 0 && <div className="panel p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b">
                <span className="font-semibold">낙찰 {history.length}건 합계</span>
                <strong className="text-2xl text-primary font-mono">{formatWon(total)}</strong>
            </div>
            <WinList wins={history} />
        </div>}
    </section>;
}
