import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import EndedView from '../components/auction/EndedView';
import LiveAuction from '../components/auction/LiveAuction';
import Centered from '../components/auction/Centered';
import Icon from '../components/common/Icon';
import { formatDate } from '../lib/format';
import ResultView from '../components/auction/ResultView';
import WaitingView from '../components/auction/WaitingView';
import { api } from '../api';

export default function AuctionPage({ state, lastEvent, refresh }) {
    const { currentUser: user, bazaarStatus, activeAuction, standbyItem, lastResult } = state;

    // Celebrate when an auction just ended and this participant won it.
    const wonAt = lastEvent?.type === 'end' && lastResult?.winner?.id === user.id ? lastEvent.at : null;
    useEffect(() => {
        if (wonAt) confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 }, disableForReducedMotion: true });
    }, [wonAt]);

    if (bazaarStatus === 'SCHEDULED') {
        return <Centered><Icon name="calendar" size={40} className="text-primary mb-6" /><span className="badge badge-blue mb-4">경매 시작 전</span><h1 className="section-title">곧 나눔이 시작돼요</h1><p className="section-description">{state.startTime ? `${formatDate(state.startTime)} 시작 예정이에요.` : '운영진이 경매를 준비하고 있어요.'}</p><p className="text-sm text-gray-500 mt-2 mb-8">기부 물품을 먼저 둘러보며 기다려주세요.</p><a href="/items" className="btn btn-primary">기부 물품 둘러보기</a></Centered>;
    }
    if (bazaarStatus === 'ENDED') {
        return <EndedView totalDonation={state.totalDonation} />;
    } else if (activeAuction) {
        return <LiveAuction active={activeAuction} user={user} state={state} lastEvent={lastEvent} refresh={refresh} onBid={api.placeBid} />;
    } else if (lastResult) {
        return <ResultView result={lastResult} user={user} />;
    } else {
        return <WaitingView standbyItem={standbyItem} />;
    }
}
