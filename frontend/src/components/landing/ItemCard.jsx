import React, { useState } from 'react';
import { formatWon } from '../../lib/format';
import Icon from '../common/Icon';
import LikersModal from './LikersModal';

export const statusLabel = { NONE: '등록 완료', STANDBY: '다음 순서', RUNNING: '경매 중', CLOSED: '경매 종료' };

/** The public page of one item. */
export const itemHref = (item) => `/items/${item.id}`;

/** Heart emoji with the like count: a toggle when `onLike` is given, otherwise a read-only count. */
export function LikeButton({ item, onLike, className = 'absolute top-4 right-4' }) {
    const count = item.likeCount || 0;
    const emoji = <span aria-hidden="true">{item.liked ? '❤️' : '🤍'}</span>;
    if (!onLike) {
        return count > 0 ? <span className={`like-button ${className}`} aria-label={`좋아요 ${count}개`}>{emoji}<span className="font-mono">{count}</span></span> : null;
    }
    return <button type="button" className={`like-button ${className} ${item.liked ? 'is-liked' : ''}`} onClick={() => onLike(item)} aria-pressed={!!item.liked} aria-label={`${item.title} 좋아요${item.liked ? ' 취소' : ''}, 현재 ${count}개`}>
        {emoji}<span className="font-mono">{count}</span>
    </button>;
}

/** SNS-style summary: overlapping initials, then "회원님, 밥님 외 2명이 좋아합니다". Opens the full list. */
export function Likers({ item, className = 'mt-3' }) {
    const [open, setOpen] = useState(false);
    const count = item.likeCount || 0;
    if (count === 0) return null;
    // The server leaves the viewer out of likerNames; `liked` says whether to add them as "회원님".
    const names = item.likerNames || [];
    const faces = [...(item.liked ? ['나'] : []), ...names.map((name) => Array.from(name)[0])].slice(0, 3);
    const lead = [...(item.liked ? ['회원님'] : []), ...names.slice(0, 1).map((name) => `${name}님`)];
    const others = Math.max(0, count - lead.length);
    const sentence = lead.length ? `${lead.join(', ')}${others > 0 ? ` 외 ${others}명이` : '이'} 좋아합니다` : `${count}명이 좋아합니다`;
    return <>
        <button type="button" className={`likers-summary ${className}`} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${sentence}. 좋아요한 사람 모두 보기`}>
            {faces.length > 0 && <span className="avatar-stack" aria-hidden="true">{faces.map((face, index) => <span key={index} className={`avatar-mini ${item.liked && index === 0 ? 'is-me' : ''}`}>{face}</span>)}</span>}
            <span className="min-w-0 break-words">
                {lead.length ? <><b>{lead.join(', ')}</b>{others > 0 ? <> 외 <b>{others}명</b>이</> : '이'} 좋아합니다</> : <><b>{count}명</b>이 좋아합니다</>}
            </span>
        </button>
        {open && <LikersModal item={item} onClose={() => setOpen(false)} />}
    </>;
}

/** `link`: false for sample items, which have no detail page. */
export default function ItemCard({ item, showStatus = false, actions = null, onLike = null, link = true }) {
    const [failedImage, setFailedImage] = useState(null);
    const href = link ? itemHref(item) : null;
    const photoCount = item.images?.length || 0;
    const media = item.imageUrl && failedImage !== item.imageUrl ? <img src={item.imageUrl} alt={item.title} loading="lazy" onError={() => setFailedImage(item.imageUrl)} /> : <div className="item-placeholder"><Icon name="gift" /></div>;
    const summary = (spacing) => <div className={`flex items-end justify-between gap-3 ${spacing} border-t border-gray-100`}>
        <p className="text-sm text-gray-500 min-w-0 break-words"><span className="text-gray-700 font-medium">{item.provider}</span> 님의 나눔</p>
        <div className="text-right shrink-0"><p className="text-xs text-gray-500 mb-0.5">시작가</p><p className="font-bold text-primary font-mono">{formatWon(item.startPrice)}</p></div>
    </div>;
    return (
        <article className="item-card">
            <div className="item-media">
                {/* The title link is the one announced; the photo repeats it for pointer users. */}
                {href ? <a href={href} tabIndex={-1} aria-hidden="true" className="block h-full">{media}</a> : media}
                <span className="badge absolute top-4 left-4 bg-white">{item.category || '기부 물품'}</span>
                <LikeButton item={item} onLike={onLike} />
                {photoCount > 1 && <span className="badge absolute bottom-4 right-4 bg-white" aria-label={`사진 ${photoCount}장`}><Icon name="image" size={14} />{photoCount}</span>}
            </div>
            <div className="p-5">
                {showStatus && <span className={`badge mb-3 ${item.status === 'RUNNING' ? 'badge-green' : 'badge-blue'}`}>{statusLabel[item.status] || '등록 완료'}</span>}
                <h3 className="font-bold text-lg leading-snug break-words">{href ? <a href={href} className="item-title-link">{item.title}</a> : item.title}</h3>
                {item.description && <p className="text-sm text-gray-500 mt-2 line-clamp-2">{item.description}</p>}
                <Likers item={item} />
                {actions ? <div>{summary('pt-4')}<div className="flex flex-wrap gap-2 mt-4">{actions}</div></div> : summary('mt-5 pt-4')}
            </div>
        </article>
    );
}
