import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, errorCode, errorMessage } from '../../api';
import useCountdown from '../../hooks/useCountdown';
import { formatNumber, formatTime, formatWon } from '../../lib/format';

/** Shows `content` for `durationMs` each time `trigger` changes to a truthy value. */
function useFlash(trigger, durationMs) {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        if (!trigger) return undefined;
        setVisible(true);
        const timer = setTimeout(() => setVisible(false), durationMs);
        return () => clearTimeout(timer);
    }, [trigger, durationMs]);
    return visible;
}

function Timer({ endsAt, clockOffset }) {
    const ms = useCountdown(endsAt, clockOffset);
    const seconds = Math.ceil(ms / 1000);
    const urgent = seconds <= 5;

    if (ms <= 0) return <div className="font-bold text-red-400 animate-pulse">마감 처리 중...</div>;

    return (
        <motion.div
            role="timer"
            aria-label={`남은 시간 ${formatTime(seconds)}`}
            animate={urgent ? { scale: [1, 1.1, 1] } : { scale: 1 }}
            transition={urgent ? { duration: 0.5, repeat: Infinity, ease: 'easeInOut' } : {}}
            className={`font-mono text-4xl md:text-5xl font-black tracking-tighter ${
                urgent ? 'text-red-500' : seconds <= 30 ? 'text-red-400' : 'text-white'
            }`}
        >
            {formatTime(seconds)}
        </motion.div>
    );
}

function BidForm({ auctionId, minNext, increment, maxBidAmount, onRejected }) {
    const [amount, setAmount] = useState(String(minNext));
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    // Keep the input at a valid bid as the price moves.
    useEffect(() => {
        setAmount((current) => (parseInt(current || '0', 10) < minNext ? String(minNext) : current));
    }, [minNext]);

    const add = (delta) => {
        const next = Math.min(maxBidAmount, Math.max(parseInt(amount || '0', 10) + delta, minNext));
        setAmount(String(next));
        setError('');
    };

    const submit = async (event) => {
        event.preventDefault();
        const value = parseInt(amount, 10);
        if (!value) return setError('입찰 금액을 입력해주세요.');
        if (value < minNext) return setError(`${formatWon(minNext)} 이상으로 입찰해주세요.`);
        if (value > maxBidAmount) return setError(`최대 입찰 금액은 ${formatWon(maxBidAmount)}입니다.`);

        setPending(true);
        setError('');
        try {
            await api.placeBid(auctionId, value);
        } catch (err) {
            setError(errorMessage(err));
            onRejected(errorCode(err));
        } finally {
            setPending(false);
        }
    };

    return (
        <div className="w-full max-w-sm">
            <div className="mb-3 flex gap-2">
                {[1, 5, 10].map((multiplier) => (
                    <button
                        key={multiplier}
                        type="button"
                        onClick={() => add(increment * multiplier)}
                        className="flex-1 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg py-2 text-sm font-bold transition-colors"
                    >
                        +{formatNumber(increment * multiplier)}
                    </button>
                ))}
            </div>
            <form onSubmit={submit}>
                <div className="flex gap-2">
                    <input
                        type="text"
                        inputMode="numeric"
                        aria-label="입찰 금액"
                        className="flex-1 min-w-0 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:border-primary focus:outline-none text-lg font-mono"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value.replace(/\D/g, '').slice(0, String(maxBidAmount).length))}
                    />
                    <button
                        type="submit"
                        disabled={pending}
                        className="bg-primary hover:bg-red-600 text-white font-bold px-6 py-3 rounded-xl transition-transform active:scale-95 disabled:opacity-50 shrink-0"
                    >
                        {pending ? '입찰 중' : '입찰하기'}
                    </button>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                    최소 입찰가 {formatWon(minNext)} · 인상 단위 {formatWon(increment)}
                </p>
                {error && <p className="text-red-500 text-sm font-medium mt-1" role="alert">{error}</p>}
            </form>
        </div>
    );
}

