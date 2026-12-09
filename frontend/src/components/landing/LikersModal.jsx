import React, { useEffect, useState } from 'react';
import { api } from '../../api';
import { Modal } from '../common/Modal';
import Icon from '../common/Icon';

/** "좋아요" sheet, like an SNS likes list: everyone who liked the item, most recent first. */
export default function LikersModal({ item, onClose }) {
    const [result, setResult] = useState(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        setFailed(false);
        api.getItemLikers(item.id).then((data) => { if (active) setResult(data); }).catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [item.id, attempt]);
    const hidden = result ? result.total - result.likers.length : 0;
    return (
        <Modal title="좋아요" onClose={onClose}>
            <p className="text-gray-500 text-sm -mt-3 mb-4 break-words">{item.title}</p>
            <div className="max-h-[50dvh] overflow-y-auto">
                {failed ? <div className="empty-state py-8"><p role="alert">좋아요한 사람을 불러오지 못했어요.</p><button onClick={() => setAttempt(attempt + 1)} className="btn btn-secondary">다시 불러오기</button></div>
                    : !result ? <div className="empty-state" role="status"><span className="loading-spinner" /><p className="text-sm">좋아요한 사람을 불러오고 있어요</p></div>
                    : result.likers.length === 0 ? <div className="empty-state"><Icon name="gift" size={36} /><p className="text-sm">아직 좋아요가 없어요. 첫 번째로 눌러보세요!</p></div>
                    : <ul aria-label={`좋아요 ${result.total}명`}>{result.likers.map((liker, index) => <li key={`${liker.name}-${index}`} className="bid-row">
                        <div className="flex items-center gap-3 min-w-0"><span className={`avatar ${liker.me ? 'bg-primary text-white' : ''}`} aria-hidden="true">{Array.from(liker.name)[0]}</span><p className={`font-semibold truncate ${liker.me ? 'text-primary' : ''}`}>{liker.name}{liker.me && <span className="text-xs ml-1">나</span>}</p></div>
                        <span aria-hidden="true">❤️</span>
                    </li>)}</ul>}
                {hidden > 0 && <p className="text-sm text-gray-500 text-center mt-4">외 {hidden}명</p>}
            </div>
        </Modal>
    );
}
