import React, { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import EndedView from '../components/auction/EndedView';
import Header from '../components/auction/Header';
import LiveAuction from '../components/auction/LiveAuction';
import ProfileModal from '../components/auction/ProfileModal';
import RankingModal from '../components/auction/RankingModal';
import ResultView from '../components/auction/ResultView';
import WaitingView from '../components/auction/WaitingView';

export default function AuctionPage({ state, lastEvent, refresh, setUser }) {
    const { currentUser: user, bazaarStatus, activeAuction, standbyItem, lastResult } = state;
    const [modal, setModal] = useState(null); // 'profile' | 'ranking' | null

    // Celebrate when an auction just ended and this participant won it.
    const wonAt = lastEvent?.type === 'end' && lastResult?.winner?.id === user.id ? lastEvent.at : null;
    useEffect(() => {
        if (wonAt) confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    }, [wonAt]);

    let content;
    if (bazaarStatus === 'ENDED') {
        content = <EndedView totalDonation={state.totalDonation} beneficiary={state.beneficiary} onProfile={() => setModal('profile')} />;
    } else if (activeAuction) {
        content = <LiveAuction active={activeAuction} user={user} state={state} lastEvent={lastEvent} refresh={refresh} />;
    } else if (lastResult) {
        content = <ResultView result={lastResult} user={user} />;
    } else {
        content = <WaitingView standbyItem={standbyItem} />;
    }

    return (
        <div className="h-[100dvh] bg-black text-white font-sans flex flex-col pt-14 md:pt-16 overflow-hidden">
            <Header
                user={user}
                totalDonation={state.totalDonation}
                onRanking={() => setModal('ranking')}
                onProfile={() => setModal('profile')}
            />

            <AnimatePresence>
                {modal === 'ranking' && <RankingModal user={user} onClose={() => setModal(null)} />}
                {modal === 'profile' && (
                    <ProfileModal
                        user={user}
                        bankAccount={state.bankAccount}
                        onRenamed={setUser}
                        onLoggedOut={() => setUser(null)}
                        onClose={() => setModal(null)}
                    />
                )}
            </AnimatePresence>

            {content}
        </div>
    );
}
