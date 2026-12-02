import React, { useCallback, useEffect, useRef, useState } from 'react';
import LearningLayout from '../components/learning/LearningLayout';
import Icon from '../components/common/Icon';
import Form from '../components/common/Form';
import DonorFields from '../components/common/DonorFields';
import ItemFields from '../components/common/ItemFields';
import ItemPhotoField from '../components/common/ItemPhotoField';
import { ConfirmModal } from '../components/common/Modal';
import { useToast } from '../components/common/Toast';
import ItemCard from '../components/landing/ItemCard';
import LiveAuction from '../components/auction/LiveAuction';
import HistorySummary from '../components/auction/HistorySummary';
import { resizeImage } from '../lib/image';
import { formatWon } from '../lib/format';
import { DEMO_DONOR, DEMO_ITEMS, DEMO_RULES, DEMO_USER, createDemoAuction, createDemoWins, placeDemoBid, demoWinning } from '../lib/demo';

const steps = [['donor', '기부 방식', 'user'], ['items', '물품 등록', 'gift'], ['auction', '입찰 체험', 'trophy'], ['history', '낙찰·입금', 'receipt']];
const readStep = () => steps.some(([id]) => '#' + id === window.location.hash) ? window.location.hash.slice(1) : 'donor';
const emptyItem = () => ({ title: '', startPrice: '5000', category: '생활', description: '' });

function SampleItems({ donor }) {
    const [items, setItems] = useState(() => DEMO_ITEMS.map((item) => ({ ...item })));
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyItem);
    const [photo, setPhoto] = useState(null);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [photoError, setPhotoError] = useState('');
    const addButton = useRef(null);
    const toast = useToast();
    const selectPhoto = async (file) => {
        setPhotoError('');
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setPhotoError('JPG, PNG, WEBP 사진을 선택해주세요.'); return; }
        setPhotoBusy(true);
        try { setPhoto({ url: await resizeImage(file), name: file.name }); }
        catch { setPhotoError('사진을 읽지 못했어요. 다른 사진을 선택해주세요.'); }
        finally { setPhotoBusy(false); }
    };
    const finish = () => {
        setForm(emptyItem()); setPhoto(null); setPhotoError(''); setEditing(false);
        requestAnimationFrame(() => addButton.current?.focus());
    };
    const save = () => {
        setItems((current) => [{ ...form, id: `demo-${Date.now()}`, provider: donor.name.trim(), startPrice: Number(form.startPrice), imageUrl: photo?.url, status: 'NONE' }, ...current]);
        finish();
        toast.success('샘플 목록에 물품을 등록했어요.');
    };
    return <>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6"><div><h2 id="items-title" className="section-title" tabIndex={-1}>기부 물품을 둘러보고 등록해요</h2><p className="section-description">샘플 기부자로 등록된 상태예요. 직접 물품 정보를 입력해보세요.</p></div><button ref={addButton} onClick={() => setEditing(true)} className="btn btn-primary" disabled={editing}>샘플 물품 등록</button></div>
        {editing && <section className="panel p-5 sm:p-7 mb-7" aria-labelledby="sample-item-title"><h3 id="sample-item-title" className="text-xl font-bold mb-2">샘플 물품 등록</h3><p className="text-sm text-gray-500 mb-6">체험용 내용만 입력해주세요. 사진과 입력값은 서버로 전송되지 않아요.</p><Form noValidate onSubmit={save} disabled={photoBusy}>
            <ItemFields form={form} onChange={setForm} donor={donor} autoFocus />
            <ItemPhotoField imageUrl={photo?.url} fileName={photo?.name} pending={photoBusy} error={photoError} onSelect={selectPhoto} onRemove={() => { setPhoto(null); setPhotoError(''); }} />
            <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn btn-secondary" onClick={finish}>취소</button><button type="submit" className="btn btn-primary btn-lg">샘플 목록에 등록</button></div>
        </Form></section>}
        <p className="text-sm text-gray-500 mb-4">총 {items.length}개 · 물품과 이미지는 체험용 예시예요.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{items.map((item) => <ItemCard key={item.id} item={item} showStatus />)}</div>
        <div className="demo-next"><p>실제 물품은 <strong>기부 물품 → 내 기부 물품</strong>에서 등록해요.</p><a href="#auction" className="btn btn-soft">다음: 입찰 체험<Icon name="arrow-right" size={17} /></a></div>
    </>;
}

