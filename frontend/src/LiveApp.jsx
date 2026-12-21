import React, { useEffect } from 'react';
import useBazaarState from './hooks/useBazaarState';
import ParticipantPage from './pages/ParticipantPage';
import AdminPage from './pages/AdminPage';
import AdminLoginPage from './pages/AdminLoginPage';

const path = window.location.pathname.replace(/\/+$/, '') || '/';
const isAdminRoute = path.startsWith('/admin');
const pageNames = { '/': '홈', '/items': '기부 물품', '/items/liked': '좋아요한 물품', '/items/mine': '내 기부 물품', '/history': '낙찰 내역', '/settlement': '정산하기', '/auction': '경매' };

export default function LiveApp() {
    const { state, lastEvent, failed, refresh, setUser } = useBazaarState();

    useEffect(() => {
        // The item detail page replaces its placeholder name with the item title once loaded.
        if (state?.eventTitle) document.title = `${isAdminRoute ? '운영자' : pageNames[path] || (/^\/items\/\d+$/.test(path) ? '물품 상세' : '페이지 없음')} · ${state.eventTitle} · Bazaar`;
    }, [state?.eventTitle]);

    if (!state) {
        return (
            <main className="flex flex-col items-center justify-center gap-4 min-h-[100dvh] p-6 text-center">
                {failed ? (
                    <>
                        <h1 className="text-xl font-bold">연결을 잠시 확인해주세요</h1>
                        <p className="text-gray-500">서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.</p>
                        <button onClick={refresh} className="btn btn-primary">
                            다시 시도
                        </button>
                    </>
                ) : (
                    <div role="status" className="flex items-center gap-3 text-gray-500"><span className="loading-spinner" />바자회를 준비하고 있어요</div>
                )}
            </main>
        );
    }

    if (isAdminRoute) {
        return state.isAdmin ? <AdminPage state={state} refresh={refresh} /> : <AdminLoginPage onLogin={refresh} />;
    }

    return <ParticipantPage path={path} state={state} lastEvent={lastEvent} refresh={refresh} setUser={setUser} />;
}
