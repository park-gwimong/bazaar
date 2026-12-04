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

export default function ItemsPage({ mine = false, onProfile, isAdmin = false }) {
    return <main id="main" className="page-container py-10 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-5 mb-7"><div><p className="text-sm font-semibold text-primary mb-2">마음을 나누는 물건</p><h1 className="section-title">기부 물품</h1><p className="section-description">{mine ? '내가 기부한 물품을 확인하고, 새로운 물품을 등록하세요.' : '기부된 물품을 둘러보고, 나누고 싶은 물품도 직접 등록해보세요.'}</p></div>{!mine && <a href="/items/mine" className="btn btn-primary"><Icon name="gift" size={18} />물품 등록</a>}</div>
        <nav aria-label="기부 물품 메뉴" className="flex gap-2 mb-8 border-b pb-4"><a className={`btn ${mine ? 'btn-secondary' : 'btn-soft'}`} href="/items" aria-current={!mine ? 'page' : undefined}>전체 물품</a><a className={`btn ${mine ? 'btn-soft' : 'btn-secondary'}`} href="/items/mine" aria-current={mine ? 'page' : undefined}>내 기부 물품</a></nav>
        {mine ? <MyItems onProfile={onProfile} /> : <ItemCatalog isAdmin={isAdmin} />}
    </main>;
}