function DemoExperience() {
    const [step, setStep] = useState(readStep);
    const [donor, setDonor] = useState(() => ({ ...DEMO_DONOR, bankAccount: { ...DEMO_DONOR.bankAccount } }));
    const [auction, setAuction] = useState(createDemoAuction);
    const [wins, setWins] = useState(createDemoWins);
    const [lastEvent, setLastEvent] = useState(null);
    const [showPaid, setShowPaid] = useState(false);
    const toast = useToast();
    useEffect(() => {
        const change = () => {
            const next = readStep(); setStep(next);
            requestAnimationFrame(() => { const heading = document.getElementById(`${next}-title`); heading?.focus({ preventScroll: true }); heading?.scrollIntoView({ block: 'start', behavior: 'instant' }); });
        };
        window.addEventListener('hashchange', change);
        if (window.location.hash) requestAnimationFrame(change);
        return () => window.removeEventListener('hashchange', change);
    }, []);
    useEffect(() => {
        if (step === 'auction' && !auction.endsAt) setAuction((current) => ({ ...current, endsAt: new Date(Date.now() + 120000).toISOString() }));
    }, [step, auction.endsAt]);
    const closeAuction = useCallback(() => {
        if (auction.closed || !auction.endsAt) return;
        setAuction((current) => ({ ...current, closed: true }));
        const winning = demoWinning(auction);
        if (winning) setWins((current) => [...current.filter((win) => win.auctionId !== winning.auctionId), winning]);
    }, [auction]);
    useEffect(() => {
        if (!auction.endsAt || auction.closed) return undefined;
        const timer = setInterval(() => { if (Date.now() >= Date.parse(auction.endsAt)) closeAuction(); }, 250);
        return () => clearInterval(timer);
    }, [auction.endsAt, auction.closed, closeAuction]);
    const bid = async (_id, amount) => {
        const next = placeDemoBid(auction, amount);
        setAuction(next);
        setLastEvent({ type: 'bid', extended: next.endsAt !== auction.endsAt, at: Date.now() });
    };
    const restartAuction = () => {
        setAuction({ ...createDemoAuction(), endsAt: new Date(Date.now() + 120000).toISOString() });
        setWins((current) => current.filter((win) => win.auctionId !== 'demo-auction'));
        setLastEvent(null);
        setShowPaid(false);
    };
    return <>
        <nav className="demo-navigation" aria-label="샘플 체험 순서">{steps.map(([id, label, icon], index) => <a key={id} href={`#${id}`} aria-current={step === id ? 'step' : undefined}><span className="demo-step-index">{index + 1}</span><span>{label}</span><Icon name={icon} size={18} className="hidden sm:block" /></a>)}</nav>
        <div className="demo-stage">
            <section id="donor" hidden={step !== 'donor'} aria-labelledby="donor-title">
                <div className="mb-6"><h2 id="donor-title" tabIndex={-1} className="section-title">어떤 방식으로 기부할까요?</h2><p className="section-description">샘플 기부자의 방식을 바꿔보세요. 자체 기부를 선택하면 계좌 입력이 나타나요.</p></div>
                <div className="demo-donor-layout"><div className="panel p-5 sm:p-7"><Form noValidate onSubmit={() => { toast.success('샘플 기부 방식을 선택했어요.'); window.location.hash = 'items'; }}><DonorFields form={donor} onChange={setDonor} designatedBeneficiary={{ name: '함께나눔 (샘플 기부처)' }} /><button className="btn btn-primary btn-lg w-full" type="submit">이 방식으로 물품 등록 체험<Icon name="arrow-right" size={17} /></button></Form></div>
                    <aside className="demo-tip"><span className="guide-role-icon mb-4"><Icon name="user" size={26} /></span><h3 className="font-bold text-lg mb-3">실제 등록은 이렇게 해요</h3><ol className="list-decimal pl-5 text-sm text-gray-600 space-y-3"><li>홈에서 ‘기부자로 등록하기’를 선택해요.</li><li>이름과 숫자 4자리 PIN, PIN 확인을 입력해요.</li><li>여기서 연습한 기부 방식을 선택하고 등록해요.</li></ol><p className="text-sm text-gray-500 mt-5">체험 페이지에서는 이름·PIN으로 실제 계정을 만들지 않아요.</p><a href="/guide#donor" className="nav-link mt-4">기부 방식 자세히 보기<Icon name="arrow-right" size={15} /></a></aside>
                </div>
            </section>
            <section id="items" hidden={step !== 'items'} aria-labelledby="items-title"><SampleItems donor={donor} /></section>
            <section id="auction" hidden={step !== 'auction'} aria-labelledby="auction-title">
                <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 id="auction-title" tabIndex={-1} className="section-title">샘플 물품에 입찰해보세요</h2><p className="section-description">‘체험 참여자’로 입찰해요. 다른 참가자의 입찰은 미리 준비된 예시예요.</p></div><button className="btn btn-secondary" onClick={restartAuction}>경매 다시 체험</button></div>
                <div className="notice mt-5"><Icon name="info" className="shrink-0" /><p>2분 동안 체험해요. 입찰한 뒤 ‘마감 결과 미리 보기’를 누르면 기다리지 않고 낙찰 결과를 볼 수 있어요.</p></div>
                {auction.closed ? <div className="panel p-6 sm:p-9 my-6 text-center" role="status"><Icon name="trophy" size={38} className="text-primary mx-auto mb-4" /><h3 className="text-2xl font-bold">{auction.bids[0].userId === DEMO_USER.id ? '샘플 물품을 낙찰받았어요!' : `${auction.bids[0].userName} 님이 낙찰받았어요`}</h3><p className="text-gray-500 mt-3">{DEMO_ITEMS[0].title} · {formatWon(auction.bids[0].amount)}</p><p className="text-sm text-gray-500 mt-2">실제 물품 낙찰이나 결제는 발생하지 않아요.</p><a href="#history" className="btn btn-primary mt-6">낙찰·입금 화면 보기<Icon name="arrow-right" size={16} /></a></div>
                    : <LiveAuction embedded active={{ auction, item: DEMO_ITEMS[0], bids: auction.bids }} user={DEMO_USER} state={DEMO_RULES} lastEvent={lastEvent} onBid={bid} refresh={() => { if (Date.now() >= Date.parse(auction.endsAt)) closeAuction(); }} />}
                {!auction.closed && <div className="demo-next"><p>실제 경매에서는 운영진이 경매를 진행하고 마감해요.</p><button className="btn btn-soft" onClick={closeAuction} disabled={!auction.endsAt}>마감 결과 미리 보기<Icon name="arrow-right" size={17} /></button></div>}
            </section>
            <section id="history" hidden={step !== 'history'} aria-labelledby="history-title">
                <h2 id="history-title" tabIndex={-1} className="section-title">낙찰 후 입금 안내를 확인해요</h2><p className="section-description mb-6">가상 낙찰 내역이에요. 직접 낙찰받은 샘플 물품도 여기에 추가돼요.</p>
                <div className="panel p-5 mb-7"><p className="font-bold mb-2">운영진의 입금 확인 전후를 비교해보세요</p><p className="text-sm text-gray-600 mb-4">실제 입금 확인은 운영진이 해요. 여기서는 확인 상태만 바꿔보는 예시예요.</p><fieldset className="flex flex-wrap gap-5"><legend className="sr-only">입금 확인 예시 상태</legend>{[[false, '확인 전 · 일부 입금'], [true, '운영진이 모두 확인한 후']].map(([value, label]) => <label key={label} className="inline-flex items-center gap-2 cursor-pointer min-h-11"><input type="radio" name="demo-payment" checked={showPaid === value} onChange={() => setShowPaid(value)} className="accent-primary" /><span className="text-sm font-semibold">{label}</span></label>)}</fieldset></div>
                <HistorySummary sample history={showPaid ? wins.map((win) => ({ ...win, paid: true })) : wins} />
                <div className="demo-next"><p>실제 계좌와 입금액은 본인의 <strong>낙찰 내역</strong>에서 확인해주세요.</p><a href="/guide#payment" className="btn btn-soft">입금 방법 자세히 보기<Icon name="arrow-right" size={17} /></a></div>
            </section>
        </div>
    </>;
}

