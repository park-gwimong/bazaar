import React, { useState } from 'react';
import { formatDate, formatWon } from '../../lib/format';
import { groupReceiptsByBuyer } from '../../lib/settlement';
import { ConfirmModal } from '../common/Modal';
import PaymentStatusBadge from '../common/PaymentStatusBadge';

const roles = [['DONOR', '내 기부 물품'], ['MANAGER', '바자회 지정 기부처']];
const actions = {
    confirm: { label: '입금 확인', question: '아래 금액이 계좌에 들어온 것을 확인했나요?', instruction: '계좌에 들어온 물품만 선택해주세요.' },
    return: { label: '아직 안 들어왔어요', question: '입금이 확인되지 않았다고 낙찰자에게 알릴까요?', instruction: '입금이 확인되지 않은 물품을 선택해주세요. 낙찰자에게 알려드려요.' },
    undo: { label: '확인 취소', question: '이 물품의 입금 확인을 취소할까요? 실제 환불은 이루어지지 않아요.' },
};

function Buyer({ group, sectionTitle, onSelect }) {
    const { buyerName, own, items, unpaid } = group;
    const unconfirmed = items.filter((item) => item.status !== 'PAID');
    const reported = items.filter((item) => item.status === 'REPORTED');
    const Heading = sectionTitle ? 'h4' : 'h3';
    const label = sectionTitle ? `${sectionTitle} ${buyerName}` : buyerName;
    const select = (event, action, candidates) => {
        event.currentTarget.focus({ preventScroll: true });
        // Keep the exact items and prices shown when the dialog opened, even across a refresh.
        const reportsOnly = action === 'confirm' && reported.length > 0;
        const items = candidates.map((item) => ({ ...item, checked: !reportsOnly || item.status === 'REPORTED' }));
        onSelect({ action, sectionTitle, buyerName, items });
    };
    return <div className="panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Heading className="font-bold min-w-0 break-words">{buyerName} 님</Heading>
                {own && <span className="badge badge-blue">본인 낙찰</span>}
            </div>
            {unconfirmed.length > 0 && <p className="text-sm text-gray-600">확인할 금액 <strong className="text-primary font-mono text-lg">{formatWon(unpaid)}</strong></p>}
        </div>
        <ul className="divide-y divide-gray-100">
            {items.map((item) => <li key={item.auctionId} className="py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{item.title}</p>
                    <p className="text-xs text-gray-500 mt-1">기부자 {item.provider}</p>
                    {item.status === 'REPORTED' && item.reportedAt && <p className="text-xs text-gray-500 mt-1">입금했다고 알림 · {formatDate(item.reportedAt)}</p>}
                    {item.status === 'PAID' && item.paidAt && <p className="text-xs text-gray-500 mt-1">입금 확인 · {formatDate(item.paidAt)}</p>}
                </div>
                <div className="flex flex-wrap justify-between items-center gap-2">
                    <strong className="font-mono">{formatWon(item.price)}</strong>
                    <PaymentStatusBadge status={item.status} />
                    {item.status === 'PAID' && <button className="btn btn-secondary px-3" aria-label={`${label} ${item.title} 확인 취소`} aria-haspopup="dialog" onClick={(event) => select(event, 'undo', [item])}>확인 취소</button>}
                </div>
            </li>)}
        </ul>
        {unconfirmed.length > 0 && <div className="flex flex-wrap justify-end gap-2 pt-4 border-t">
            {reported.length > 0 && <button className="btn btn-secondary grow sm:grow-0" aria-label={`${label} 아직 안 들어왔어요`} aria-haspopup="dialog" onClick={(event) => select(event, 'return', reported)}>아직 안 들어왔어요</button>}
            <button className="btn btn-primary grow sm:grow-0" aria-label={`${label} 입금 확인`} aria-haspopup="dialog" onClick={(event) => select(event, 'confirm', unconfirmed)}>입금 확인</button>
        </div>}
    </div>;
}

export default function ReceiveSection({ receipts, onConfirm, onReturn }) {
    const [target, setTarget] = useState(null);
    const sections = roles.map(([role, title]) => ({
        role, title, groups: groupReceiptsByBuyer(receipts.filter((item) => item.role === role)),
    })).filter((section) => section.groups.length > 0);
    const split = sections.length > 1;
    const selected = target?.items.filter((item) => item.checked) ?? [];
    const toggle = (auctionId) => setTarget((current) => ({
        ...current,
        items: current.items.map((item) => item.auctionId === auctionId ? { ...item, checked: !item.checked } : item),
    }));
    const submit = async () => {
        const ids = selected.map((item) => item.auctionId);
        if (target.action === 'return') await onReturn(ids);
        else await onConfirm(ids, target.action === 'confirm');
        setTarget(null);
    };
    return <section className="max-w-3xl space-y-5" aria-labelledby="receive-title">
        <div>
            <h2 id="receive-title" className="font-bold text-lg">받을 돈</h2>
            {receipts.some((item) => item.status !== 'PAID') && <p className="field-help">통장 입금 내역과 낙찰 금액을 비교한 뒤 ‘입금 확인’을 눌러주세요.</p>}
        </div>
        {receipts.length === 0 && <p className="empty-state py-7">아직 받을 돈이 없어요.</p>}
        {sections.map(({ role, title, groups }) => <section key={role} className="space-y-4" aria-labelledby={split ? `receipts-${role}` : undefined}>
            {split && <h3 id={`receipts-${role}`} className="font-bold">{title}</h3>}
            {groups.map((group) => <Buyer key={group.key} group={group} sectionTitle={split ? title : null} onSelect={setTarget} />)}
        </section>)}
        {target && <ConfirmModal title={actions[target.action].label} confirmLabel={actions[target.action].label} confirmDisabled={!selected.length} onClose={() => setTarget(null)} onConfirm={submit}>
            {target.sectionTitle && <p className="field-label">{target.sectionTitle}</p>}
            <p className="font-bold mb-2">{target.buyerName} 님</p>
            {target.items.length > 1 ? <>
                <p>{actions[target.action].instruction}</p>
                <fieldset className="min-w-0 mt-4 divide-y">
                    <legend className="sr-only">{actions[target.action].label} 대상 물품</legend>
                    {target.items.map((item) => <label key={item.auctionId} className="flex items-center gap-3 min-h-[44px] py-2 cursor-pointer">
                        <input type="checkbox" className="shrink-0 accent-primary" checked={item.checked} onChange={() => toggle(item.auctionId)} />
                        <span className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                            <span className="min-w-0 break-words mr-auto">{item.title}</span>
                            <strong className="font-mono">{formatWon(item.price)}</strong>
                            <PaymentStatusBadge status={item.status} />
                        </span>
                    </label>)}
                </fieldset>
                <p className="font-bold font-mono text-right mt-3" aria-live="polite">합계 {formatWon(selected.reduce((sum, item) => sum + item.price, 0))}</p>
            </> : <>
                <p>{actions[target.action].question}</p>
                <ul className="mt-4">
                    <li className="py-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="min-w-0">{target.items[0].title}</p><strong className="font-mono">{formatWon(target.items[0].price)}</strong>
                    </li>
                </ul>
            </>}
        </ConfirmModal>}
    </section>;
}
