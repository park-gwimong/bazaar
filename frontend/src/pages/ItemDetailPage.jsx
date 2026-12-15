import React, { useEffect } from 'react';
import { errorMessage } from '../api';
import useItem from '../hooks/useItem';
import useItemLike from '../hooks/useItemLike';
import { formatWon } from '../lib/format';
import Icon from '../components/common/Icon';
import ItemGallery from '../components/common/ItemGallery';
import { LikeButton, Likers, statusLabel } from '../components/landing/ItemCard';

const statusBadge = { NONE: 'badge-blue', STANDBY: 'badge-blue', RUNNING: 'badge-green', CLOSED: '' };

/** Returns to the list the visitor came from (keeping its tab), or opens the full list. */
function BackLink() {
    const back = (event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (window.history.length > 1 && document.referrer.startsWith(`${window.location.origin}/items`)) {
            event.preventDefault();
            window.history.back();
        }
    };
    return <a href="/items" onClick={back} className="nav-link inline-flex items-center gap-1.5 -ml-3"><Icon name="arrow-left" size={18} />기부 물품</a>;
}

function AuctionStatus({ status }) {
    if (status === 'RUNNING') {
        return <div className="notice notice-success flex-wrap items-center justify-between">
            <p className="flex items-center gap-2"><span className="live-dot" aria-hidden="true" />지금 이 물품의 경매가 진행 중이에요.</p>
            <a href="/auction" className="btn btn-primary">경매 참여하기<Icon name="arrow-right" size={17} /></a>
        </div>;
    }
    const message = {
        STANDBY: '다음 순서로 경매를 준비하고 있어요. 곧 경매 화면에서 만날 수 있어요.',
        CLOSED: '경매가 끝난 물품이에요. 나눔에 함께해 주셔서 고마워요.',
    }[status] || '아직 경매 순서가 정해지지 않았어요. 운영진이 순서를 정해 경매를 진행해요.';
    return <p className="notice"><Icon name={status === 'CLOSED' ? 'check' : 'clock'} size={18} className="shrink-0 mt-0.5" />{message}</p>;
}

export default function ItemDetailPage({ id, eventTitle }) {
    const { item, error, retry, updateItem } = useItem(id);
    const toggleLike = useItemLike(updateItem);
    useEffect(() => {
        if (item?.title && eventTitle) document.title = `${item.title} · ${eventTitle} · Bazaar`;
    }, [item?.title, eventTitle]);

    if (!item) {
        const missing = error?.response?.status === 404;
        return <main id="main" className="page-container py-8 sm:py-12">
            <BackLink />
            {error ? <div className="panel empty-state px-6 mt-4">
                <Icon name="gift" size={36} />
                <h1 className="section-title">{missing ? '물품을 찾을 수 없어요' : '물품을 불러오지 못했어요'}</h1>
                <p className="text-sm">{missing ? '삭제되었거나 주소가 잘못된 물품이에요.' : errorMessage(error)}</p>
                {missing ? <a href="/items" className="btn btn-primary mt-2">전체 물품 보기</a> : <button type="button" onClick={retry} className="btn btn-secondary mt-2">다시 불러오기</button>}
            </div> : <div className="empty-state min-h-[50dvh]" role="status"><span className="loading-spinner" />물품을 불러오고 있어요</div>}
        </main>;
    }

    return <main id="main" className="page-container py-8 sm:py-12">
        <BackLink />
        <div className="item-detail mt-4">
            <ItemGallery images={item.images} title={item.title} />
            <section aria-labelledby="item-title" className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="badge">{item.category || '기부 물품'}</span>
                    <span className={`badge ${statusBadge[item.status] ?? 'badge-blue'}`}>{statusLabel[item.status] || '등록 완료'}</span>
                </div>
                <h1 id="item-title" className="section-title break-words">{item.title}</h1>
                <p className="text-gray-500 mt-2 break-words"><span className="text-gray-700 font-medium">{item.provider}</span> 님의 나눔</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-4">
                    <LikeButton item={item} onLike={toggleLike} className="" />
                    <Likers item={item} className="" />
                </div>
                <div className="price-panel mt-6">
                    <p className="text-sm text-gray-600">시작가</p>
                    <p className="text-3xl font-bold text-primary font-mono mt-1">{formatWon(item.startPrice)}</p>
                </div>
                <AuctionStatus status={item.status} />
                <h2 className="text-lg font-bold mt-8 mb-2">물품 설명</h2>
                {item.description
                    ? <p className="text-gray-600 leading-relaxed whitespace-pre-line break-words">{item.description}</p>
                    : <p className="text-sm text-gray-500">기부자가 남긴 설명이 없어요.</p>}
            </section>
        </div>
    </main>;
}
