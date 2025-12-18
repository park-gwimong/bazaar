
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';

export default function AuctionPage({ socket, user, bazaarStatus }) {
    const [activeAuction, setActiveAuction] = useState(null);
    const [bidAmount, setBidAmount] = useState('');
    const [bids, setBids] = useState([]);
    const [error, setError] = useState('');
    const [lastBidder, setLastBidder] = useState(null);

    useEffect(() => {
        // Initial fetch handled by socket updates mostly, but let's fetch current state once to be sure?
        // Parent keeps bazaarState. Check specific auction state.
        // Actually, App.jsx fetches `api/public/state` which returns `activeAuction`. 
        // BUT we need to refresh it here or listen to socket. 
        // Let's rely on socket 'auction:start', 'auction:end', 'bid:update'.

        // Also, on mount, we should fetch current active auction details specifically if not passed from parent.
        // For simplicity, let's just listen to socket events and maybe do a quick fetch.
        fetch('/api/public/state')
            .then(r => r.json())
            .then(data => {
                if (data.activeAuction) {
                    setActiveAuction(data.activeAuction.item);
                    setBids(data.activeAuction.bids || []);
                    if (data.activeAuction.highestBid) {
                        setLastBidder(data.activeAuction.highestBid.user_name);
                    }
                }
            });

        socket.on('auction:start', ({ item }) => {
            setActiveAuction(item);
            setBids([]);
            setLastBidder(null);
            setError('');
        });

        socket.on('auction:end', ({ item, winner }) => {
            // Show winner result
            setActiveAuction(prev => ({ ...prev, status: 'CLOSED', winner }));
            if (winner && winner.user_name === user.name) {
                confetti({
                    particleCount: 150,
                    spread: 70,
                    origin: { y: 0.6 }
                });
            }
        });

        socket.on('bid:update', (newBid) => {
            // newBid: { itemId, amount, userName }
            setBids(prev => [newBid, ...prev]);
            setLastBidder(newBid.userName);
        });

        return () => {
            socket.off('auction:start');
            socket.off('auction:end');
            socket.off('bid:update');
        };
    }, [socket, user]);

    const placeBid = (e) => {
        e.preventDefault();
        if (!bidAmount || !activeAuction) return;

        // Client-side validation
        const currentMax = bids.length > 0 ? bids[0].amount : activeAuction.start_price;
        if (parseInt(bidAmount) <= currentMax) {
            setError(`Bid must be higher than ${currentMax.toLocaleString()}`);
            return;
        }

        socket.emit('bid', {
            itemId: activeAuction.id,
            amount: parseInt(bidAmount),
            userName: user.name
        });
        setBidAmount('');
        setError('');
    };

    // --- RENDER ---

    if (bazaarStatus === 'ENDED') {
        return (
            <div className="h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center">
                <h1 className="text-4xl font-bold mb-4">Bazaar Ended</h1>
                <p className="text-gray-400">Thank you for participating!</p>
            </div>
        );
    }

    if (!activeAuction || activeAuction.status === 'CLOSED') {
        // If closed, show winner if exists, else waiting
        if (activeAuction?.winner) {
            return (
                <div className="h-screen bg-gradient-to-br from-purple-900 to-black text-white flex flex-col items-center justify-center p-6 text-center">
                    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                        <h1 className="text-3xl font-bold text-gold mb-2">SOLD!</h1>
                        <h2 className="text-5xl font-extrabold mb-6 animate-pulse">{activeAuction.title}</h2>
                        <div className="bg-white/10 p-8 rounded-xl backdrop-blur-lg">
                            <p className="text-gray-300 text-sm uppercase">Winner</p>
                            <p className="text-3xl font-bold text-primary mb-4">{activeAuction.winner.user_name}</p>
                            <p className="text-gray-300 text-sm uppercase">Amount</p>
                            <p className="text-4xl font-mono">{activeAuction.winner.amount.toLocaleString()} KRW</p>
                        </div>
                        <p className="mt-8 text-gray-500 animate-bounce">Waiting for next item...</p>
                    </motion.div>
                </div>
            )
        }

        return (
            <div className="h-screen bg-black text-white flex flex-col items-center justify-center p-6 text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary mb-4"></div>
                <p className="text-xl">Waiting for the next auction to start...</p>
            </div>
        );
    }

    // Active Auction View
    const currentPrice = bids.length > 0 ? bids[0].amount : activeAuction.start_price;

    return (
        <div className="min-h-screen bg-neutral-900 text-white flex flex-col md:flex-row">
            {/* LEFT: Item Info */}
            <div className="flex-1 p-6 md:p-12 flex flex-col justify-center items-center md:items-start border-b md:border-b-0 md:border-r border-neutral-800">
                <span className="bg-red-500/20 text-red-500 px-3 py-1 rounded-full text-xs font-bold tracking-wider mb-4 animate-pulse">
                    ● LIVE AUCTION
                </span>
                <h1 className="text-4xl md:text-6xl font-bold mb-2 text-center md:text-left">{activeAuction.title}</h1>
                <p className="text-gray-400 mb-8">Provided by {activeAuction.provider}</p>

                <div className="bg-neutral-800 p-6 rounded-2xl w-full max-w-sm mb-8">
                    <p className="text-gray-500 text-sm mb-1">Current Highest Bid</p>
                    <div className="text-5xl font-mono font-bold text-white mb-2">
                        {currentPrice.toLocaleString()} <span className="text-lg text-gray-500">KRW</span>
                    </div>
                    {lastBidder && <p className="text-primary font-medium">Held by {lastBidder}</p>}
                </div>

                <form onSubmit={placeBid} className="w-full max-w-sm space-y-3">
                    <div className="flex gap-2">
                        <input
                            type="number"
                            placeholder="Enter amount..."
                            className="flex-1 bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-3 text-white focus:border-primary focus:outline-none text-lg font-mono"
                            value={bidAmount}
                            onChange={e => setBidAmount(e.target.value)}
                        />
                        <button
                            type="submit"
                            className="bg-primary hover:bg-red-600 text-white font-bold px-6 py-3 rounded-lg transition-transform transform active:scale-95"
                        >
                            BID
                        </button>
                    </div>
                    {error && <p className="text-red-500 text-sm font-medium">{error}</p>}
                    <div className="flex justify-between text-xs text-gray-500">
                        <span>Start Price: {activeAuction.start_price.toLocaleString()}</span>
                        <span>Min Bid: {(currentPrice + 1).toLocaleString()}</span>
                    </div>
                </form>
            </div>

            {/* RIGHT: Live Feed */}
            <div className="flex-1 md:max-w-md bg-neutral-950 p-6 overflow-hidden flex flex-col">
                <h3 className="text-gray-400 font-bold uppercase tracking-widest text-sm mb-4">Live Bids</h3>
                <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-hide">
                    <AnimatePresence>
                        {bids.map((bid, i) => (
                            <motion.div
                                key={`${bid.itemId}-${bid.amount}-${i}`}
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0 }}
                                className={`p-4 rounded-xl flex justify-between items-center ${i === 0 ? 'bg-primary/20 border border-primary/50' : 'bg-neutral-900 border border-neutral-800'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${i === 0 ? 'bg-primary text-white' : 'bg-neutral-700 text-gray-300'}`}>
                                        {bid.userName.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                        <p className={`font-bold ${i === 0 ? 'text-white' : 'text-gray-300'}`}>{bid.userName}</p>
                                        <p className="text-xs text-gray-500">Just now</p>
                                    </div>
                                </div>
                                <div className="font-mono font-bold text-lg">
                                    {bid.amount.toLocaleString()}
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                    {bids.length === 0 && (
                        <div className="text-center text-gray-600 py-12 italic">
                            No bids yet. Be the first!
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
