import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import EndedView from '../components/auction/EndedView';
import LiveAuction from '../components/auction/LiveAuction';
import ResultView from '../components/auction/ResultView';
import ScheduledIntro from '../components/auction/ScheduledIntro';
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
        return (
            <main id="main" className="page-container py-10 sm:py-12">
                <ScheduledIntro eventTitle={state.eventTitle} startTime={state.startTime} clockOffset={state.clockOffset} />
                <div className="mt-4 text-center">
                    <a href="/items" className="btn btn-primary btn-lg">기부 물품 둘러보기</a>
                </div>
            </main>
        );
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
