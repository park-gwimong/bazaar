import React, { lazy, Suspense, useEffect } from 'react';
import useVisualViewport from './hooks/useVisualViewport';

// Learning pages never load the live session or Socket.IO connection.
const LiveApp = lazy(() => import('./LiveApp'));
const GuidePage = lazy(() => import('./pages/GuidePage'));
const DemoPage = lazy(() => import('./pages/DemoPage'));
const path = window.location.pathname.replace(/\/+$/, '') || '/';

class PageBoundary extends React.Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (!this.state.failed) return this.props.children;
        return <main className="page-container empty-state min-h-[70dvh]"><h1 className="section-title">화면을 불러오지 못했어요</h1><p className="text-gray-500">연결을 확인한 뒤 다시 불러와주세요.</p><button className="btn btn-primary" onClick={() => window.location.reload()}>다시 불러오기</button><a href="/" className="nav-link">Bazaar 홈으로</a></main>;
    }
}

export default function App() {
    useVisualViewport();
    useEffect(() => {
        document.title = path === '/guide' ? '사용자 가이드 · Bazaar' : path === '/demo' ? '샘플 체험 · Bazaar' : 'Bazaar';
    }, []);
    return <PageBoundary><Suspense fallback={<main className="empty-state min-h-[70dvh]" role="status"><span className="loading-spinner" />화면을 준비하고 있어요</main>}>
        {path === '/guide' ? <GuidePage /> : path === '/demo' ? <DemoPage /> : <LiveApp />}
    </Suspense></PageBoundary>;
}
