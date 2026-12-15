import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { errorCode, errorMessage } from '../../api';
import useCountdown from '../../hooks/useCountdown';
import { formatNumber, formatTime, formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import ItemGallery from '../common/ItemGallery';
import { Modal } from '../common/Modal';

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

function BidForm({ auctionId, minNext, increment, maxBidAmount, ended, onRejected, onBid }) {
    const [amount, setAmount] = useState(String(minNext));
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const input = useRef(null);
    const atLimit = minNext > maxBidAmount;
    const unavailable = pending || ended || atLimit;

    useEffect(() => {
        setAmount((current) => parseInt(current || '0', 10) < minNext ? String(minNext) : current);
    }, [minNext]);

    const add = (delta) => {
        setAmount(String(Math.min(maxBidAmount, Math.max(parseInt(amount || '0', 10) + delta, minNext))));
        setError('');
        setSubmitted(false);
    };
    const submit = async (event) => {
        event.preventDefault();
        if (unavailable) return;
        const value = Number(amount);
        const message = !value ? '입찰 금액을 입력해주세요.' : value < minNext ? `${formatWon(minNext)} 이상으로 입찰해주세요.` : value > maxBidAmount ? `최대 입찰 금액은 ${formatWon(maxBidAmount)}입니다.` : '';
        if (message) {
            setError(message);
            input.current.focus();
            return;
        }
        setPending(true);
        setError('');
        setSubmitted(false);
        try {
            await onBid(auctionId, value);
            setSubmitted(true);
        } catch (err) {
            setError(errorMessage(err));
            onRejected(errorCode(err));
        } finally {
            setPending(false);
        }
    };

    return (
        <form noValidate onSubmit={submit} aria-busy={pending} className="bid-form">
            <label htmlFor="bid-amount" className="field-label">입찰할 금액</label>
            <div className="relative">
                <input ref={input} id="bid-amount" type="text" inputMode="numeric" enterKeyHint="done" autoComplete="off" className="field text-xl font-bold font-mono pr-12" value={amount} disabled={unavailable} aria-invalid={!!error} aria-describedby={`bid-help${error ? ' bid-error' : ''}`} onChange={(event) => { setAmount(event.target.value.replace(/\D/g, '').slice(0, String(maxBidAmount).length)); setSubmitted(false); }} />
                <span className="absolute right-4 top-3.5 text-gray-500">원</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 mb-4">{[1, 5, 10].map((multiplier) => <button key={multiplier} type="button" disabled={unavailable} onClick={() => add(increment * multiplier)} className="btn btn-secondary px-1">+{formatNumber(increment * multiplier)}원</button>)}</div>
            <button type="submit" disabled={unavailable} className="btn btn-primary btn-lg w-full">{pending ? '입찰 중...' : ended ? '마감 결과를 확인하고 있어요' : atLimit ? '최대 입찰 금액에 도달했어요' : `${formatWon(Number(amount) || 0)} 입찰하기`}</button>
            <p id="bid-help" className="field-help text-center">최소 {formatWon(minNext)} · 인상 단위 {formatWon(increment)}</p>
            <div className="min-h-7" aria-live="polite">{error ? <p id="bid-error" className="field-error" role="alert">{error}</p> : submitted && <p className="text-sm text-primary mt-2 flex items-center justify-center gap-1"><Icon name="check" size={16} />입찰했어요. 실시간 순위를 확인해주세요.</p>}</div>
        </form>
    );
}

function BidFeed({ bids, userId }) {
    return (
        <aside className="panel bid-feed" aria-labelledby="bid-feed-title">
            <div className="flex items-center justify-between gap-3 mb-2"><h2 id="bid-feed-title" className="text-lg font-bold">실시간 입찰</h2><span className="badge badge-blue">{bids.length}명 참여</span></div>
            <p className="text-sm text-gray-500 mb-4">참가자별 가장 높은 입찰 금액이에요.</p>
            {bids.length === 0 ? <div className="empty-state py-12"><Icon name="gift" size={32} /><p className="text-sm">첫 번째 나눔의 주인공이 되어보세요.</p></div> : (
                <ol className="bid-list">
                    <AnimatePresence initial={false}>
                        {bids.map((bid, index) => <motion.li key={bid.userId} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }} className="bid-row">
                            <div className="flex items-center gap-3 min-w-0"><span className="avatar">{index + 1}</span><div className="min-w-0"><p className="font-semibold truncate">{bid.userName}{bid.userId === userId && <span className="text-primary ml-1 text-xs">나</span>}</p>{index === 0 && <span className="text-xs text-primary">현재 최고 입찰자</span>}</div></div>
                            <span className={`font-bold font-mono text-sm shrink-0 ${index === 0 ? 'text-primary' : 'text-gray-700'}`}>{formatWon(bid.amount)}</span>
                        </motion.li>)}
                    </AnimatePresence>
                </ol>
            )}
            <div className="flex gap-2 text-xs text-gray-500 mt-5 pt-4 border-t border-gray-100"><Icon name="info" size={16} className="shrink-0 mt-0.5" /><p>마감 5초 전 입찰이 들어오면 남은 시간이 자동으로 5초 연장돼요.</p></div>
        </aside>
    );
}

