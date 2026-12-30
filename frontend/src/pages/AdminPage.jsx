import React, { useState } from 'react';
import { api, errorMessage } from '../api';
import ItemsTab from '../components/admin/ItemsTab';
import SettingsTab from '../components/admin/SettingsTab';
import UsersTab from '../components/admin/UsersTab';
import BeneficiaryTab from '../components/admin/BeneficiaryTab';
import DonorsTab from '../components/admin/DonorsTab';
import Icon from '../components/common/Icon';
import { useToast } from '../components/common/Toast';
import { formatWon } from '../lib/format';

const TABS = [
    { key: 'ITEMS', label: '물품 · 경매', title: '나눔을 준비하고, 경매를 진행해요', description: '기부 물품을 등록하고 다음 경매를 준비하세요.' },
    { key: 'DONORS', label: '기부자', title: '나눔을 시작한 분들을 기억해요', description: '기부자마다 기부 방식을 정하고, 자체 기부 계좌를 등록하세요.' },
    { key: 'USERS', label: '참가자 · 정산', title: '모인 마음을 한눈에 확인해요', description: '참가자의 낙찰 내역과 입금 현황을 관리하세요.' },
    { key: 'BENEFICIARY', label: '기부처', title: '기부처에 전할 마음을 모아봐요', description: '바자회 지정 기부처의 낙찰·입금 내역을 확인하세요.' },
    { key: 'SETTINGS', label: '운영 설정', title: '우리 바자회를 준비해요', description: '행사 정보와 지정 기부처, 경매 규칙을 설정하세요.' },
];
const STATUS = {
    SCHEDULED: { label: '시작 전', className: 'badge-blue' },
    LIVE: { label: '진행 중', className: 'badge-green' },
    ENDED: { label: '종료', className: '' },
};

export default function AdminPage({ state, refresh }) {
    const [activeTab, setActiveTab] = useState('ITEMS');
    const [loggingOut, setLoggingOut] = useState(false);
    const status = STATUS[state.bazaarStatus] || STATUS.SCHEDULED;
    const tab = TABS.find((item) => item.key === activeTab);
    const toast = useToast();
    const logout = async () => {
        if (loggingOut) return;
        setLoggingOut(true);
        try { await api.admin.logout(); await refresh(); } catch (err) { toast.error(errorMessage(err)); } finally { setLoggingOut(false); }
    };
    return (
        <div className="min-h-screen">
            <a href="#admin-main" className="skip-link">관리 화면으로 바로가기</a>
            <header className="site-header">
                <div className="header-inner">
                    <a href="/" className="brand" aria-label="Bazaar 홈"><span className="brand-mark"><Icon name="heart" size={19} /></span>Bazaar <span className="text-sm text-gray-500 font-medium hidden sm:inline">운영 공간</span></a>
                    <div className="flex items-center gap-2"><span className={`badge ${status.className}`}>{status.label}</span><button onClick={logout} disabled={loggingOut} className="btn btn-ghost px-3">{loggingOut ? '확인 중...' : '로그아웃'}</button></div>
                </div>
                <nav className="page-container admin-tabs" aria-label="관리 메뉴">{TABS.map((item) => <button key={item.key} onClick={() => setActiveTab(item.key)} aria-current={activeTab === item.key ? 'page' : undefined} className="admin-tab">{item.label}</button>)}</nav>
            </header>
            <main id="admin-main" className="page-container admin-content">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-5 mb-8">
                    <div><p className="text-sm text-gray-500 mb-1">{state.eventTitle}</p><h1 className="section-title">{tab.title}</h1><p className="section-description">{tab.description}</p></div>
                    <div className="shrink-0"><p className="text-xs text-gray-500">함께 모은 기부금</p><p className="text-2xl font-bold font-mono text-primary">{formatWon(state.totalDonation)}</p></div>
                </div>
                {activeTab === 'ITEMS' && <ItemsTab state={state} />}
                {activeTab === 'DONORS' && <DonorsTab />}
                {activeTab === 'USERS' && <UsersTab state={state} />}
                {activeTab === 'BENEFICIARY' && <BeneficiaryTab state={state} />}
                {activeTab === 'SETTINGS' && <SettingsTab state={state} />}
            </main>
        </div>
    );
}
