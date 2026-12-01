import React from 'react';
import { api } from '../../api';
import useItemPages from '../../hooks/useItemPages';
import Icon from '../common/Icon';
import ItemCard from './ItemCard';

export default function ItemCatalog({ preview = false }) {
    const { items, loading, error, hasMore, loadMore, retry } = useItemPages(api.getItems, preview ? 3 : 9);
    return <>
        {items.length > 0 && <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-5">{items.map((item) => <ItemCard key={item.id} item={item} />)}</div>}
        {items.length === 0 && !loading && !error && <div className="panel empty-state"><Icon name="gift" size={40} /><p className="font-semibold text-gray-700">아직 준비 중이에요</p><p className="text-sm">기부 물품이 등록되면 여기에 보여드릴게요.</p></div>}
        <div className="min-h-[76px] flex flex-col items-center justify-center gap-3 mt-4" aria-live="polite">
            {loading ? <div className="flex items-center gap-3 text-sm text-gray-500" role="status"><span className="loading-spinner" />물품을 불러오고 있어요</div> : error ? <><p className="field-error" role="alert">물품을 불러오지 못했어요.</p><button onClick={retry} className="btn btn-secondary">다시 불러오기</button></> : preview ? <a href="/items" className="btn btn-secondary px-8">전체 물품 보기<Icon name="arrow-right" size={17} /></a> : hasMore ? <button onClick={loadMore} className="btn btn-secondary px-10">물품 더 보기</button> : items.length > 0 && <p className="text-sm text-gray-500">모든 기부 물품을 둘러봤어요</p>}
        </div>
    </>;
}