export default function LiveAuction({ active, user, state, lastEvent, refresh, onBid, embedded = false }) {
    const { auction, item, bids } = active;
    const { bidIncrement, maxBidAmount, clockOffset } = state;
    const remaining = useCountdown(auction.endsAt, clockOffset);
    const seconds = Math.ceil(remaining / 1000);
    const highest = bids[0] || null;
    const currentPrice = highest ? highest.amount : item.startPrice;
    const minNext = highest ? highest.amount + bidIncrement : item.startPrice || bidIncrement;
    const iAmHighest = highest?.userId === user.id;
    const [failedImage, setFailedImage] = useState(null);
    const [showPhotos, setShowPhotos] = useState(false);
    const photoCount = item.images?.length || 0;
    const previousPrice = useRef({ auctionId: auction.id, price: currentPrice });
    const [jump, setJump] = useState(null);
    useEffect(() => {
        const previous = previousPrice.current;
        if (previous.auctionId === auction.id && currentPrice > previous.price) setJump({ amount: currentPrice - previous.price, at: Date.now() });
        previousPrice.current = { auctionId: auction.id, price: currentPrice };
    }, [auction.id, currentPrice]);
    const showJump = useFlash(jump?.at, 2000);
    const extendedAt = (lastEvent?.type === 'bid' && lastEvent.extended) || lastEvent?.type === 'timer' ? lastEvent.at : null;
    const showExtended = useFlash(extendedAt, 3000);
    const handleRejected = (code) => { if (code !== 'BID_TOO_LOW') refresh(); };
    const Container = embedded ? 'section' : 'main';

    return (
        <Container id={embedded ? undefined : 'main'} className={embedded ? '' : 'page-container'} aria-label={embedded ? '샘플 경매 화면' : undefined}>
            {!embedded && <div className="auction-heading pt-7"><p className="text-sm text-gray-500">{state.eventTitle}</p><h1 className="section-title mt-1">지금, 마음을 이어주세요</h1></div>}
            <div className="auction-layout">
                <section className="panel auction-main" aria-label="진행 중인 경매">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 flex-wrap"><span className="badge badge-green"><span className="w-1.5 h-1.5 rounded-full bg-current" />경매 진행 중</span>{showExtended && <span className="badge badge-blue" role="status">시간이 연장됐어요</span>}</div>
                        <div className="text-right shrink-0 ml-auto"><p className="text-xs text-gray-500">마감까지</p><div role="timer" aria-label={seconds > 0 ? `마감까지 ${formatTime(seconds)} 남음` : '마감 결과를 확인하고 있어요'} className={`text-2xl font-bold font-mono whitespace-nowrap ${seconds <= 30 ? 'text-red-600' : ''}`}>{seconds > 0 ? formatTime(seconds) : '마감 중'}</div></div>
                    </div>
                    <div className="auction-product">
                        {item.imageUrl && failedImage !== item.imageUrl ? <img src={item.imageUrl} alt={item.title} onError={() => setFailedImage(item.imageUrl)} /> : <div className="item-placeholder"><Icon name="gift" /></div>}
                        <div className="min-w-0"><span className="badge mb-2">{item.category || '기부 물품'}</span><h2 className="text-xl sm:text-2xl font-bold leading-snug break-words">{item.title}</h2><p className="text-sm text-gray-500 mt-2">{item.provider} 님의 나눔</p>{photoCount > 1 && <button type="button" className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-primary" onClick={() => setShowPhotos(true)} aria-haspopup="dialog"><Icon name="image" size={17} />사진 {photoCount}장 보기</button>}</div>
                    </div>
                    {item.description && <p className="auction-description text-sm text-gray-600 mb-6 leading-relaxed">{item.description}</p>}
                    <div className="price-panel" aria-live="polite" aria-atomic="true">
                        <div className="flex justify-between items-center gap-3 min-h-7"><p className="text-sm text-gray-600">{highest ? '현재 최고가' : '시작가'}</p>{showJump && jump && <span className="badge bg-white text-primary">+{formatNumber(jump.amount)}원</span>}</div>
                        <p className="price-number">{formatNumber(currentPrice)}<span className="text-xl font-semibold ml-1.5">원</span></p>
                        {highest && <p className="text-primary text-sm mt-2 flex items-center gap-1.5"><Icon name={iAmHighest ? 'check' : 'user'} size={17} />{iAmHighest ? '내가 현재 최고 입찰자예요' : `${highest.userName} 님이 가장 높게 입찰했어요`}</p>}
                    </div>
                    <BidForm key={auction.id} auctionId={auction.id} minNext={minNext} increment={bidIncrement} maxBidAmount={maxBidAmount} ended={remaining <= 0} onRejected={handleRejected} onBid={onBid} />
                </section>
                <BidFeed bids={bids} userId={user.id} />
            </div>
            {/* A popup, not the detail page, so bidders keep the countdown and their place. */}
            {showPhotos && <Modal title={item.title} onClose={() => setShowPhotos(false)}><ItemGallery key={item.id} images={item.images} title={item.title} /></Modal>}
        </Container>
    );
}
