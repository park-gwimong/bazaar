import React from 'react';
import { formatWon } from '../../lib/format';

/** Fixed top bar: running donation total, hall of fame, and the participant's profile. */
export default function Header({ user, totalDonation, onRanking, onProfile }) {
    return (
        <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 md:px-6 bg-neutral-900/80 backdrop-blur-md border-b border-white/10 h-14 md:h-16">
            <div className="flex items-center gap-2 md:gap-4 min-w-0">
                <div className="bg-white/10 px-3 py-1 md:px-4 md:py-2 rounded-full flex items-center gap-2 border border-white/5 min-w-0">
                    <span className="text-gray-400 text-[10px] md:text-xs font-bold shrink-0">누적 기부금</span>
                    <span className="text-primary font-mono font-bold text-sm md:text-lg truncate">{formatWon(totalDonation)}</span>
                </div>
                <button
                    onClick={onRanking}
                    aria-label="명예의 전당"
                    className="bg-gold/20 text-gold hover:bg-gold/30 px-3 py-1.5 rounded-full text-xs md:text-sm font-bold border border-gold/30 flex items-center gap-1 shrink-0"
                >
                    <span>🏆</span> <span className="hidden md:inline">명예의 전당</span>
                </button>
            </div>

            <button onClick={onProfile} aria-label="내 프로필과 낙찰 내역" className="flex items-center gap-2 hover:bg-white/10 p-1.5 rounded-lg shrink-0">
                <span className="text-sm font-bold text-white max-w-[6rem] truncate">{user.name}</span>
                <span className="w-8 h-8 bg-gradient-to-br from-primary to-purple-600 rounded-full flex items-center justify-center font-bold text-sm ring-2 ring-white/20">
                    {user.name.charAt(0)}
                </span>
            </button>
        </nav>
    );
}