export default function DemoPage() {
    const [version, setVersion] = useState(0);
    const [resetOpen, setResetOpen] = useState(false);
    return <LearningLayout page="demo"><main id="main" className="page-container learning-main">
        <section className="learning-hero" aria-labelledby="demo-title"><div><span className="badge badge-blue mb-4">샘플 체험 · 로그인 없이 이용</span><h1 id="demo-title" className="learning-title">연습으로 시작하는<br />첫 번째 나눔.</h1><p className="section-description mt-4">가상 물품으로 등록부터 입찰, 낙찰 내역까지 살펴보세요.</p></div><button className="btn btn-secondary self-start" onClick={() => setResetOpen(true)}>체험 처음부터</button></section>
        <aside className="demo-notice" aria-label="샘플 체험 안내"><Icon name="shield" size={24} className="shrink-0" /><div><p className="font-bold">모든 물품·이름·계좌는 체험용이에요</p><p className="text-sm mt-1">실제 등록·입찰·입금에 반영되지 않아요. 실제 개인정보 대신 샘플 값을 사용해주세요. 이 페이지를 벗어나거나 새로고침하면 체험 내용이 초기화돼요.</p></div></aside>
        <DemoExperience key={version} />
        <div className="learning-invite"><div><h2 className="font-bold text-lg">준비됐다면 Bazaar로</h2><p className="text-sm text-gray-500 mt-1">실제 참여는 홈에서 이름과 PIN을 등록해 시작해요.</p></div><a href="/#join" className="btn btn-primary">Bazaar에서 참여하기<Icon name="arrow-right" size={17} /></a></div>
    </main>{resetOpen && <ConfirmModal title="체험을 처음부터 시작할까요?" confirmLabel="처음부터 체험" cancelLabel="계속 체험" onClose={() => setResetOpen(false)} onConfirm={() => { window.location.hash = 'donor'; setVersion((value) => value + 1); setResetOpen(false); }}><p>이 페이지에서 입력한 샘플 물품과 입찰 기록이 초기화돼요. 실제 바자회 데이터에는 영향을 주지 않아요.</p></ConfirmModal>}</LearningLayout>;
}
