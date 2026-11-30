import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { api } from '../../api';
import { formatNumber } from '../../lib/format';

const TABS = [
    { key: 'buyers', label: '쇼핑왕 🛍️', caption: '낙찰 금액' },
    { key: 'donors', label: '기부왕 🎁', caption: '기부 물품 낙찰액' },
];

const rowStyle = ['bg-gold/10 border-gold/50', 'bg-gray-300/10 border-gray-300/50', 'bg-orange-400/10 border-orange-400/50'];
const badgeStyle = ['bg-gold text-black shadow-lg shadow-gold/50', 'bg-gray-300 text-black', 'bg-orange-400 text-black'];

export default function RankingModal({ user, onClose }) {
    const [ranking, setRanking] = useState(null);
    const [tab, setTab] = useState(TABS[0]);

    useEffect(() => {
        api.getRanking().then(setRanking).catch(() => setRanking({ buyers: [], donors: [] }));
    }, []);

    const rows = ranking ? ranking[tab.key] : [];

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="명예의 전당"
                className="bg-neutral-900 border border-neutral-700 w-full max-w-md rounded-2xl p-6 shadow-2xl relative overflow-hidden"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-gold via-yellow-300 to-gold" />
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-2xl font-bold">🏆 명예의 전당</h2>
                    <button onClick={onClose} aria-label="닫기" className="text-gray-400 hover:text-white p-2">✕</button>
                </div>

                <div className="flex bg-neutral-800 p-1 rounded-xl mb-6">
                    {TABS.map((item) => (
                        <button
                            key={item.key}
                            onClick={() => setTab(item)}
                            className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${
                                tab.key === item.key ? 'bg-gold text-black shadow-lg' : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-2">
                    {!ranking ? (
                        <p className="text-gray-500 text-center py-8">불러오는 중...</p>
                    ) : rows.length === 0 ? (
                        <p className="text-gray-500 text-center py-8">아직 낙찰된 물품이 없습니다.</p>
                    ) : (
                        rows.map((row, index) => {
                            const isMe = tab.key === 'buyers' && row.id === user.id;
                            return (
                                <div
                                    key={`${tab.key}-${row.id ?? row.name}`}
                                    className={`p-3 rounded-xl flex justify-between items-center border ${rowStyle[index] || 'bg-neutral-800 border-neutral-700'}`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-bold text-sm ${badgeStyle[index] || 'bg-neutral-700 text-gray-400'}`}>
                                            {index + 1}
                                        </div>
                                        <p className={`font-bold truncate ${isMe ? 'text-primary' : 'text-white'}`}>
                                            {row.name} {isMe && '(나)'}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="font-mono font-bold text-lg">{formatNumber(row.total)}</p>
                                        <p className="text-[10px] text-gray-500 font-bold">{tab.caption}</p>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </motion.div>
    );
}
