
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import io from 'socket.io-client';
import LandingPage from './components/LandingPage';
import AuctionPage from './components/AuctionPage';
import AdminPage from './components/AdminPage';
import AdminLogin from './components/AdminLogin';

// Create Socket instance once
const socket = io('/', { path: '/socket.io' });

function App() {
    const [bazaarStatus, setBazaarStatus] = useState('SCHEDULED');
    const [user, setUser] = useState(null); // { id, name }
    const [view, setView] = useState('LANDING');

    const [loading, setLoading] = useState(true);
    const [totalDonation, setTotalDonation] = useState(0);

    // Initial Fetch
    useEffect(() => {
        fetchState();

        const path = window.location.pathname;
        if (path === '/admin') {
            setView('ADMIN_LOGIN');
        }

        socket.on('state:update', (data) => {
            // If server pushes new general state
            if (data.bazaarStatus) setBazaarStatus(data.bazaarStatus);
            if (data.totalDonation !== undefined) setTotalDonation(data.totalDonation);
        });

        return () => {
            socket.off('state:update');
        };
    }, []);

    const fetchState = async () => {
        try {
            const res = await axios.get('/api/public/state');
            setBazaarStatus(res.data.bazaarStatus);
            if (res.data.currentUser) {
                setUser(res.data.currentUser);
            }
            if (res.data.totalDonation) setTotalDonation(res.data.totalDonation);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    const handleEnter = (userInfo) => {
        setUser(userInfo); // Expect {id, name}
        setView('AUCTION');
    };

    if (loading) return <div className="flex items-center justify-center h-screen bg-black text-white">Loading...</div>;

    // Admin Route
    if (view === 'ADMIN_LOGIN' || view === 'ADMIN_DASHBOARD') {
        return view === 'ADMIN_LOGIN' ?
            <AdminLogin onLogin={() => setView('ADMIN_DASHBOARD')} /> :
            <AdminPage socket={socket} onLogout={() => setView('ADMIN_LOGIN')} totalDonation={totalDonation} />;
    }

    // User Views
    if (user && bazaarStatus !== 'SCHEDULED') {
        return <AuctionPage socket={socket} user={user} bazaarStatus={bazaarStatus} setUser={setUser} totalDonation={totalDonation} />;
    }

    return <LandingPage bazaarStatus={bazaarStatus} onEnter={handleEnter} />;
}

export default App;
