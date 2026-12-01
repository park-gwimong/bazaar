import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import { copyToClipboard } from '../lib/clipboard';
import { formatDate, formatWon } from '../lib/format';
import { useToast } from '../components/common/Toast';
import Icon from '../components/common/Icon';
import { socket } from '../lib/socket';
import { groupWinsByPaymentDestination } from '../lib/settlement';

function BankAccount({ bankAccount, donorName }) {
    const toast = useToast();
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return undefined;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);
    if (!bankAccount) return <p className="notice notice-warning">입금 계좌를 준비하고 있어요. 운영진에게 문의해주세요.</p>;
    const copy = async () => {
        try {
            await copyToClipboard(`${bankAccount.bank} ${bankAccount.account} ${bankAccount.holder}`.trim());
            setCopied(true);
        } catch {
            toast.error('복사하지 못했습니다. 계좌번호를 직접 입력해주세요.');
        }
    };
    return (
        <div className="bg-gray-100 p-4 rounded-2xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
            <div className="min-w-0"><p className="font-semibold text-sm">{bankAccount.bank}</p><p className="text-primary font-mono font-bold text-lg break-all my-1">{bankAccount.account}</p><p className="text-gray-500 text-sm">{bankAccount.holder}</p></div>
            <button onClick={copy} className="btn btn-soft px-3 shrink-0 self-start sm:self-auto" aria-label={`${donorName} 계좌 ${copied ? '복사됨' : '복사'}`} aria-live="polite"><Icon name={copied ? 'check' : 'copy'} size={16} />{copied ? '복사됨' : '복사'}</button>
        </div>
    );
}

export default function HistoryPage() {
    const [history, setHistory] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        setLoadError('');
        api.getHistory().then((data) => { if (active) setHistory(data.history); }).catch((err) => { if (active) setLoadError(errorMessage(err, '낙찰 내역을 불러오지 못했습니다.')); });
        return () => { active = false; };
    }, [attempt]);
    useEffect(() => {
        const refresh = () => setAttempt((value) => value + 1);
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        const closed = (snapshot) => { if (snapshot.event?.type === 'end') refresh(); };
        socket.on('settlement:update', refresh);
        socket.on('connect', refresh);
        socket.on('auction:snapshot', closed);
        document.addEventListener('visibilitychange', visible);
        return () => {
            socket.off('settlement:update', refresh);
            socket.off('connect', refresh);
            socket.off('auction:snapshot', closed);
            document.removeEventListener('visibilitychange', visible);
        };
    }, []);
    const wins = history || [];
    const total = wins.reduce((sum, win) => sum + (win.finalPrice || 0), 0);
    const unpaid = wins.filter((win) => !win.paid).reduce((sum, win) => sum + (win.finalPrice || 0), 0);
    const groups = groupWinsByPaymentDestination(wins);
    return <main id="main" className="page-container py-10 sm:py-12">
            <div className="mb-8"><p className="text-sm font-semibold text-primary mb-2">나의 나눔</p><h1 className="section-title">낙찰 내역</h1><p className="section-description">낙찰받은 물품과 입금할 계좌, 입금 확인 상태를 한눈에 확인하세요.</p></div>
            <div className="max-w-3xl">
            <section className="mb-7" aria-labelledby="history-title">
                <h2 id="history-title" className="field-label">나의 낙찰 내역</h2>
                {loadError ? <div className="notice notice-error flex-col"><p role="alert">{loadError}</p><button onClick={() => setAttempt(attempt + 1)} className="btn btn-secondary">다시 불러오기</button></div> : history === null ? <div className="empty-state py-8" role="status"><span className="loading-spinner" />내역을 불러오고 있어요</div> : wins.length === 0 ? <div className="bg-gray-100 rounded-2xl empty-state py-7"><Icon name="gift" size={28} /><p className="text-sm">아직 낙찰된 물품이 없어요.</p></div> : <>
                    <div className="bg-primary/5 p-5 rounded-2xl"><div className="flex flex-wrap justify-between text-sm text-gray-500 gap-2"><span>낙찰 {wins.length}건 합계</span><span className="font-mono whitespace-nowrap">{formatWon(total)}</span></div><div className="flex flex-col min-[480px]:flex-row min-[480px]:justify-between min-[480px]:items-center gap-1 mt-3"><span className="font-semibold">남은 입금 총액</span><span className="text-2xl text-primary font-mono font-bold whitespace-nowrap">{formatWon(unpaid)}</span></div></div>
                </>}
            </section>
            {!loadError && groups.length > 0 && <section className="mb-7 space-y-4" aria-labelledby="bank-title">
                <div><h2 id="bank-title" className="field-label">입금처별 안내</h2><p className="text-sm text-gray-500">자체 기부는 기부자 계좌로, 기부처 기부는 바자회 지정 계좌로 입금해주세요.</p></div>
                {groups.map((group) => <div key={group.key} className="panel p-4 space-y-4">
                    <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold break-words">{group.name}</h3><span className={`badge ${group.donor?.donationMode ? 'badge-blue' : 'badge-amber'}`}>{!group.donor?.donationMode ? '기부 정보 확인 중' : group.donor.donationMode === 'SELF' ? '자체 기부' : '기부처에 기부'}</span></div>{group.donor?.donationMode === 'BENEFICIARY' && <p className="text-sm text-gray-600 mt-1 break-words">기부처: {group.donor.beneficiary || '운영진이 등록 중이에요.'}</p>}</div>
                    <BankAccount bankAccount={group.donor?.bankAccount} donorName={group.name} />
                    <ul className="divide-y divide-gray-100">{group.items.map((win) => <li key={win.auctionId} className="py-3 flex flex-wrap justify-between items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold break-words">{win.title}</p><p className="text-xs text-gray-500 mt-1 break-words">기부자 {win.provider} · {formatDate(win.endTime)}</p></div><div className="text-right shrink-0"><p className="font-mono font-bold">{formatWon(win.finalPrice)}</p><span className={`badge mt-1 ${win.paid ? 'badge-green' : 'badge-amber'}`}>{win.paid ? '입금 확인됨' : '입금 전'}</span></div></li>)}</ul>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"><span className="text-sm font-semibold">{group.donor?.bankAccount ? '이 계좌로 입금할 금액' : '입금 대기 금액'}</span><strong className="text-primary font-mono text-xl whitespace-nowrap">{formatWon(group.unpaid)}</strong></div>
                </div>)}
                <p className="field-help">운영진이 입금을 확인하면 해당 물품에 반영돼요.</p>
            </section>}
            <a href="/auction" className="btn btn-secondary">경매 보러 가기<Icon name="arrow-right" size={17} /></a>
            </div>
    </main>;
}
