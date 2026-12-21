import React, { useEffect, useState } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { formatWon } from '../../lib/format';
import { groupWinsByPaymentDestination } from '../../lib/settlement';
import Icon from '../common/Icon';
import { useToast } from '../common/Toast';
import { WinList } from './HistorySummary';

const confirmerCopy = {
    DONOR: '기부자가 입금을 확인해요.',
    MANAGER: '기부처 담당자가 입금을 확인해요.',
    ADMIN: '운영진이 입금을 확인해요.',
};
const reportable = (win) => win.status === 'UNPAID' && win.canReport;

function BankAccount({ bankAccount, donorName, sample }) {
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
    return <div className="bg-gray-100 p-4 rounded-2xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div className="min-w-0">
            <p className="font-semibold text-sm">{bankAccount.bank}</p>
            <p className="text-primary font-mono font-bold text-lg break-all my-1">{bankAccount.account}</p>
            <p className="text-gray-500 text-sm">{bankAccount.holder}</p>
        </div>
        {sample ? <span className="badge badge-amber self-start">예시 계좌 · 송금 불가</span> : (
            <button onClick={copy} className="btn btn-soft px-3 shrink-0 self-start sm:self-auto" aria-label={`${donorName} 계좌 ${copied ? '복사됨' : '복사'}`} aria-live="polite">
                <Icon name={copied ? 'check' : 'copy'} size={16} />{copied ? '복사됨' : '계좌 복사'}
            </button>
        )}
    </div>;
}

function Destination({ group, sample, onReport }) {
    const { donor, name, items, due } = group;
    const reportIds = items.filter(reportable).map((win) => win.auctionId);
    const cancelIds = items.filter((win) => win.status === 'REPORTED').map((win) => win.auctionId);
    const Heading = sample ? 'h4' : 'h3';
    return <div className="panel p-4 sm:p-6 space-y-4">
        <div>
            <div className="flex flex-wrap items-center gap-2">
                <Heading className="font-bold min-w-0 break-words">{name}</Heading>
                <span className={`badge ${donor?.donationMode ? 'badge-blue' : 'badge-amber'}`}>{!donor?.donationMode ? '기부 정보 확인 중' : donor.donationMode === 'SELF' ? '자체 기부' : '기부처에 기부'}</span>
            </div>
            {donor?.donationMode === 'BENEFICIARY' && <p className="text-sm text-gray-600 mt-1">기부처: {donor.beneficiary || '운영진이 등록 중이에요.'}</p>}
            <p className="field-help">{confirmerCopy[items[0].confirmerRole]}</p>
        </div>
        <BankAccount sample={sample} bankAccount={donor?.bankAccount} donorName={name} />
        <WinList wins={items} showReturned />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <span className="text-sm font-semibold">{donor?.bankAccount ? '이 계좌로 입금할 금액' : '입금 대기 금액'}</span>
            <strong className="text-primary font-mono text-xl">{formatWon(due)}</strong>
        </div>
        {donor?.bankAccount && (reportIds.length > 0 || cancelIds.length > 0) && <div className="flex flex-wrap justify-end gap-2">
            {cancelIds.length > 0 && <button className="btn btn-secondary grow sm:grow-0" aria-label={`${name} 알림 취소`} onClick={() => onReport(cancelIds, false)}>알림 취소</button>}
            {reportIds.length > 0 && <button className="btn btn-primary grow sm:grow-0" aria-label={`${name} 입금했어요`} onClick={() => onReport(reportIds, true)}>입금했어요</button>}
        </div>}
    </div>;
}

export default function PaySection({ wins, sample = false, onReport }) {
    const groups = groupWinsByPaymentDestination(wins);
    const due = groups.reduce((sum, group) => sum + group.due, 0);
    const reported = groups.reduce((sum, group) => sum + group.reported, 0);
    const Heading = sample ? 'h3' : 'h2';
    return <section className="max-w-3xl space-y-4" aria-labelledby="pay-title">
        <Heading id="pay-title" className="font-bold text-lg">보낼 돈</Heading>
        <div className="bg-primary/5 p-5 rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">보낼 금액</span>
                <strong className="text-2xl text-primary font-mono">{formatWon(due)}</strong>
            </div>
            {wins.some((win) => win.status === 'REPORTED') && <p className="text-sm text-gray-600 font-mono mt-2">확인 대기 {formatWon(reported)}</p>}
        </div>
        {groups.length === 0 && <p className="empty-state py-7">아직 보낼 돈이 없어요.</p>}
        {sample && <p className="field-help">자체 기부는 기부자별로, 기부처 기부는 공통 계좌로 묶이는 예시예요. 아래 계좌로는 송금할 수 없어요.</p>}
        {!sample && wins.some(reportable) && <p className="field-help">은행 앱에서 계좌별로 송금한 뒤 ‘입금했어요’를 눌러주세요.</p>}
        {groups.map((group) => <Destination key={group.key} group={group} sample={sample} onReport={onReport} />)}
    </section>;
}
