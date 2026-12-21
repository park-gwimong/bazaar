import React from 'react';
import Icon from '../components/common/Icon';
import HistorySummary from '../components/auction/HistorySummary';

export default function HistoryPage({ settlement, error, reload }) {
    return <main id="main" className="page-container py-10 sm:py-12">
        <div className="mb-7"><p className="text-sm font-semibold text-primary mb-2">나의 나눔</p><h1 className="section-title">낙찰 내역</h1></div>
        {settlement?.pendingCount > 0 && <div className="notice max-w-3xl flex-wrap items-center justify-between mb-6">
            <p className="font-semibold">확인할 입금이 {settlement.pendingCount}건 있어요</p>
            <a href="/settlement#receive" className="btn btn-outline">받을 돈 확인하기<Icon name="arrow-right" size={17} /></a>
        </div>}
        <div className="flex flex-wrap items-center justify-between max-w-3xl gap-3 mb-7">
            <p className="text-sm text-gray-600">입금할 계좌는 정산하기에서 확인할 수 있어요.</p>
            <a href="/settlement" className="btn btn-primary">정산하기<Icon name="arrow-right" size={17} /></a>
        </div>
        <HistorySummary history={settlement?.pay} loadError={error} onRetry={reload} />
        <a href="/auction" className="btn btn-secondary">경매 보러 가기<Icon name="arrow-right" size={17} /></a>
    </main>;
}
