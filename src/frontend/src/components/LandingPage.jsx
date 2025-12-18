
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';
import DroneBackground from './DroneBackground';
import useInfiniteScroll from '../hooks/useInfiniteScroll';
import ScrollToTopButton from './ScrollToTopButton';

export default function LandingPage({ bazaarStatus, onEnter }) {
    const [startTime, setStartTime] = useState(null);
    const [timeLeft, setTimeLeft] = useState('');
    const [name, setName] = useState('');
    const [error, setError] = useState('');

    // Infinite Scroll Hook
    const { items, loading: loadingItems, error: itemsError, hasMore, lastItemElementRef } = useInfiniteScroll('/api/public/items');

    useEffect(() => {
        axios.get('/api/public/state').then(res => {
            setStartTime(new Date(res.data.startTime));
        });
    }, []);

    useEffect(() => {
        if (!startTime) return;
        const interval = setInterval(() => {
            const now = new Date();
            const diff = startTime - now;
            if (diff <= 0) {
                setTimeLeft('OPEN');
            } else {
                const h = Math.floor(diff / (1000 * 60 * 60));
                const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const s = Math.floor((diff % (1000 * 60)) / 1000);
                setTimeLeft(`${h}h ${m}m ${s}s`);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [startTime]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            const res = await axios.post('/api/public/enter', { name });
            // Logic change: pass user object
            onEnter(res.data.user);
        } catch (err) {
            setError(err.response?.data?.error || 'Error entering bazaar');
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-neutral-900 via-neutral-800 to-black text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
            <DroneBackground />
            <motion.h1
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-3xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-500 mb-8 text-center"
            >
                2025 파블로항공 제1연구소 연말 자선 바자회
            </motion.h1>

            <div className="bg-neutral-800/50 backdrop-blur-md p-8 rounded-2xl border border-neutral-700 shadow-xl w-full max-w-md text-center">
                <p className="text-gray-300 mb-6">모든 수익금은 *세이브더칠드런*에 기부됩니다</p>

                {bazaarStatus === 'SCHEDULED' && (
                    <div className="mb-8">
                        <p className="text-sm text-gray-500 uppercase tracking-widest mb-2">시작까지</p>
                        <div className="text-4xl font-mono font-bold text-white tracking-tighter">
                            {timeLeft}
                        </div>
                    </div>
                )}

                {bazaarStatus === 'LIVE' ? (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <input
                                type="text"
                                placeholder="이름을 입력하세요"
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-primary transition"
                                value={name}
                                onChange={e => setName(e.target.value)}
                            />
                        </div>
                        {error && <p className="text-red-500 text-sm">{error}</p>}
                        <button
                            type="submit"
                            className="w-full bg-primary hover:bg-red-600 text-white font-bold py-3 rounded-lg shadow-lg hover:shadow-red-500/20 transition-all transform hover:scale-105"
                        >
                            입장하기
                        </button>
                    </form>
                ) : bazaarStatus === 'ENDED' ? (
                    <p className="text-2xl font-bold text-gray-300">바자회가 종료되었습니다. 감사합니다!</p>
                ) : (
                    <p className="text-gray-400">행사가 곧 시작됩니다. 잠시만 기다려주세요.</p>
                )}
            </div>

            {/* Auction Items Preview Section */}
            <div className="w-full max-w-5xl mt-16 pb-16 px-4">
                <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                >
                    <div className="flex items-center gap-4 mb-8">
                        <div className="h-px bg-gradient-to-r from-transparent via-neutral-700 to-transparent flex-1"></div>
                        <h2 className="text-2xl md:text-3xl font-bold text-gray-200 text-center uppercase tracking-widest">
                            기부 경매 물품
                        </h2>
                        <div className="h-px bg-gradient-to-r from-transparent via-neutral-700 to-transparent flex-1"></div>
                    </div>

                    {items.length === 0 && !loadingItems ? (
                        <p className="text-center text-gray-500 py-10">등록된 물품이 없습니다.</p>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                            {items.map((item, idx) => (
                                <motion.div
                                    key={item.id}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: 0.1 * (idx % 10) }} // Optimized delay for infinite scroll
                                    className="bg-neutral-800/30 backdrop-blur-sm border border-white/5 rounded-xl p-5 hover:bg-neutral-800/50 transition-colors cursor-default select-none group relative overflow-hidden"
                                >
                                    <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-primary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <h3 className="font-bold text-lg text-white mb-1 truncate pr-2 group-hover:text-primary transition-colors">{item.title}</h3>
                                    <div className="mb-2">
                                        <span className="text-xs bg-white/10 text-gray-400 px-2 py-0.5 rounded-full">{item.category || '미분류'}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-xs font-bold bg-white/10 px-2 py-0.5 rounded text-gray-300">기부자</span>
                                        <p className="text-sm text-gray-400 truncate flex-1">{item.provider}</p>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    )}

                    {/* Sentinel & Loading State */}
                    <div ref={lastItemElementRef} className="h-10 mt-4 flex justify-center items-center">
                        {loadingItems && (
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                        )}
                        {!hasMore && items.length > 0 && (
                            <p className="text-gray-500 text-sm">모든 물품을 불러왔습니다.</p>
                        )}
                        {itemsError && (
                            <p className="text-red-500 text-sm">물품 로딩 실패</p>
                        )}
                    </div>

                    <ScrollToTopButton />
                </motion.div>
            </div>
        </div>
    );
}
