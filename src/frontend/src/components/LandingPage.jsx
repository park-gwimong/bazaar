
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { motion } from 'framer-motion';

export default function LandingPage({ bazaarStatus, onEnter }) {
    const [startTime, setStartTime] = useState(null);
    const [timeLeft, setTimeLeft] = useState('');
    const [name, setName] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        axios.get('/api/public/state').then(res => {
            setStartTime(new Date(res.data.startTime));
        });
    }, []);

    useEffect(() => {
        if (!startTime) return;
        const interval = setInterval(() => {
            const now = new Date();
            const diff = startTime - now;
            if (diff <= 0) {
                setTimeLeft('OPEN');
            } else {
                const h = Math.floor(diff / (1000 * 60 * 60));
                const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const s = Math.floor((diff % (1000 * 60)) / 1000);
                setTimeLeft(`${h}h ${m}m ${s}s`);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [startTime]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        try {
            const res = await axios.post('/api/public/enter', { name });
            // Logic change: pass user object
            onEnter(res.data.user);
        } catch (err) {
            setError(err.response?.data?.error || 'Error entering bazaar');
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-neutral-900 via-neutral-800 to-black text-white flex flex-col items-center justify-center p-4">
            <motion.h1
                initial={{ opacity: 0, y: -50 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-4xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-orange-500 mb-8 text-center"
            >
                2025 Charity Bazaar
            </motion.h1>

            <div className="bg-neutral-800/50 backdrop-blur-md p-8 rounded-2xl border border-neutral-700 shadow-xl w-full max-w-md text-center">
                <p className="text-gray-400 mb-6">ALL PROCEEDS DONATED TO SAVE THE CHILDREN</p>

                {bazaarStatus === 'SCHEDULED' && (
                    <div className="mb-8">
                        <p className="text-sm text-gray-500 uppercase tracking-widest mb-2">Starts In</p>
                        <div className="text-5xl font-mono font-bold text-white tracking-tighter">
                            {timeLeft}
                        </div>
                    </div>
                )}

                {bazaarStatus === 'LIVE' ? (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <input
                                type="text"
                                placeholder="Enter your name"
                                className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-primary transition"
                                value={name}
                                onChange={e => setName(e.target.value)}
                            />
                        </div>
                        {error && <p className="text-red-500 text-sm">{error}</p>}
                        <button
                            type="submit"
                            className="w-full bg-primary hover:bg-red-600 text-white font-bold py-3 rounded-lg shadow-lg hover:shadow-red-500/20 transition-all transform hover:scale-105"
                        >
                            Enter Bazaar
                        </button>
                    </form>
                ) : bazaarStatus === 'ENDED' ? (
                    <p className="text-2xl font-bold text-gray-300">The Bazaar has ended. Thank you!</p>
                ) : (
                    <p className="text-gray-400">Please wait for the event to start.</p>
                )}
            </div>
        </div>
    );
}
