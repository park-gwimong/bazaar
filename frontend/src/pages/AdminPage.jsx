import React, { useState } from 'react';
import { api } from '../api';
import ItemsTab from '../components/admin/ItemsTab';
import SettingsTab from '../components/admin/SettingsTab';
import UsersTab from '../components/admin/UsersTab';
import { formatWon } from '../lib/format';

const TABS = [
    { key: 'ITEMS', label: '물품 · 경매' },
    { key: 'USERS', label: '참가자 · 정산' },
    { key: 'SETTINGS', label: '운영 설정' },
];

const STATUS = {
    SCHEDULED: { label: '시작 전', className: 'bg-green-500 text-white' },
    LIVE: { label: '진행 중', className: 'bg-red-500 text-white' },
    ENDED: { label: '종료', className: 'bg-gray-800 text-white' },
};

export default function AdminPage({ state, refresh }) {
    const [activeTab, setActiveTab] = useState('ITEMS');
    const status = STATUS[state.bazaarStatus] || STATUS.SCHEDULED;

    const logout = async () => {
        await api.admin.logout().catch(() => {});
        refresh();
    };

    return (
        <div className="min-h-screen bg-gray-100 text-gray-900 font-sans flex flex-col">
            <header className="bg-white shadow px-4 py-3 flex justify-between items-center gap-3 z-10 sticky top-0">
                <h1 className="text-lg font-bold text-gray-800 truncate">{state.eventTitle} 관리</h1>
                <div className="flex gap-3 items-center shrink-0">
                    <div className="hidden sm:block bg-gray-100 px-3 py-1 rounded text-sm">
                        <span className="text-gray-500 text-xs font-bold mr-2">누적 기부금</span>
                        <span className="font-mono font-bold">{formatWon(state.totalDonation)}</span>
                    </div>
                    <span className={`px-2 py-1 rounded text-xs font-bold ${status.className}`}>{status.label}</span>
                    <button onClick={logout} className="text-sm text-red-500 hover:underline">로그아웃</button>
                </div>
            </header>

            <nav className="bg-white border-b flex" aria-label="관리 메뉴">
                {TABS.map((tab) => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        aria-current={activeTab === tab.key ? 'page' : undefined}
                        className={`flex-1 md:flex-none md:px-8 py-3 font-bold text-sm ${
                            activeTab === tab.key ? 'border-b-2 border-black' : 'text-gray-500 hover:text-gray-800'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <main className="flex-1 p-4 md:p-8">
                {activeTab === 'ITEMS' && <ItemsTab state={state} />}
                {activeTab === 'USERS' && <UsersTab state={state} />}
                {activeTab === 'SETTINGS' && <SettingsTab state={state} />}
            </main>
        </div>
    );
}