function BidFeed({ bids, userId }) {
    return (
        <div className="w-full md:flex-1 bg-neutral-950 p-4 md:p-6 flex flex-col min-h-0 flex-1 md:h-full overflow-hidden">
            <h3 className="text-gray-500 font-bold tracking-widest text-xs md:text-sm mb-3">실시간 입찰 현황</h3>
            <div className="flex-1 space-y-2 md:space-y-3 overflow-y-auto pr-1">
                {bids.length === 0 && <p className="text-gray-600 text-sm">아직 입찰이 없습니다. 첫 입찰자가 되어보세요!</p>}
                <AnimatePresence initial={false}>
                    {bids.map((bid, index) => (
                        <motion.div
                            key={bid.userId}
                            layout
                            initial={{ opacity: 0, x: 30 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                            className={`p-3 md:p-4 rounded-xl flex justify-between items-center gap-3 ${
                                index === 0 ? 'bg-primary/20 border-2 border-primary' : 'bg-neutral-900 border border-neutral-800'
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                                    index === 0 ? 'bg-primary text-white' : 'bg-neutral-700 text-gray-300'
                                }`}>
                                    {bid.userName.charAt(0).toUpperCase()}
                                </div>
                                <p className={`font-bold truncate ${index === 0 ? 'text-white' : 'text-gray-300'}`}>
                                    {bid.userName} {bid.userId === userId && '(나)'}
                                    {index === 0 && <span className="ml-2 text-[10px] bg-primary text-white px-1.5 py-0.5 rounded-full">최고가</span>}
                                </p>
                            </div>
                            <div className={`font-mono font-bold text-lg shrink-0 ${index === 0 ? 'text-white' : 'text-gray-300'}`}>
                                {formatNumber(bid.amount)}
                            </div>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>
        </div>
    );
}

export default function LiveAuction({ active, user, state, lastEvent, refresh }) {
    const { auction, item, bids } = active;
    const { bidIncrement, maxBidAmount, clockOffset } = state;

    const highest = bids[0] || null;
    const currentPrice = highest ? highest.amount : item.startPrice;
    const minNext = highest ? highest.amount + bidIncrement : item.startPrice || bidIncrement;
    const iAmHighest = highest?.userId === user.id;

    // "+1,000" badge when the price jumps.
    const previousPrice = useRef({ auctionId: auction.id, price: currentPrice });
    const [jump, setJump] = useState(null);
    useEffect(() => {
        const previous = previousPrice.current;
        if (previous.auctionId === auction.id && currentPrice > previous.price) {
            setJump({ amount: currentPrice - previous.price, at: Date.now() });
        }
        previousPrice.current = { auctionId: auction.id, price: currentPrice };
    }, [auction.id, currentPrice]);
    const showJump = useFlash(jump?.at, 2000);

    const extendedAt = (lastEvent?.type === 'bid' && lastEvent.extended) || lastEvent?.type === 'timer' ? lastEvent.at : null;
    const showExtended = useFlash(extendedAt, 3000);

    // A rejected bid usually means our view was stale: resync.
    const handleRejected = (code) => {
        if (code !== 'BID_TOO_LOW') refresh();
    };

    return (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
            <div className="flex-none md:flex-1 p-4 md:px-12 md:py-8 flex flex-col items-center md:items-start border-b md:border-b-0 md:border-r border-neutral-800 md:h-full md:overflow-y-auto">
                <div className="flex items-center justify-between md:justify-start gap-4 mb-3 w-full">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-1 rounded-full text-[11px] font-bold tracking-widest">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            진행중
                        </div>
                        <AnimatePresence>
                            {showExtended && (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.8 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.8 }}
                                    className="bg-primary/20 text-primary text-xs font-bold px-2 py-1 rounded-lg border border-primary/30"
                                >
                                    ⚡ 시간 연장
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                    <Timer endsAt={auction.endsAt} clockOffset={clockOffset} />
                </div>

                <div className="flex items-center gap-4 w-full mb-3 md:mb-4 md:flex-col md:items-start">
                    {item.imageUrl && (
                        <img src={item.imageUrl} alt="" className="w-20 h-20 md:w-full md:max-w-sm md:h-40 object-cover rounded-xl border border-neutral-700 shrink-0" />
                    )}
                    <div className="min-w-0">
                        <h1 className="text-2xl md:text-5xl font-black mb-1 leading-tight text-white tracking-tight break-words">{item.title}</h1>
                        <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                            <span className="text-xs bg-neutral-800 text-gray-400 px-3 py-1 rounded-full border border-neutral-700">{item.category || '미분류'}</span>
                            <p className="text-sm md:text-lg text-gray-400">기부자: <span className="text-gray-300">{item.provider}</span></p>
                        </div>
                        {item.description && <p className="hidden md:block text-gray-400 mt-2">{item.description}</p>}
                    </div>
                </div>

                <div className="bg-neutral-800 p-4 md:p-6 rounded-2xl w-full max-w-sm mb-4 relative border border-neutral-700 shadow-2xl" aria-live="polite">
                    <div className="flex justify-between items-start">
                        <p className="text-gray-500 text-xs font-bold tracking-wider">{highest ? '현재 최고가' : '시작가'}</p>
                        <AnimatePresence>
                            {showJump && jump && (
                                <motion.div
                                    key={jump.at}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    className="text-primary font-mono font-bold text-sm bg-primary/10 px-2.5 py-0.5 rounded-full border border-primary/20"
                                >
                                    +{formatNumber(jump.amount)}
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                    <motion.div
                        key={currentPrice}
                        initial={{ y: 12, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                        className="text-4xl md:text-6xl font-mono font-black text-white flex items-baseline gap-1"
                    >
                        {formatNumber(currentPrice)}
                        <span className="text-base md:text-xl text-gray-500 font-bold">원</span>
                    </motion.div>
                    {highest && (
                        <p className={`mt-2 text-sm font-bold ${iAmHighest ? 'text-gold' : 'text-primary'}`}>
                            {iAmHighest ? '👑 내가 현재 최고 입찰자입니다' : `최고 입찰자: ${highest.userName}`}
                        </p>
                    )}
                </div>

                <BidForm
                    key={auction.id}
                    auctionId={auction.id}
                    minNext={minNext}
                    increment={bidIncrement}
                    maxBidAmount={maxBidAmount}
                    onRejected={handleRejected}
                />
            </div>

            <BidFeed bids={bids} userId={user.id} />
        </div>
    );
}
