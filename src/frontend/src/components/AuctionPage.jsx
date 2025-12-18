
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';

export default function AuctionPage({ socket, user, setUser, bazaarStatus, totalDonation }) {
    const [activeAuction, setActiveAuction] = useState(null);
    const [bidAmount, setBidAmount] = useState('');
    const [bids, setBids] = useState([]);
    const [error, setError] = useState('');
    const [lastBidder, setLastBidder] = useState(null);

    // V2 UI States
    const [showProfile, setShowProfile] = useState(false);
    const [newName, setNewName] = useState(user.name);
    const [myHistory, setMyHistory] = useState([]);

    const [standbyItem, setStandbyItem] = useState(null);

    useEffect(() => {
        fetchState();

        socket.on('auction:standby', ({ item }) => {
            setActiveAuction(null);
            setStandbyItem(item);
            setBids([]);
            setError('');
        });

        socket.on('auction:start', ({ item }) => {
            // item in V2 includes auction info
            setActiveAuction(item); // this 'item' is the ActiveAuction object from routes.js
            setStandbyItem(null);
            setBids([]);
            setLastBidder(null);
            setError('');
        });

        socket.on('auction:end', ({ item, winner }) => {
            // item here is auction row from DB (has final_price)
            // We merge it into prev (which has title/provider)
            setActiveAuction(prev => prev ? ({ ...prev, ...item, status: 'CLOSED', winner }) : null);
            if (winner && winner.id === user.id) {
                confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
            }
        });

        socket.on('bid:update', (newBid) => {
            // Check if bid belongs to current auction?
            // Ideally yes.
            setBids(prev => [newBid, ...prev]);
            setLastBidder(newBid.userName);
        });

        return () => {
            socket.off('auction:start');
            socket.off('auction:end');
            socket.off('bid:update');
            socket.off('auction:standby');
        };
    }, [socket, user]);

    const fetchState = () => {
        fetch('/api/public/state')
            .then(r => r.json())
            .then(data => {
                if (data.activeAuction) {
                    setActiveAuction(data.activeAuction.item);
                    setBids(data.activeAuction.bids || []);
                    if (data.activeAuction.highestBid) {
                        setLastBidder(data.activeAuction.highestBid.userName);
                    }
                }
                if (data.standbyItem) {
                    setStandbyItem(data.standbyItem);
                }
            });
    };

    const fetchHistory = async () => {
        const res = await axios.get('/api/user/history');
        setMyHistory(res.data);
    };

    const placeBid = (e) => {
        e.preventDefault();
        if (!bidAmount || !activeAuction) return;

        const currentMax = bids.length > 0 ? bids[0].amount : activeAuction.start_price;
        if (parseInt(bidAmount) <= currentMax) {
            setError(`Bid must be higher than ${currentMax.toLocaleString()}`);
            return;
        }

        socket.emit('bid', {
            auctionId: activeAuction.id, // V2 uses auctionId
            amount: parseInt(bidAmount),
            userId: user.id
        });
        setBidAmount('');
        setError('');
    };

    const updateName = async (e) => {
        e.preventDefault();
        try {
            const res = await axios.post('/api/user/name', { newName });
            setUser({ ...user, name: res.data.newName });
            setNewName(res.data.newName);
            alert('Name Updated!');
        } catch (err) {
            alert('Failed: ' + (err.response?.data?.error || 'Unknown'));
        }
    };

    const toggleProfile = () => {
        if (!showProfile) fetchHistory();
        setShowProfile(!showProfile);
    };

    // --- RENDER ---

    return (
        <div className="min-h-screen bg-neutral-900 text-white flex flex-col md:flex-row relative pt-16">

            {/* FIXED NAV BAR */}
            <nav className="fixed top-0 left-0 right-0 z-50 bg-neutral-900/80 backdrop-blur-md border-b border-white/10 px-4 py-3 flex justify-between items-center h-16">
                <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-wider whitespace-nowrap hidden md:inline">바자회 총 적립 기부 금액</span>
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-wider whitespace-nowrap md:hidden">누적 기부금</span>
                    <span className="text-gold font-mono font-bold text-lg truncate">{totalDonation.toLocaleString()} 원</span>
                </div>
                <button onClick={toggleProfile} className="bg-neutral-800 border border-neutral-700 hover:bg-neutral-700 px-3 py-2 rounded-full font-bold flex items-center gap-2 shrink-0 transition-colors">
                    <span className="truncate max-w-[100px] text-sm">👤 {user.name}</span>
                </button>
            </nav>



            {/* PROFILE MODAL */}
            <AnimatePresence>
                {showProfile && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
                    >
                        <div className="bg-neutral-800 p-8 rounded-2xl w-full max-w-md border border-neutral-700 shadow-2xl">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-2xl font-bold">내 프로필</h2>
                                <button onClick={toggleProfile} className="text-gray-400 hover:text-white">✕</button>
                            </div>

                            <div className="mb-8">
                                <label className="text-xs text-gray-500 uppercase font-bold mb-2 block">이름 변경</label>
                                <form onSubmit={updateName} className="flex gap-2">
                                    <input value={newName} onChange={e => setNewName(e.target.value)} className="bg-neutral-900 border border-neutral-700 rounded px-3 flex-1 text-white" />
                                    <button className="bg-primary px-4 rounded text-white font-bold">저장</button>
                                </form>
                            </div>

                            <div>
                                <label className="text-xs text-gray-500 uppercase font-bold mb-2 block">나의 낙찰 내역</label>
                                <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                                    {myHistory.length === 0 ? <p className="text-gray-600 italic text-sm">아직 낙찰된 내역이 없습니다.</p> :
                                        myHistory.map(h => (
                                            <div key={h.id} className="bg-neutral-900 p-3 rounded flex justify-between items-center border border-neutral-700">
                                                <div>
                                                    <p className="font-bold text-white">{h.title}</p>
                                                    <p className="text-xs text-gray-400">{new Date(h.end_time).toLocaleDateString()}</p>
                                                </div>
                                                <div className="text-primary font-mono font-bold">{h.final_price?.toLocaleString()} 원</div>
                                            </div>

                                        ))
                                    }
                                </div>
                                <div className="mt-4 pt-4 border-t border-neutral-700 flex justify-between items-center">
                                    <span className="text-gray-400 font-bold">총 내야할 금액</span>
                                    <span className="text-xl text-primary font-mono font-bold">
                                        {myHistory.reduce((acc, h) => acc + (h.final_price || 0), 0).toLocaleString()} 원
                                    </span>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>


            {/* MAIN CONTENT */}
            {bazaarStatus === 'ENDED' ? (
                <div className="w-full h-screen flex flex-col items-center justify-center p-6 text-center">
                    <h1 className="text-4xl font-bold mb-4">바자회 종료</h1>
                    <p className="text-gray-400">참여해주셔서 감사합니다!</p>
                </div>
            ) : (!activeAuction || activeAuction.status === 'CLOSED') ? (
                // WAITING OR WINNER
                <div className="w-full h-screen flex flex-col items-center justify-center p-6 text-center">
                    {activeAuction?.winner ? (
                        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                            <h1 className="text-3xl font-bold text-gold mb-2">낙찰!</h1>
                            <h2 className="text-5xl font-extrabold mb-6">{activeAuction.title}</h2>
                            <div className="bg-white/10 p-8 rounded-xl backdrop-blur-lg">
                                <p className="text-gray-300 text-sm uppercase">낙찰자</p>
                                <p className="text-3xl font-bold text-primary mb-4">{activeAuction.winner.name}</p>
                                <p className="text-gray-300 text-sm uppercase">낙찰가</p>
                                <p className="text-4xl font-mono">{activeAuction.final_price?.toLocaleString()} 원</p>
                            </div>
                            {/* Non-winner feedback */}
                            {activeAuction.winner.id !== user.id && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6 text-gray-400 bg-neutral-800/50 p-3 rounded-lg inline-block border border-neutral-700">
                                    😅 아쉽네요! 이번엔 낙찰받지 못했습니다. <br />다음 기회를 노려보세요!
                                </motion.div>
                            )}
                        </motion.div>
                    ) : (
                        <div className="flex flex-col items-center">
                            <div className="relative w-16 h-16 mb-6">
                                <div className="absolute inset-0 border-4 border-neutral-700 rounded-full"></div>
                                <div className="absolute inset-0 border-4 border-primary rounded-full border-t-transparent animate-spin"></div>
                            </div>
                            <p className="text-xl text-gray-400 animate-pulse mb-6">다음 경매를 준비중입니다...</p>

                            {standbyItem && (
                                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-neutral-800 p-6 rounded-xl border border-neutral-700 max-w-sm w-full">
                                    <p className="text-gray-500 text-sm uppercase font-bold mb-1">Coming Next</p>
                                    <h2 className="text-2xl font-bold text-white mb-1">{standbyItem.title}</h2>
                                    <p className="text-primary">{standbyItem.provider}</p>
                                    <p className="text-gray-400 text-sm mt-4">시작가: {standbyItem.start_price?.toLocaleString()} 원</p>
                                </motion.div>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                // ACTIVE AUCTION
                <>
                    {/* LEFT: Item Info */}
                    <div className="flex-none w-full md:flex-1 p-6 md:p-12 flex flex-col justify-center items-center md:items-start border-b md:border-b-0 md:border-r border-neutral-800">
                        <span className="bg-red-500/20 text-red-500 px-3 py-1 rounded-full text-xs font-bold tracking-wider mb-4 animate-pulse">
                            ● 진행중
                        </span>
                        <h1 className="text-4xl md:text-6xl font-bold mb-2 text-center md:text-left">{activeAuction.title}</h1>
                        <p className="text-gray-400 mb-8">기부자: {activeAuction.provider}</p>

                        <div className="bg-neutral-800 p-6 rounded-2xl w-full max-w-sm mb-8">
                            <p className="text-gray-500 text-sm mb-1">현재 최고가</p>
                            <div className="text-5xl font-mono font-bold text-white mb-2">
                                {(bids[0]?.amount || activeAuction.start_price)?.toLocaleString()} <span className="text-lg text-gray-500">원</span>
                            </div>
                            {lastBidder && <p className="text-primary font-medium">최고 입찰자: {lastBidder}</p>}
                        </div>

                        <form onSubmit={placeBid} className="w-full max-w-sm">
                            <div className="flex flex-col md:flex-row gap-2">
                                <input
                                    type="number"
                                    placeholder="금액 입력"
                                    className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:border-primary focus:outline-none text-lg font-mono"
                                    value={bidAmount}
                                    onChange={e => setBidAmount(e.target.value)}
                                />
                                <button
                                    type="submit"
                                    className="bg-primary hover:bg-red-600 text-white font-bold px-6 py-3 rounded-lg transition-transform transform active:scale-95 h-14 md:h-auto"
                                >
                                    입찰하기
                                </button>
                            </div>
                            {error && <p className="text-red-500 text-sm font-medium mt-2">{error}</p>}
                        </form>
                    </div>

                    {/* RIGHT: Live Feed */}
                    <div className="w-full md:flex-1 bg-neutral-950 p-6 flex flex-col md:h-[calc(100vh-4rem)] md:overflow-hidden">
                        <h3 className="text-gray-400 font-bold uppercase tracking-widest text-sm mb-4">실시간 입찰 현황</h3>
                        <div className="flex-1 space-y-3 pr-2 scrollbar-hide flex flex-col md:overflow-y-auto">
                            <AnimatePresence>
                                {bids.map((bid, i) => (
                                    <motion.div
                                        key={bid.id || `${bid.amount}-${i}`} // Use ID if available
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0 }}
                                        className={`p-4 rounded-xl flex justify-between items-center ${i === 0 ? 'bg-primary/20 border border-primary/50' : 'bg-neutral-900 border border-neutral-800'}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${i === 0 ? 'bg-primary text-white' : 'bg-neutral-700 text-gray-300'}`}>
                                                {bid.userName.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className={`font-bold ${i === 0 ? 'text-white' : 'text-gray-300'}`}>{bid.userName}</p>
                                            </div>
                                        </div>
                                        <div className="font-mono font-bold text-lg">
                                            {bid.amount.toLocaleString()}
                                        </div>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
