import React, { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import PaySection from '../components/auction/PaySection';
import ReceiveSection from '../components/auction/ReceiveSection';
import { useToast } from '../components/common/Toast';

export default function SettlementPage({ settlement, error, reload }) {
    const toast = useToast();
    const [hash, setHash] = useState(() => window.location.hash);
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const receiving = settlement?.isConfirmer && hash === '#receive';

    useEffect(() => {
        const change = () => setHash(window.location.hash);
        window.addEventListener('hashchange', change);
        return () => {
            pending.current = false;
            window.removeEventListener('hashchange', change);
        };
    }, []);

    const submit = async (request, success) => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        try {
            await request();
            if (pending.current) toast.success(success);
        } catch (err) {
            if (pending.current) toast.error(errorMessage(err));
        } finally {
            if (pending.current) await reload();
            pending.current = false;
            setBusy(false);
        }
    };
    const report = (auctionIds, reported) => submit(
        () => api.reportPayments(auctionIds, reported), reported ? '입금 사실을 알렸어요.' : '입금 알림을 취소했어요.'
    );
    const confirm = (auctionIds, paid) => submit(
        () => api.confirmPayments(auctionIds, paid), paid ? '입금을 확인했어요.' : '입금 확인을 취소했어요.'
    );
    const returnPayments = (auctionIds) => submit(
        () => api.returnPayments(auctionIds), '입금이 확인되지 않았다고 낙찰자에게 알렸어요.'
    );

    return <main id="main" className="page-container py-10 sm:py-12">
        <div className="mb-7"><p className="text-sm font-semibold text-primary mb-2">나의 나눔</p><h1 className="section-title">정산하기</h1></div>
        {error && <div className="notice notice-error flex-wrap items-center max-w-3xl mb-5"><p role="alert">{error}</p><button onClick={reload} className="btn btn-secondary">다시 불러오기</button></div>}
        {!settlement && !error && <div className="empty-state" role="status"><span className="loading-spinner" />정산 내역을 불러오고 있어요</div>}
        {settlement?.isConfirmer && <nav aria-label="정산 메뉴" className="flex flex-wrap gap-2 mb-7 border-b pb-4 max-w-3xl">
            <a href="#pay" className={`btn ${receiving ? 'btn-secondary' : 'btn-soft'}`} aria-current={receiving ? undefined : 'page'}>보낼 돈</a>
            <a href="#receive" className={`btn ${receiving ? 'btn-soft' : 'btn-secondary'}`} aria-current={receiving ? 'page' : undefined}>
                받을 돈{settlement.pendingCount > 0 && <span className="badge badge-blue">확인할 입금 {settlement.pendingCount}</span>}
            </a>
        </nav>}
        {settlement && <fieldset id={receiving ? 'receive' : 'pay'} className="min-w-0" disabled={busy} aria-busy={busy} aria-labelledby={receiving ? 'receive-title' : 'pay-title'}>
            {receiving
                ? <ReceiveSection receipts={settlement.receive} onConfirm={confirm} onReturn={returnPayments} />
                : <PaySection wins={settlement.pay} onReport={report} />}
        </fieldset>}
    </main>;
}
