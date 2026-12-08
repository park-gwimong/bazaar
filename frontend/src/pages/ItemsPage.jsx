import React from 'react';
import useMyDonor from '../hooks/useMyDonor';
import ItemCatalog from '../components/landing/ItemCatalog';
import MyItemsSection from '../components/auction/MyItemsSection';
import Icon from '../components/common/Icon';

function MyItems({ onProfile }) {
    const { donor, error, retry } = useMyDonor();
    if (error) return <div className="notice notice-error flex-col"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={retry}>다시 불러오기</button></div>;
    if (donor === undefined) return <div className="empty-state" role="status"><span className="loading-spinner" />기부자 정보를 불러오고 있어요</div>;
    if (!donor) return <div className="panel empty-state px-6"><Icon name="gift" size={36} /><h2 className="font-bold text-lg text-gray-800">기부자로 등록하고 물품을 나눠요</h2><p className="text-sm max-w-md">현재 계정에 기부자 정보를 등록하면 물품을 직접 올릴 수 있어요. 운영진이 이미 기부자로 등록했다면 계정 연결을 요청해주세요.</p><button className="btn btn-primary mt-3" onClick={onProfile}>기부자로도 등록하기</button></div>;
    return <MyItemsSection key={donor.id} donor={donor} />;
}

const tabs = [['all', '/items', '전체 물품'], ['liked', '/items/liked', '좋아요한 물품'], ['mine', '/items/mine', '내 기부 물품']];
const descriptions = {
    all: '기부된 물품을 둘러보고, 나누고 싶은 물품도 직접 등록해보세요.',
    liked: '하트를 누른 물품만 모아서 볼 수 있어요.',
    mine: '내가 기부한 물품을 확인하고, 새로운 물품을 등록하세요.',
};

/** `view`: 'all' | 'liked' | 'mine'. */
export default function ItemsPage({ view = 'all', onProfile, isAdmin = false }) {
    return <main id="main" className="page-container py-10 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-5 mb-7"><div><p className="text-sm font-semibold text-primary mb-2">마음을 나누는 물건</p><h1 className="section-title">기부 물품</h1><p className="section-description">{descriptions[view]}</p></div>{view !== 'mine' && <a href="/items/mine" className="btn btn-primary"><Icon name="gift" size={18} />물품 등록</a>}</div>
        <nav aria-label="기부 물품 메뉴" className="flex flex-wrap gap-2 mb-8 border-b pb-4">{tabs.map(([key, href, label]) => <a key={key} className={`btn ${view === key ? 'btn-soft' : 'btn-secondary'}`} href={href} aria-current={view === key ? 'page' : undefined}>{label}</a>)}</nav>
        {view === 'mine' ? <MyItems onProfile={onProfile} /> : view === 'liked' ? <ItemCatalog liked /> : <ItemCatalog isAdmin={isAdmin} />}
    </main>;
}
