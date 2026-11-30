import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api, errorMessage } from '../../api';
import { copyToClipboard } from '../../lib/clipboard';
import { formatDate, formatWon } from '../../lib/format';
import { useToast } from '../common/Toast';

function BankAccount({ bankAccount }) {
    const toast = useToast();
    const [copied, setCopied] = useState(false);

    if (!bankAccount) {
        return <p className="text-sm text-gray-400">입금 계좌는 운영진이 안내해 드립니다.</p>;
    }

    const copy = async () => {
        try {
            await copyToClipboard(`${bankAccount.bank} ${bankAccount.account} ${bankAccount.holder}`.trim());
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            toast.error('복사하지 못했습니다. 계좌번호를 직접 입력해주세요.');
        }
    };

    return (
        <div className="bg-neutral-900 p-4 rounded-lg border border-neutral-700 flex justify-between items-center gap-3">
            <div className="min-w-0">
                <p className="text-white font-bold">{bankAccount.bank}</p>
                <p className="text-primary font-mono text-lg break-all">{bankAccount.account}</p>
                <p className="text-gray-400 text-sm">{bankAccount.holder}</p>
            </div>
            <button
                onClick={copy}
                className={`shrink-0 px-3 py-2 rounded-lg text-sm font-bold transition-all ${
                    copied ? 'bg-green-500/20 text-green-500 border border-green-500/50' : 'bg-primary/20 text-primary hover:bg-primary/30'
                }`}
            >
                {copied ? '✅ 복사됨' : '📋 복사'}
            </button>
        </div>
    );
}

export default function ProfileModal({ user, bankAccount, onRenamed, onLoggedOut, onClose }) {
    const toast = useToast();
    const [name, setName] = useState(user.name);
    const [history, setHistory] = useState(null);

    useEffect(() => {
        api.getHistory()
            .then((data) => setHistory(data.history))
            .catch((err) => {
                setHistory([]);
                toast.error(errorMessage(err, '낙찰 내역을 불러오지 못했습니다.'));
            });
    }, [toast]);

    const rename = async (event) => {
        event.preventDefault();
        try {
            const data = await api.rename(name);
            onRenamed(data.user);
            setName(data.user.name);
            toast.success('이름을 변경했습니다.');
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const logout = async () => {
        await api.logout().catch(() => {});
        onLoggedOut();
    };

    const wins = history || [];
    const total = wins.reduce((sum, win) => sum + (win.finalPrice || 0), 0);
    const unpaid = wins.filter((win) => !win.paid).reduce((sum, win) => sum + (win.finalPrice || 0), 0);
    const label = 'text-xs text-gray-500 font-bold mb-2 block';

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="내 프로필"
                className="bg-neutral-800 p-6 md:p-8 rounded-2xl w-full max-w-md border border-neutral-700 shadow-2xl max-h-[90vh] overflow-y-auto"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold">내 프로필</h2>
                    <button onClick={onClose} aria-label="닫기" className="text-gray-400 hover:text-white p-2">✕</button>
                </div>

                <div className="mb-6">
                    <span className={label}>나의 낙찰 내역</span>
                    <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                        {history === null ? (
                            <p className="text-gray-500 text-sm">불러오는 중...</p>
                        ) : wins.length === 0 ? (
                            <p className="text-gray-500 text-sm">아직 낙찰된 물품이 없습니다.</p>
                        ) : (
                            wins.map((win) => (
                                <div key={win.auctionId} className="bg-neutral-900 p-3 rounded flex justify-between items-center gap-3 border border-neutral-700">
                                    <div className="min-w-0">
                                        <p className="font-bold text-white truncate">{win.title}</p>
                                        <p className="text-xs text-gray-400">{formatDate(win.endTime)}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="text-primary font-mono font-bold">{formatWon(win.finalPrice)}</p>
                                        <p className={`text-xs font-bold ${win.paid ? 'text-green-500' : 'text-gray-500'}`}>
                                            {win.paid ? '입금 확인됨' : '입금 전'}
                                        </p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                    {wins.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-neutral-700 space-y-1">
                            <div className="flex justify-between items-center text-sm text-gray-400">
                                <span>낙찰 합계</span>
                                <span className="font-mono">{formatWon(total)}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-gray-300 font-bold">입금하실 금액</span>
                                <span className="text-xl text-primary font-mono font-bold">{formatWon(unpaid)}</span>
                            </div>
                        </div>
                    )}
                </div>

                <div className="mb-6">
                    <span className={label}>입금 계좌</span>
                    <BankAccount bankAccount={bankAccount} />
                </div>

                <div className="mb-6">
                    <label htmlFor="profile-name" className={label}>이름 변경</label>
                    <form onSubmit={rename} className="flex gap-2">
                        <input
                            id="profile-name"
                            value={name}
                            maxLength={20}
                            onChange={(event) => setName(event.target.value)}
                            className="bg-neutral-900 border border-neutral-700 rounded px-3 py-2 flex-1 min-w-0 text-white"
                        />
                        <button disabled={!name.trim() || name.trim() === user.name} className="bg-primary px-4 rounded text-white font-bold disabled:opacity-40">
                            저장
                        </button>
                    </form>
                </div>

                <button onClick={logout} className="w-full text-sm text-gray-400 hover:text-white py-2 border border-neutral-700 rounded-lg">
                    이 기기에서 나가기
                </button>
            </div>
        </motion.div>
    );
}
