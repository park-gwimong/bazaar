import React, { useEffect } from 'react';
import useBazaarState from './hooks/useBazaarState';
import LandingPage from './pages/LandingPage';
import AuctionPage from './pages/AuctionPage';
import AdminPage from './pages/AdminPage';
import AdminLoginPage from './pages/AdminLoginPage';

const isAdminRoute = window.location.pathname.startsWith('/admin');

export default function App() {
    const { state, lastEvent, failed, refresh, setUser } = useBazaarState();

    useEffect(() => {
        if (state?.eventTitle) document.title = state.eventTitle;
    }, [state?.eventTitle]);

    if (!state) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 h-screen bg-black text-white">
                {failed ? (
                    <>
                        <p className="text-gray-300">서버에 연결할 수 없습니다.</p>
                        <button onClick={refresh} className="bg-primary px-5 py-2 rounded-lg font-bold">
                            다시 시도
                        </button>
                    </>
                ) : (
                    <p className="text-gray-400 animate-pulse">불러오는 중...</p>
                )}
            </div>
        );
    }

    if (isAdminRoute) {
        return state.isAdmin ? <AdminPage state={state} refresh={refresh} /> : <AdminLoginPage onLogin={refresh} />;
    }

    if (state.currentUser && state.bazaarStatus !== 'SCHEDULED') {
        return <AuctionPage state={state} lastEvent={lastEvent} refresh={refresh} setUser={setUser} />;
    }

    return <LandingPage state={state} onEntered={setUser} />;
}
