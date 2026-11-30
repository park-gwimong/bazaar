import React from 'react';
import { motion } from 'framer-motion';
import { api } from '../api';
import DroneBackground from '../components/landing/DroneBackground';
import EnterForm from '../components/landing/EnterForm';
import ItemCard from '../components/landing/ItemCard';
import ScrollToTopButton from '../components/landing/ScrollToTopButton';
import useCountdown from '../hooks/useCountdown';
import useInfiniteScroll from '../hooks/useInfiniteScroll';

const formatCountdown = (ms) => {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${h}시간 ${m}분 ${s}초`;
};

export default function LandingPage({ state, onEntered }) {
    const { bazaarStatus, eventTitle, beneficiary, startTime, clockOffset } = state;
    const untilStart = useCountdown(bazaarStatus === 'SCHEDULED' ? startTime : null, clockOffset);
    const { items, loading, error: itemsError, hasMore, lastItemElementRef } = useInfiniteScroll(api.getItems);

    return (
        <div className="min-h-screen bg-gradient-to-br from-neutral-900 via-neutral-800 to-black text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
            <DroneBackground />
            <motion.h1
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-3xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-500 mb-8 mt-8 text-center"
            >
                {eventTitle}
            </motion.h1>

            <div className="bg-neutral-800/50 backdrop-blur-md p-8 rounded-2xl border border-neutral-700 shadow-xl w-full max-w-md text-center relative">
                {beneficiary && (
                    <p className="text-gray-300 mb-6">
                        모든 수익금은 <b className="text-white">{beneficiary}</b>에 기부됩니다
                    </p>
                )}

                {bazaarStatus === 'SCHEDULED' && (
                    <>
                        <div className="mb-6">
                            <p className="text-sm text-gray-500 tracking-widest mb-2">시작까지</p>
                            <div className="text-3xl md:text-4xl font-mono font-bold text-white tracking-tighter">
                                {untilStart > 0 ? formatCountdown(untilStart) : '곧 시작합니다'}
                            </div>
                        </div>
                        <p className="text-gray-400">행사가 시작되면 이 화면에서 입장할 수 있습니다.</p>
                    </>
                )}

                {bazaarStatus === 'ENDED' && (
                    <p className="text-xl font-bold text-gray-300 mb-6">바자회가 종료되었습니다. 감사합니다!</p>
                )}

                {bazaarStatus !== 'SCHEDULED' && <EnterForm ended={bazaarStatus === 'ENDED'} onEntered={onEntered} />}
            </div>

            <div className="w-full max-w-5xl mt-16 pb-16 px-4 relative">
                <div className="flex items-center gap-4 mb-8">
                    <div className="h-px bg-gradient-to-r from-transparent via-neutral-700 to-transparent flex-1" />
                    <h2 className="text-2xl md:text-3xl font-bold text-gray-200 text-center tracking-widest">기부 경매 물품</h2>
                    <div className="h-px bg-gradient-to-r from-transparent via-neutral-700 to-transparent flex-1" />
                </div>

                {items.length === 0 && !loading ? (
                    <p className="text-center text-gray-500 py-10">등록된 물품이 없습니다.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                        {items.map((item, index) => (
                            <ItemCard key={item.id} item={item} index={index} />
                        ))}
                    </div>
                )}

                <div ref={lastItemElementRef} className="h-10 mt-4 flex justify-center items-center">
                    {loading && <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />}
                    {!hasMore && items.length > 0 && <p className="text-gray-500 text-sm">모든 물품을 불러왔습니다.</p>}
                    {itemsError && <p className="text-red-500 text-sm">물품을 불러오지 못했습니다.</p>}
                </div>

                <ScrollToTopButton />
            </div>
        </div>
    );
}
