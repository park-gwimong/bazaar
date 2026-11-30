import React from 'react';
import { motion } from 'framer-motion';
import { formatNumber } from '../../lib/format';
import Centered from './Centered';

/** The outcome of the auction that just closed: winner and price, or "unsold". */
export default function ResultView({ result, user }) {
    const { item, auction, winner } = result;
    const won = winner?.id === user.id;

    if (!winner) {
        return (
            <Centered>
                <h1 className="text-3xl font-bold text-gray-400 mb-2">유찰</h1>
                <h2 className="text-3xl md:text-5xl font-extrabold mb-4 text-white">{item.title}</h2>
                <p className="text-gray-500">입찰자가 없어 유찰되었습니다. 다음 경매를 기다려주세요.</p>
            </Centered>
        );
    }

    return (
        <Centered>
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                {won ? (
                    <div className="mb-6">
                        <h1 className="text-4xl md:text-5xl font-black text-gold mb-2">🎉 축하합니다! 🎉</h1>
                        <p className="text-xl font-bold text-white/80">낙찰되셨습니다!</p>
                    </div>
                ) : (
                    <h1 className="text-3xl font-bold text-gray-400 mb-6">경매 종료</h1>
                )}

                <h2 className="text-3xl md:text-6xl font-extrabold mb-8 text-white break-words">{item.title}</h2>

                <div className={`relative p-8 md:p-12 rounded-2xl border-2 space-y-6 ${
                    won ? 'bg-gold/10 border-gold shadow-[0_0_30px_rgba(255,215,0,0.2)]' : 'bg-white/5 border-white/10'
                }`}>
                    <div>
                        <p className="text-gray-400 text-xs tracking-widest font-bold mb-1">최종 낙찰자</p>
                        <p className={`text-3xl md:text-4xl font-black ${won ? 'text-gold' : 'text-primary'}`}>{winner.name}</p>
                    </div>
                    <div className="w-12 h-px bg-white/10 mx-auto" />
                    <div>
                        <p className="text-gray-400 text-xs tracking-widest font-bold mb-1">최종 낙찰가</p>
                        <p className="text-4xl md:text-5xl font-mono font-black text-white">
                            {formatNumber(auction.finalPrice)} <span className="text-xl text-gray-500">원</span>
                        </p>
                    </div>
                </div>

                <p className="mt-8 text-gray-400 text-sm md:text-base">
                    {won ? '오른쪽 위 프로필에서 낙찰 내역과 입금 계좌를 확인하세요.' : '아쉽네요! 다음 경매를 노려보세요.'}
                </p>
            </motion.div>
        </Centered>
    );
}
