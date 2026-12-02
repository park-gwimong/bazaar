import React, { useEffect, useState } from 'react';
import { api, errorMessage } from '../api';
import Icon from '../components/common/Icon';
import HistorySummary from '../components/auction/HistorySummary';
import { socket } from '../lib/socket';

export default function HistoryPage() {
    const [history, setHistory] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        setLoadError('');
        api.getHistory().then((data) => { if (active) setHistory(data.history); }).catch((err) => { if (active) setLoadError(errorMessage(err, '낙찰 내역을 불러오지 못했습니다.')); });
        return () => { active = false; };
    }, [attempt]);
    useEffect(() => {
        const refresh = () => setAttempt((value) => value + 1);
        const visible = () => { if (document.visibilityState === 'visible') refresh(); };
        const closed = (snapshot) => { if (snapshot.event?.type === 'end') refresh(); };
        socket.on('settlement:update', refresh);
        socket.on('connect', refresh);
        socket.on('auction:snapshot', closed);
        document.addEventListener('visibilitychange', visible);
        return () => {
            socket.off('settlement:update', refresh);
            socket.off('connect', refresh);
            socket.off('auction:snapshot', closed);
            document.removeEventListener('visibilitychange', visible);
        };
    }, []);
    return <main id="main" className="page-container py-10 sm:py-12">
        <div className="mb-8"><p className="text-sm font-semibold text-primary mb-2">나의 나눔</p><h1 className="section-title">낙찰 내역</h1><p className="section-description">낙찰받은 물품과 입금할 계좌, 입금 확인 상태를 한눈에 확인하세요.</p></div>
        <HistorySummary history={history} loadError={loadError} onRetry={() => setAttempt((value) => value + 1)} />
        <a href="/auction" className="btn btn-secondary">경매 보러 가기<Icon name="arrow-right" size={17} /></a>
    </main>;
}
