import React from 'react';
import { formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import Centered from './Centered';

export default function WaitingView({ standbyItem }) {
    return (
        <Centered>
            <span className="w-16 h-16 rounded-3xl bg-primary/10 text-primary flex items-center justify-center mb-6"><Icon name="clock" size={30} /></span>
            <span className="badge badge-blue mb-3">잠시 쉬어가는 시간</span>
            <h1 className="section-title">다음 경매를 준비하고 있어요</h1>
            <p className="section-description mb-8">준비가 끝나면 자동으로 경매가 시작됩니다.</p>
            {standbyItem && (
                <article className="panel max-w-sm w-full overflow-hidden text-left">
                    {standbyItem.imageUrl && <img src={standbyItem.imageUrl} alt={standbyItem.title} className="w-full h-48 object-cover" />}
                    <div className="p-6">
                        <span className="badge badge-blue mb-3">다음 순서</span>
                        <h2 className="text-2xl font-bold break-words">{standbyItem.title}</h2>
                        <p className="text-sm text-gray-500 mt-2">{standbyItem.category || '기부 물품'} · {standbyItem.provider} 님의 나눔</p>
                        {standbyItem.description && <p className="text-gray-600 text-sm mt-3 line-clamp-3">{standbyItem.description}</p>}
                        <a href={`/items/${standbyItem.id}`} className="inline-flex items-center gap-1.5 min-h-[44px] mt-2 text-sm font-semibold text-primary">{standbyItem.images?.length > 1 ? `사진 ${standbyItem.images.length}장과 자세한 정보 보기` : '물품 자세히 보기'}<Icon name="arrow-right" size={16} /></a>
                        <div className="border-t border-gray-100 mt-5 pt-4 flex justify-between gap-3"><span className="text-sm text-gray-500">시작가</span><span className="text-primary font-bold font-mono">{formatWon(standbyItem.startPrice)}</span></div>
                    </div>
                </article>
            )}
        </Centered>
    );
}
