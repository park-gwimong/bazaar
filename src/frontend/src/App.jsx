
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
    const [user, setUser] = useState(null); // { name: '...' }
    const [view, setView] = useState('LANDING'); // LANDING, AUCTION, ADMIN_LOGIN, ADMIN_DASHBOARD
    const [loading, setLoading] = useState(true);

    // Initial Fetch
    useEffect(() => {
        fetchState();

        // Check path for basic routing (Admin vs User)
        const path = window.location.pathname;
        if (path === '/admin') {
            setView('ADMIN_LOGIN'); // Verify session later
        }

        socket.on('state:update', (data) => {
            // If server pushes new general state
            if (data.bazaarStatus) setBazaarStatus(data.bazaarStatus);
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
                setUser({ name: res.data.currentUser });
            }
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    const handleEnter = (userName) => {
        setUser({ name: userName });
        setView('AUCTION');
    };

    // Determine View based on State
    // If user is just visiting root:
    // SCHEDULED -> Landing
    // LIVE -> Landing (with 'Enter' button) -> Auction
    // ENDED -> Auction (Results)

    if (loading) return <div className="flex items-center justify-center h-screen">Loading...</div>;

    // Simple Router
    if (view === 'ADMIN_LOGIN' || view === 'ADMIN_DASHBOARD') {
        return view === 'ADMIN_LOGIN' ?
            <AdminLogin onLogin={() => setView('ADMIN_DASHBOARD')} /> :
            <AdminPage socket={socket} onLogout={() => setView('ADMIN_LOGIN')} />;
    }

    // User Views
    if (user) {
        // Logged in user always sees Auction view (Live or Ended)
        return <AuctionPage socket={socket} user={user} bazaarStatus={bazaarStatus} />;
    }

    return <LandingPage bazaarStatus={bazaarStatus} onEnter={handleEnter} />;
}

export default App;
