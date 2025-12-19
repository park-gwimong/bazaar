
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';

// Constants
const MAX_BID_AMOUNT = 999999;

// Helper: format seconds to mm:ss
const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

// Robust Copy to Clipboard (Fallback for non-secure contexts)
const copyToClipboard = (text) => {
    if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text);
    } else {
        // Fallback for HTTP or older browsers
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        return new Promise((res, rej) => {
            document.execCommand('copy') ? res() : rej();
            textArea.remove();
        });
    }
};

export default function AuctionPage({ socket, user, setUser, bazaarStatus, totalDonation }) {
    const [activeAuction, setActiveAuction] = useState(null);
    const activeAuctionRef = useRef(null);
    const [bidAmount, setBidAmount] = useState('');
    const [bids, setBids] = useState([]);
    const [error, setError] = useState('');
    const [lastBidder, setLastBidder] = useState(null);

    // V2 UI States
    const [showProfile, setShowProfile] = useState(false);
    const [newName, setNewName] = useState(user.name);
    const [myHistory, setMyHistory] = useState([]);

    // V2.1 Ranking
    const [showRanking, setShowRanking] = useState(false);
    const [ranking, setRanking] = useState({ shopping: [], donating: [] });
    const [rankingTab, setRankingTab] = useState('SHOPPING'); // SHOPPING or DONATING

    const [standbyItem, setStandbyItem] = useState(null);

    // Timer state
    const [remainingSeconds, setRemainingSeconds] = useState(0);
    const [endsAt, setEndsAt] = useState(null);
    const [showExtensionHint, setShowExtensionHint] = useState(false);
    const [priceDiff, setPriceDiff] = useState(0);
    const [showDiff, setShowDiff] = useState(false);
    const timerRef = useRef(null);

    // Bank account info
    const [bankAccount, setBankAccount] = useState(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        fetchState();
        if (showRanking) fetchRanking();  // Refetch when modal opens

        socket.on('auction:standby', ({ item }) => {
            setActiveAuction(null);
            setStandbyItem(item);
            setBids([]);
            setError('');
        });

        // Listen for standby cancel - clear the standby item
        socket.on('auction:standby:cancel', () => {
            setStandbyItem(null);
        });

        socket.on('auction:start', ({ item }) => {
            // item in V2 includes auction info with ends_at
            setActiveAuction(item); // this 'item' is the ActiveAuction object from routes.js
            activeAuctionRef.current = item;
            setStandbyItem(null);
            setBids([]);
            setLastBidder(null);
            setError('');
            // Auto-populate bid amount with start price
            setBidAmount(String(item.start_price || 0));
            // Set timer if ends_at exists
            if (item.ends_at) {
                setEndsAt(new Date(item.ends_at));
            }
        });

        // Timer extension from admin
        socket.on('auction:timer:update', ({ ends_at }) => {
            if (ends_at) {
                setEndsAt(new Date(ends_at));
            }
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
            // V2 Update based on Unique Bids
            setBids(prev => {
                const targetId = newBid.user_id || newBid.userId;

                // Use Ref to avoid stale closure of activeAuction
                const currentMax = prev.length > 0 ? prev[0].amount : (activeAuctionRef.current?.start_price || 0);

                // If new bid is higher than current max, show diff
                if (newBid.amount > currentMax) {
                    setPriceDiff(newBid.amount - currentMax);
                    setShowDiff(true);
                    setTimeout(() => setShowDiff(false), 2000);
                }

                const exists = prev.find(b => (b.user_id || b.userId) === targetId);
                let updated;
                if (exists) {
                    updated = prev.map(b => (b.user_id || b.userId) === targetId ? { ...newBid, user_id: targetId } : b);
                } else {
                    updated = [{ ...newBid, user_id: targetId }, ...prev];
                }
                const sorted = updated.sort((a, b) => b.amount - a.amount);
                if (sorted[0]) {
                    setBidAmount(String(sorted[0].amount));
                }
                return sorted;
            });
            setLastBidder(newBid.userName);

            if (newBid.isExtended) {
                setShowExtensionHint(true);
                setTimeout(() => setShowExtensionHint(false), 3000);
            }
        });

        return () => {
            socket.off('auction:start');
            socket.off('auction:end');
            socket.off('bid:update');
            socket.off('auction:standby');
            socket.off('auction:standby:cancel');
            socket.off('auction:timer:update');
        };
    }, [socket, user, showRanking]);

    const fetchRanking = async () => {
        const res = await axios.get('/api/public/ranking');
        setRanking(res.data);
    };

    // Timer countdown effect
    useEffect(() => {
        if (!endsAt || !activeAuction || activeAuction.status === 'CLOSED') {
            setRemainingSeconds(0);
            return;
        }

        const updateTimer = () => {
            const now = new Date();
            const diff = Math.max(0, Math.floor((endsAt - now) / 1000));
            setRemainingSeconds(diff);
        };

        updateTimer(); // Initial call
        timerRef.current = setInterval(updateTimer, 1000);

        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
            }
        };
    }, [endsAt, activeAuction]);

    const fetchState = () => {
        fetch('/api/public/state')
            .then(r => r.json())
            .then(data => {
                if (data.activeAuction) {
                    setActiveAuction(data.activeAuction.item);
                    setBids(data.activeAuction.bids || []);
                    if (data.activeAuction.highestBid) {
                        setLastBidder(data.activeAuction.highestBid.userName);
                        setBidAmount(String(data.activeAuction.highestBid.amount));
                    } else if (data.activeAuction.item) {
                        setBidAmount(String(data.activeAuction.item.start_price));
                    }
                    // Set timer from ends_at
                    if (data.activeAuction.item?.ends_at) {
                        setEndsAt(new Date(data.activeAuction.item.ends_at));
                    }
                }
                if (data.standbyItem) {
                    setStandbyItem(data.standbyItem);
                }
                if (data.bankAccount) {
                    setBankAccount(data.bankAccount);
                }
            });
    };

    const fetchHistory = async () => {
        const res = await axios.get('/api/user/history');
        setMyHistory(res.data);
    };

    // Handle bid input - limit to 6 digits
    const handleBidInput = (e) => {
        let value = e.target.value.replace(/[^0-9]/g, ''); // Only digits
        if (value.length > 6) value = value.slice(0, 6); // Max 6 digits
        setBidAmount(value);
    };

    const quickIncBid = (delta) => {
        const current = parseInt(bidAmount || '0');
        let next = current + delta;
        if (next > MAX_BID_AMOUNT) next = MAX_BID_AMOUNT;
        setBidAmount(String(next));
    };

    const placeBid = (e) => {
        e.preventDefault();
        if (!bidAmount || !activeAuction) return;

        const amount = parseInt(bidAmount);
        if (amount > MAX_BID_AMOUNT) {
            setError(`최대 입찰 금액은 ${MAX_BID_AMOUNT.toLocaleString()}원 입니다.`);
            return;
        }

        const currentMax = bids.length > 0 ? bids[0].amount : activeAuction.start_price;
        if (amount <= currentMax) {
            setError(`Bid must be higher than ${currentMax.toLocaleString()}`);
            return;
        }

        socket.emit('bid', {
            auctionId: activeAuction.id, // V2 uses auctionId
            amount: amount,
            userId: user.id
        });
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
        <div className="h-screen bg-black text-white font-sans flex flex-col pt-14 md:pt-16 overflow-hidden relative">
            {/* FIXED HEADER */}
            <nav className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 md:px-6 py-3 md:py-4 bg-neutral-900/80 backdrop-blur-md border-b border-white/10 h-14 md:h-16 transition-all">
                <div className="flex items-center gap-2 md:gap-4 overflow-hidden">
                    <div className="bg-white/10 px-3 py-1 md:px-4 md:py-2 rounded-full flex items-center gap-2 border border-white/5 shrink-0 max-w-[50vw]">
                        <span className="text-gray-400 text-[10px] md:text-xs font-bold uppercase tracking-wider shrink-0">총 누적 기부금</span>
                        <span className="text-primary font-mono font-bold text-sm md:text-lg truncate">{totalDonation?.toLocaleString()} 원</span>
                    </div>
                    <button onClick={() => setShowRanking(true)} className="bg-gold/20 text-gold hover:bg-gold/30 px-2 py-1 md:px-3 rounded-full text-xs md:text-sm font-bold border border-gold/30 transition-colors flex items-center gap-1 shrink-0">
                        <span>🏆</span> <span className="hidden md:inline">명예의 전당</span>
                    </button>
                </div>

                <button onClick={toggleProfile} className="flex items-center gap-2 hover:bg-white/10 p-1 md:p-2 rounded-lg transition-colors shrink-0">
                    <div className="text-right hidden md:block">
                        <p className="text-sm font-bold text-white">{user.name}</p>
                        <p className="text-xs text-gray-400">ID: {user.id}</p>
                    </div>
                    <div className="w-8 h-8 md:w-8 md:h-8 bg-gradient-to-br from-primary to-purple-600 rounded-full flex items-center justify-center font-bold text-sm shadow-lg ring-2 ring-white/20">
                        {user.name[0]}
                    </div>
                </button>
            </nav>


            {/* RANKING MODAL */}
            <AnimatePresence>
                {showRanking && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
                        <div className="bg-neutral-900 border border-neutral-700 w-full max-w-md rounded-2xl p-6 shadow-2xl relative overflow-hidden">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-gold via-yellow-300 to-gold"></div>

                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-2xl font-bold flex items-center gap-2">🏆 명예의 전당</h2>
                                <button onClick={() => setShowRanking(false)} className="text-gray-400 hover:text-white">✕</button>
                            </div>

                            {/* Ranking Tabs */}
                            <div className="flex bg-neutral-800 p-1 rounded-xl mb-6">
                                <button
                                    onClick={() => setRankingTab('SHOPPING')}
                                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${rankingTab === 'SHOPPING' ? 'bg-gold text-black shadow-lg' : 'text-gray-400 hover:text-white'}`}
                                >
                                    쇼핑왕 🛍️
                                </button>
                                <button
                                    onClick={() => setRankingTab('DONATING')}
                                    className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${rankingTab === 'DONATING' ? 'bg-gold text-black shadow-lg' : 'text-gray-400 hover:text-white'}`}
                                >
                                    기부왕 🎁
                                </button>
                            </div>

                            <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                                {(rankingTab === 'SHOPPING' ? ranking.shopping : ranking.donating).length === 0 ? (
                                    <p className="text-gray-500 text-center py-8">아직 데이터가 없습니다.</p>
                                ) : (
                                    (rankingTab === 'SHOPPING' ? ranking.shopping : ranking.donating).map((r, idx) => (
                                        <div key={idx} className={`p-3 rounded-xl flex justify-between items-center border ${idx === 0 ? 'bg-gold/10 border-gold/50' :
                                            idx === 1 ? 'bg-gray-300/10 border-gray-300/50' :
                                                idx === 2 ? 'bg-orange-400/10 border-orange-400/50' :
                                                    'bg-neutral-800 border-neutral-700'
                                            }`}>
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${idx === 0 ? 'bg-gold text-black shadow-lg shadow-gold/50' :
                                                    idx === 1 ? 'bg-gray-300 text-black' :
                                                        idx === 2 ? 'bg-orange-400 text-black' :
                                                            'bg-neutral-700 text-gray-400'
                                                    }`}>
                                                    {idx + 1}
                                                </div>
                                                <div>
                                                    <p className={`font-bold ${rankingTab === 'SHOPPING' && r.id === user.id ? 'text-primary' : 'text-white'}`}>
                                                        {r.name} {rankingTab === 'SHOPPING' && r.id === user.id && '(나)'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-mono font-bold text-lg">{(r.totalDonation || r.totalAmount)?.toLocaleString()}</p>
                                                <p className="text-[10px] text-gray-500 uppercase font-bold">
                                                    {rankingTab === 'SHOPPING' ? 'Total Payment' : 'Total Donated'}
                                                </p>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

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

                                {/* Bank Account Info */}
                                {bankAccount && (
                                    <div className="mt-4 pt-4 border-t border-neutral-700">
                                        <label className="text-xs text-gray-500 uppercase font-bold mb-2 block">입금 계좌</label>
                                        <div className="bg-neutral-900 p-4 rounded-lg border border-neutral-700">
                                            <div className="flex justify-between items-center">
                                                <div>
                                                    <p className="text-white font-bold">{bankAccount.bank}</p>
                                                    <p className="text-primary font-mono text-lg">{bankAccount.account}</p>
                                                    <p className="text-gray-400 text-sm">{bankAccount.holder}</p>
                                                </div>
                                                <button
                                                    onClick={async () => {
                                                        try {
                                                            await copyToClipboard(`${bankAccount.bank} ${bankAccount.account} ${bankAccount.holder}`);
                                                            setCopied(true);
                                                            setTimeout(() => setCopied(false), 2000);
                                                        } catch (err) {
                                                            alert('복사 실패하였습니다. 직접 입력해주세요.');
                                                        }
                                                    }}
                                                    className={`px-3 py-2 rounded-lg text-sm font-bold transition-all duration-300 ${copied ? 'bg-green-500/20 text-green-500 border border-green-500/50' : 'bg-primary/20 text-primary hover:bg-primary/30'
                                                        }`}
                                                >
                                                    {copied ? '✅ 복사됨!' : '📋 복사'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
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
                        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                            {activeAuction.winner.id === user.id ? (
                                <div className="mb-6">
                                    <motion.h1
                                        animate={{ scale: [1, 1.1, 1] }}
                                        transition={{ repeat: Infinity, duration: 2 }}
                                        className="text-4xl md:text-5xl font-black text-gold mb-2 drop-shadow-[0_0_15px_rgba(255,215,0,0.5)]"
                                    >
                                        🎉 축하합니다! 🎉
                                    </motion.h1>
                                    <p className="text-xl font-bold text-white/80">경매에 최종 낙찰되셨습니다!</p>
                                </div>
                            ) : (
                                <div className="mb-6">
                                    <h1 className="text-3xl font-bold text-gray-400 mb-2">경매 종료</h1>
                                    <p className="text-lg text-gray-500 italic">판매가 완료되었습니다.</p>
                                </div>
                            )}

                            <h2 className="text-4xl md:text-6xl font-extrabold mb-8 text-white">{activeAuction.title}</h2>

                            <div className={`
                                relative p-8 md:p-12 rounded-2xl backdrop-blur-xl border-2 transition-all duration-500
                                ${activeAuction.winner.id === user.id
                                    ? 'bg-gold/10 border-gold shadow-[0_0_30px_rgba(255,215,0,0.2)] scale-105'
                                    : 'bg-white/5 border-white/10 shadow-xl'
                                }
                            `}>
                                {activeAuction.winner.id === user.id && (
                                    <div className="absolute -top-4 -left-4 bg-gold text-black px-4 py-1 rounded-full font-black text-sm rotate-[-10deg] shadow-lg">
                                        WINNER
                                    </div>
                                )}

                                <div className="space-y-6">
                                    <div>
                                        <p className="text-gray-400 text-xs uppercase tracking-widest font-bold mb-1">최종 낙찰자</p>
                                        <p className={`text-3xl md:text-4xl font-black ${activeAuction.winner.id === user.id ? 'text-gold' : 'text-primary'}`}>
                                            {activeAuction.winner.name}
                                        </p>
                                    </div>
                                    <div className="w-12 h-px bg-white/10 mx-auto"></div>
                                    <div>
                                        <p className="text-gray-400 text-xs uppercase tracking-widest font-bold mb-1">최종 낙찰가</p>
                                        <p className="text-4xl md:text-5xl font-mono font-black text-white">
                                            {activeAuction.final_price?.toLocaleString()} <span className="text-xl text-gray-500">원</span>
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {activeAuction.winner.id !== user.id && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.5 }}
                                    className="mt-8 text-gray-400 bg-neutral-800/50 px-6 py-3 rounded-full inline-block border border-neutral-700 text-sm md:text-base"
                                >
                                    😅 아쉽네요! 이번엔 낙찰받지 못했습니다. <br className="md:hidden" />다음 기회를 노려보세요!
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
                                    <div className="mb-2">
                                        <span className="text-xs bg-white/10 text-gray-400 px-2 py-0.5 rounded-full">{standbyItem.category || '미분류'}</span>
                                    </div>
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
                    {/* LEFT: Item Info & Bidding - Fixed height on mobile to ensure at-a-glance */}
                    <div className="flex-none w-full md:flex-1 p-4 md:p-12 flex flex-col justify-center items-center md:items-start border-b md:border-b-0 md:border-r border-neutral-800 md:h-full overflow-y-auto no-scrollbar">
                        <div className="flex flex-col gap-2 mb-4 w-full">
                            {/* Horizontal Group for Status & Timer */}
                            <div className="flex items-center justify-between md:justify-start gap-3 bg-neutral-900/50 md:bg-transparent p-3 md:p-0 rounded-2xl border border-white/5 md:border-0 w-full">
                                <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-1.5 bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-1 rounded-full text-[10px] md:text-[11px] font-bold uppercase tracking-widest shadow-[0_0_15px_rgba(239,68,68,0.1)]">
                                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_5px_#ef4444]" />
                                        진행중
                                    </div>
                                    <AnimatePresence>
                                        {showExtensionHint && (
                                            <motion.div
                                                initial={{ opacity: 0, scale: 0.8 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.8 }}
                                                className="bg-primary/20 backdrop-blur-sm text-primary text-[10px] md:text-xs font-bold px-2 py-1 rounded-lg border border-primary/30 flex items-center gap-1 shadow-lg shadow-primary/10"
                                            >
                                                ⚡ 갱신됨
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>

                                {remainingSeconds > 0 && (
                                    <motion.div
                                        animate={remainingSeconds <= 5 ? {
                                            scale: [1, 1.1, 1],
                                            textShadow: [
                                                "0 0 0px rgba(239,68,68,0)",
                                                "0 0 10px rgba(239,68,68,0.5)",
                                                "0 0 0px rgba(239,68,68,0)"
                                            ]
                                        } : {}}
                                        transition={remainingSeconds <= 5 ? {
                                            duration: 0.5,
                                            repeat: Infinity,
                                            ease: "easeInOut"
                                        } : {}}
                                        className={`font-mono text-4xl md:text-5xl font-black tracking-tighter ${remainingSeconds <= 5 ? 'text-red-500' :
                                            remainingSeconds <= 30 ? 'text-red-400 opacity-90' : 'text-white'
                                            }`}
                                    >
                                        {formatTime(remainingSeconds)}
                                    </motion.div>
                                )}
                            </div>
                        </div>
                        <h1 className="text-3xl md:text-6xl font-black mb-2 text-center md:text-left leading-tight text-white tracking-tight">{activeAuction.title}</h1>
                        <div className="mb-4 flex items-center justify-center md:justify-start gap-3">
                            <span className="text-xs md:text-sm bg-neutral-800 text-gray-400 px-3 py-1 rounded-full border border-neutral-700">{activeAuction.category || '미분류'}</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-neutral-700" />
                            <p className="text-sm md:text-lg text-gray-400 font-medium">기부자: <span className="text-gray-300">{activeAuction.provider}</span></p>
                        </div>

                        <div className="bg-neutral-800 p-4 md:p-6 rounded-2xl md:rounded-3xl w-full max-w-sm mb-4 md:mb-8 relative border border-neutral-700 shadow-2xl overflow-hidden">
                            <AnimatePresence mode="popLayout">
                                <motion.div
                                    key={bids[0]?.amount || activeAuction.start_price}
                                    initial={{ y: 20, opacity: 0, scale: 0.9 }}
                                    animate={{ y: 0, opacity: 1, scale: 1 }}
                                    exit={{ y: -20, opacity: 0, scale: 0.9 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 20 }}
                                    className="relative z-10"
                                >
                                    <div className="relative mb-0.5 md:mb-1">
                                        <p className="text-gray-500 text-[10px] md:text-xs font-bold uppercase tracking-wider">현재 최고가</p>
                                        <AnimatePresence>
                                            {showDiff && (
                                                <motion.div
                                                    initial={{ opacity: 0, y: 10, x: 0 }}
                                                    animate={{ opacity: 1, y: 0, x: 0 }}
                                                    exit={{ opacity: 0, y: -10 }}
                                                    className="absolute -top-1 right-0 text-primary font-mono font-bold text-[10px] md:text-sm bg-primary/10 px-2 py-0.5 md:px-2.5 md:py-1 rounded-full border border-primary/20 shadow-lg shadow-primary/5 backdrop-blur-sm z-20"
                                                >
                                                    +{priceDiff.toLocaleString()}
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                    <div className="text-4xl md:text-6xl font-mono font-black text-white flex items-baseline gap-1">
                                        {(bids[0]?.amount || activeAuction.start_price)?.toLocaleString()}
                                        <span className="text-base md:text-xl text-gray-500 font-bold">원</span>
                                    </div>
                                    {lastBidder && (
                                        <motion.div
                                            initial={{ opacity: 0, x: -10 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            className="mt-3 flex items-center gap-2"
                                        >
                                            <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                                            <p className="text-primary text-sm font-bold">
                                                최고 입찰자: {lastBidder} {bids[0] && (bids[0].user_id === user.id || bids[0].userId === user.id) && '(나)'}
                                            </p>
                                        </motion.div>
                                    )}
                                </motion.div>
                            </AnimatePresence>
                            {/* Decorative background flash for new high bid */}
                            <AnimatePresence>
                                <motion.div
                                    key={`flash-${bids[0]?.amount}`}
                                    initial={{ opacity: 0.5, scale: 0 }}
                                    animate={{ opacity: 0, scale: 2 }}
                                    className="absolute inset-0 bg-primary/20 rounded-full"
                                    style={{ pointerEvents: 'none' }}
                                />
                            </AnimatePresence>
                        </div>

                        <div className="w-full max-w-sm mb-4 flex gap-2">
                            {[100, 500, 1000].map(val => (
                                <button
                                    key={val}
                                    onClick={() => quickIncBid(val)}
                                    className="flex-1 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg py-2 text-sm font-bold transition-colors"
                                >
                                    +{val.toLocaleString()}
                                </button>
                            ))}
                        </div>
                        <form onSubmit={placeBid} className="w-full max-w-sm">
                            <div className="flex flex-col md:flex-row gap-2">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="금액 입력 (최대 999,999)"
                                    className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:border-primary focus:outline-none text-lg font-mono"
                                    value={bidAmount}
                                    onChange={handleBidInput}
                                    maxLength={6}
                                />
                                <button
                                    type="submit"
                                    className="bg-primary hover:bg-red-600 text-white font-bold px-6 py-3 rounded-xl transition-transform transform active:scale-95 h-12 md:h-auto"
                                >
                                    입찰하기
                                </button>
                            </div>
                            {error && <p className="text-red-500 text-[10px] md:text-sm font-medium mt-1 md:mt-2">{error}</p>}
                        </form>
                    </div>

                    {/* RIGHT: Live Feed */}
                    <div className="w-full md:flex-1 bg-neutral-950 p-4 md:p-6 flex flex-col h-[40vh] md:h-full overflow-hidden shrink-0">
                        <h3 className="text-gray-500 font-bold uppercase tracking-widest text-[10px] md:text-sm mb-3 md:mb-4">실시간 입찰 현황</h3>
                        <div className="flex-1 space-y-2 md:space-y-3 pr-1 md:pr-2 scrollbar-hide overflow-y-auto">
                            <AnimatePresence>
                                {bids.map((bid, i) => (
                                    <motion.div
                                        key={bid.id || `${bid.amount}-${bid.user_id || bid.userId}`} // Use ID if available
                                        layout
                                        initial={{ opacity: 0, x: 30, scale: 0.9 }}
                                        animate={{
                                            opacity: 1,
                                            x: 0,
                                            scale: i === 0 ? [1, 1.05, 1] : 1,
                                            boxShadow: i === 0 ? "0 0 20px rgba(255, 71, 71, 0.4)" : "none"
                                        }}
                                        exit={{ opacity: 0, scale: 0.8, x: -30 }}
                                        transition={{
                                            type: "spring",
                                            stiffness: 500,
                                            damping: 30,
                                            scale: { duration: 0.3 }
                                        }}
                                        className={`p-4 rounded-xl flex justify-between items-center relative overflow-hidden ${i === 0 ? 'bg-primary/20 border-2 border-primary' : 'bg-neutral-900 border border-neutral-800'}`}
                                    >
                                        {i === 0 && (
                                            <motion.div
                                                initial={{ x: '-100%' }}
                                                animate={{ x: '200%' }}
                                                transition={{ repeat: Infinity, duration: 1.5, ease: "linear", repeatDelay: 1 }}
                                                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent w-1/2 skew-x-12"
                                            />
                                        )}
                                        <div className="flex items-center gap-3 relative z-10">
                                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${i === 0 ? 'bg-primary text-white shadow-lg shadow-primary/50' : 'bg-neutral-700 text-gray-300'}`}>
                                                {bid.userName.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className={`font-bold ${i === 0 ? 'text-white' : 'text-gray-300'}`}>
                                                    {bid.userName} {(bid.user_id === user.id || bid.userId === user.id) && '(나)'}
                                                    {i === 0 && <span className="ml-2 text-[10px] bg-primary text-white px-1.5 py-0.5 rounded-full animate-pulse">BEST</span>}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`font-mono font-bold text-lg relative z-10 ${i === 0 ? 'text-white scale-110' : 'text-gray-300'}`}>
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
