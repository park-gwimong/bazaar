import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { formatWon } from '../../lib/format';
import { Modal } from '../common/Modal';
import Icon from '../common/Icon';

const TABS = [
    { key: 'buyers', label: '쇼핑왕', caption: '낙찰 금액' },
    { key: 'donors', label: '기부왕', caption: '기부 물품 낙찰액' },
];

export default function RankingModal({ user, onClose }) {
    const [ranking, setRanking] = useState(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [tab, setTab] = useState(TABS[0]);
    useEffect(() => {
        let active = true;
        setFailed(false);
        api.getRanking().then((data) => { if (active) setRanking(data); }).catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [attempt]);
    const rows = ranking ? ranking[tab.key] : [];
    return (
        <Modal title="명예의 전당" onClose={onClose}>
            <p className="text-gray-500 text-sm -mt-3 mb-6">나눔을 빛내주신 분들을 소개해요.</p>
            <div className="flex bg-gray-100 p-1 rounded-xl mb-6 gap-1" aria-label="순위 종류">{TABS.map((item) => <button key={item.key} onClick={() => setTab(item)} aria-pressed={tab.key === item.key} className={`flex-1 min-h-[44px] rounded-lg text-sm font-semibold ${tab.key === item.key ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:bg-gray-200'}`}>{item.label}</button>)}</div>
            <div className="max-h-[50dvh] overflow-y-auto">
                {failed ? <div className="empty-state py-8"><p role="alert">순위를 불러오지 못했어요.</p><button onClick={() => setAttempt(attempt + 1)} className="btn btn-secondary">다시 불러오기</button></div> : !ranking ? <div className="empty-state" role="status"><span className="loading-spinner" /><p className="text-sm">순위를 불러오고 있어요</p></div> : rows.length === 0 ? <div className="empty-state"><Icon name="trophy" size={36} /><p className="text-sm">첫 낙찰이 나오면 순위가 표시돼요.</p></div> : <ol>{rows.map((row, index) => {
                    const isMe = tab.key === 'buyers' && row.id === user.id;
                    return <li key={`${tab.key}-${row.id ?? row.name}`} className="bid-row"><div className="flex items-center gap-3 min-w-0"><span className={`avatar ${index === 0 ? 'bg-primary text-white' : ''}`}>{index + 1}</span><p className={`font-semibold truncate ${isMe ? 'text-primary' : ''}`}>{row.name}{isMe && <span className="text-xs ml-1">나</span>}</p></div><div className="text-right shrink-0"><p className="font-mono font-bold">{formatWon(row.total)}</p><p className="text-xs text-gray-500">{tab.caption}</p></div></li>;
                })}</ol>}
            </div>
        </Modal>
    );
}
