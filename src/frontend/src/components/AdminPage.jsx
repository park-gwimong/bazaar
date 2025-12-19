
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

// Helper: format seconds to mm:ss
const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

export default function AdminPage({ socket, onLogout, totalDonation }) {
    const [activeTab, setActiveTab] = useState('BAZAAR'); // BAZAAR, ITEMS, USERS
    const [items, setItems] = useState([]);
    const [runningItem, setRunningItem] = useState(null); // Track globally running auction
    const [activeAuction, setActiveAuction] = useState(null); // For timer ends_at
    const [users, setUsers] = useState([]); // User Stats
    const [searchTerm, setSearchTerm] = useState('');
    const [deleteModal, setDeleteModal] = useState({ show: false, item: null });
    const [editModal, setEditModal] = useState({ show: false, item: null, title: '', startPrice: '', provider: '', category: '' });
    const [newItem, setNewItem] = useState({ title: '', startPrice: '', provider: '', category: '' });
    const [bazaarStatus, setBazaarStatus] = useState('SCHEDULED');
    const [startTime, setStartTime] = useState('');
    const [auctionDuration, setAuctionDuration] = useState('120');

    // Bank account state
    const [bankInfo, setBankInfo] = useState({ bank: '', account: '', holder: '' });
    const [savingBank, setSavingBank] = useState(false);

    // Timer state
    const [remainingSeconds, setRemainingSeconds] = useState(0);
    const [endsAt, setEndsAt] = useState(null);
    const timerRef = useRef(null);
    const [extending, setExtending] = useState(false);

    // Fetch initial data
    useEffect(() => {
        fetchItems();
        axios.get('/api/public/state').then(res => {
            setBazaarStatus(res.data.bazaarStatus);
            setStartTime(res.data.startTime ? res.data.startTime.slice(0, 16) : '');
            setAuctionDuration(res.data.auctionDuration || '120');
            if (res.data.bankAccount) {
                setBankInfo(res.data.bankAccount);
            }
        });

        const onStateUpdate = (data) => {
            if (data.bazaarStatus) {
                setBazaarStatus(data.bazaarStatus);
                fetchItems();
            }
            if (data.auctionDuration) {
                setAuctionDuration(data.auctionDuration);
            }
        };

        const onAuctionUpdate = () => {
            fetchItems();
        };

        socket.on('state:update', onStateUpdate);
        socket.on('auction:start', onAuctionUpdate);
        socket.on('auction:end', onAuctionUpdate);
        socket.on('auction:standby', onAuctionUpdate);
        socket.on('auction:standby:cancel', onAuctionUpdate);
        socket.on('bid:update', onAuctionUpdate);

        return () => {
            socket.off('state:update', onStateUpdate);
            socket.off('auction:start', onAuctionUpdate);
            socket.off('auction:end', onAuctionUpdate);
            socket.off('auction:standby', onAuctionUpdate);
            socket.off('auction:standby:cancel', onAuctionUpdate);
            socket.off('bid:update', onAuctionUpdate);
        };
    }, [socket]);

    const fetchItems = () => axios.get('/api/admin/items').then(res => {
        setItems(res.data.items);
        setRunningItem(res.data.runningItem || null);
        setActiveAuction(res.data.activeAuction || null);
        // Set timer from active auction ends_at
        if (res.data.activeAuction?.ends_at) {
            setEndsAt(new Date(res.data.activeAuction.ends_at));
        } else {
            setEndsAt(null);
        }
    });
    const fetchUsers = () => axios.get('/api/admin/users').then(res => setUsers(res.data));

    // Timer countdown effect
    useEffect(() => {
        if (!endsAt || !runningItem) {
            setRemainingSeconds(0);
            return;
        }

        const updateTimer = () => {
            const now = new Date();
            const diff = Math.max(0, Math.floor((endsAt - now) / 1000));
            setRemainingSeconds(diff);
        };

        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [endsAt, runningItem]);

    // Listen for timer updates
    useEffect(() => {
        const onTimerUpdate = ({ ends_at }) => {
            setEndsAt(new Date(ends_at));
        };
        socket.on('auction:timer:update', onTimerUpdate);
        return () => socket.off('auction:timer:update', onTimerUpdate);
    }, [socket]);

    const handleExtend = async (auctionId) => {
        if (extending) return;
        setExtending(true);
        try {
            await axios.post('/api/admin/auction/extend', { auctionId });
            // The socket event will update the UI
        } catch (err) {
            alert('Failed to extend auction: ' + (err.response?.data?.error || err.message));
        } finally {
            setExtending(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'USERS') fetchUsers();
    }, [activeTab]);

    const handleCreateItem = async (e) => {
        e.preventDefault();
        try {
            await axios.post('/api/admin/items', newItem);
            setNewItem({ title: '', startPrice: '', provider: '', category: '' });
            alert('Item Created');
            fetchItems();
        } catch (err) {
            alert('Failed to create item');
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (evt) => {
            const text = evt.target.result;
            // Simple CSV Parser
            // Assumes header row: name, category, donator, start_price
            const lines = text.split('\n').filter(l => l.trim());
            const headers = lines[0].split(',').map(h => h.trim());

            const items = [];
            for (let i = 1; i < lines.length; i++) {
                const cols = lines[i].split(',').map(c => c.trim());
                if (cols.length < 4) continue;

                // Map based on expected order or header name? 
                // Requirement says columns: name, category, donator, start_price
                // Let's rely on simple index mapping assuming user follows the template
                // Index 0: name -> title
                // Index 1: category -> category
                // Index 2: donator -> provider
                // Index 3: start_price -> startPrice

                const item = {
                    title: cols[0],
                    category: cols[1],
                    provider: cols[2],
                    startPrice: parseFloat(cols[3]) || 0
                };
                items.push(item);
            }

            if (items.length > 0) {
                try {
                    const res = await axios.post('/api/admin/items/bulk', { items });
                    alert(`Successfully imported ${res.data.count} items!`);
                    fetchItems();
                } catch (err) {
                    alert('Import failed: ' + (err.response?.data?.error || err.message));
                }
            } else {
                alert('No valid items found in CSV');
            }
            e.target.value = ''; // Reset input
        };
        reader.readAsText(file);
    };

    const startAuction = async (itemId) => {
        try {
            await axios.post('/api/admin/auction/start', { itemId });
            fetchItems(); // Status update
        } catch (err) {
            alert('Failed to start auction: ' + (err.response?.data?.error || 'Unknown error'));
        }
    };

    const standbyAuction = async (itemId) => {
        try {
            await axios.post('/api/admin/auction/standby', { itemId });
            fetchItems();
        } catch (err) {
            alert('Failed to standby: ' + (err.response?.data?.error || 'Unknown error'));
        }
    };

    const closeAuction = async (itemId) => {
        await axios.post('/api/admin/auction/close', { itemId });
        fetchItems();
    };

    const confirmDelete = async () => {
        if (!deleteModal.item) return;
        try {
            await axios.delete(`/api/admin/items/${deleteModal.item.id}`);
            setDeleteModal({ show: false, item: null });
            fetchItems();
        } catch (err) {
            alert('Failed to delete: ' + (err.response?.data?.error || 'Unknown'));
        }
    };

    const handleEditClick = (item) => {
        setEditModal({
            show: true,
            item: item,
            title: item.title,
            startPrice: item.start_price,
            provider: item.provider,
            category: item.category || ''
        });
    };

    const handleUpdateItem = async (e) => {
        e.preventDefault();
        try {
            await axios.put(`/api/admin/items/${editModal.item.id}`, {
                title: editModal.title,
                startPrice: editModal.startPrice,
                provider: editModal.provider,
                category: editModal.category
            });
            setEditModal({ show: false, item: null, title: '', startPrice: '', provider: '', category: '' });
            fetchItems();
        } catch (err) {
            alert('Failed to update: ' + (err.response?.data?.error || 'Unknown'));
        }
    };

    const updateBazaarTime = async () => {
        await axios.put('/api/admin/bazaar/start-time', { startTime: new Date(startTime).toISOString() });
        alert('Time Updated');
    };

    const updateAuctionDuration = async () => {
        await axios.post('/api/admin/config/bazaar', { auctionDuration });
        alert('Timer Updated');
    };

    const setBazaarState = async (state) => {
        if (state === 'LIVE') await axios.post('/api/admin/bazaar/start');
        if (state === 'ENDED') await axios.post('/api/admin/bazaar/end');
        if (state === 'SCHEDULED') await axios.post('/api/admin/bazaar/reset');
        setBazaarStatus(state);
    };

    const updateBankInfo = async (e) => {
        e.preventDefault();
        setSavingBank(true);
        try {
            await axios.post('/api/admin/config/bank', bankInfo);
            alert('입금 계좌 정보가 업데이트되었습니다.');
        } catch (err) {
            alert('업데이트 실패: ' + (err.response?.data?.error || err.message));
        } finally {
            setSavingBank(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-100 text-gray-900 font-sans flex flex-col">
            {/* Header */}
            <header className="bg-white shadow p-4 flex justify-between items-center z-10 sticky top-0">
                <h1 className="text-xl font-bold text-gray-800">Admin</h1>
                <div className="flex gap-4 items-center">
                    <div className="bg-gray-100 px-3 py-1 rounded text-sm">
                        <span className="text-gray-500 text-xs uppercase font-bold mr-2">Total Donation</span>
                        <span className="font-mono font-bold">{totalDonation?.toLocaleString()} ₩</span>
                    </div>
                    <span className={`px-2 py-1 rounded text-xs font-bold ${bazaarStatus === 'LIVE' ? 'bg-red-500 text-white' :
                        bazaarStatus === 'ENDED' ? 'bg-gray-800 text-white' : 'bg-green-500 text-white'
                        }`}>
                        {bazaarStatus}
                    </span>
                    <button onClick={onLogout} className="text-sm text-red-500 hover:underline">Logout</button>
                </div>
            </header>

            {/* Tab Nav Mobile */}
            <div className="bg-white border-b flex md:hidden">
                <button onClick={() => setActiveTab('BAZAAR')} className={`flex-1 py-3 font-bold text-sm ${activeTab === 'BAZAAR' ? 'border-b-2 border-black' : 'text-gray-500'}`}>BAZAAR</button>
                <button onClick={() => setActiveTab('ITEMS')} className={`flex-1 py-3 font-bold text-sm ${activeTab === 'ITEMS' ? 'border-b-2 border-black' : 'text-gray-500'}`}>ITEMS</button>
                <button onClick={() => setActiveTab('USERS')} className={`flex-1 py-3 font-bold text-sm ${activeTab === 'USERS' ? 'border-b-2 border-black' : 'text-gray-500'}`}>USERS</button>
            </div>

            <div className="flex flex-1 overflow-hidden">
                {/* Sidebar Desktop */}
                <aside className="hidden md:block w-64 bg-white border-r border-gray-200 p-4 space-y-2">
                    <button
                        onClick={() => setActiveTab('BAZAAR')}
                        className={`w-full text-left px-4 py-2 rounded ${activeTab === 'BAZAAR' ? 'bg-gray-100 font-bold' : 'hover:bg-gray-50'}`}
                    >
                        Bazaar Settings
                    </button>
                    <button
                        onClick={() => setActiveTab('ITEMS')}
                        className={`w-full text-left px-4 py-2 rounded ${activeTab === 'ITEMS' ? 'bg-gray-100 font-bold' : 'hover:bg-gray-50'}`}
                    >
                        Items & Auctions
                    </button>
                    <button
                        onClick={() => setActiveTab('USERS')}
                        className={`w-full text-left px-4 py-2 rounded ${activeTab === 'USERS' ? 'bg-gray-100 font-bold' : 'hover:bg-gray-50'}`}
                    >
                        User Stats
                    </button>
                </aside>

                {/* Main Content */}
                <main className="flex-1 p-4 md:p-8 overflow-y-auto">
                    {activeTab === 'BAZAAR' && (
                        <div className="max-w-xl bg-white p-6 rounded shadow space-y-6">
                            <h2 className="text-xl font-bold border-b pb-2">Bazaar Controls</h2>

                            <div>
                                <label className="block text-sm font-medium mb-1">Start Time</label>
                                <div className="flex flex-col md:flex-row gap-2">
                                    <input
                                        type="datetime-local"
                                        className="border p-2 rounded w-full"
                                        value={startTime}
                                        onChange={e => setStartTime(e.target.value)}
                                    />
                                    <button onClick={updateBazaarTime} className="bg-blue-500 text-white px-4 py-2 rounded text-sm font-bold shrink-0">Save</button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium mb-1">Default Auction Duration (Seconds)</label>
                                <div className="flex gap-2">
                                    <input
                                        type="number"
                                        className="border p-2 rounded w-full"
                                        value={auctionDuration}
                                        onChange={e => setAuctionDuration(e.target.value)}
                                        placeholder="e.g. 120"
                                    />
                                    <button onClick={updateAuctionDuration} className="bg-blue-500 text-white px-4 py-2 rounded text-sm font-bold shrink-0 text-nowrap">Set Timer</button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <button
                                    onClick={() => setBazaarState('LIVE')}
                                    className="bg-red-500 hover:bg-red-600 text-white py-3 rounded font-bold"
                                >
                                    START LIVE
                                </button>
                                <button
                                    onClick={() => setBazaarState('ENDED')}
                                    className="bg-gray-800 hover:bg-gray-900 text-white py-3 rounded font-bold"
                                >
                                    END BAZAAR
                                </button>
                                <button
                                    onClick={() => setBazaarState('SCHEDULED')}
                                    className="bg-green-500 hover:bg-green-600 text-white py-3 rounded font-bold"
                                >
                                    RESET
                                </button>
                            </div>

                            <div className="pt-6 border-t">
                                <h2 className="text-xl font-bold mb-4">입금 계좌 설정</h2>
                                <form onSubmit={updateBankInfo} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium mb-1">은행명</label>
                                        <input
                                            className="border p-2 rounded w-full"
                                            value={bankInfo.bank}
                                            onChange={e => setBankInfo({ ...bankInfo, bank: e.target.value })}
                                            placeholder="예: 하나은행"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">계좌번호</label>
                                        <input
                                            className="border p-2 rounded w-full"
                                            value={bankInfo.account}
                                            onChange={e => setBankInfo({ ...bankInfo, account: e.target.value })}
                                            placeholder="예: 123-456789-12345"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">예금주</label>
                                        <input
                                            className="border p-2 rounded w-full"
                                            value={bankInfo.holder}
                                            onChange={e => setBankInfo({ ...bankInfo, holder: e.target.value })}
                                            placeholder="예: 바자회운영"
                                            required
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={savingBank}
                                        className="w-full bg-black text-white py-2 rounded font-bold hover:bg-gray-800 disabled:bg-gray-400"
                                    >
                                        {savingBank ? '저장 중...' : '계좌 정보 저장'}
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}

                    {activeTab === 'ITEMS' && (
                        <div className="space-y-8">
                            {/* Add Item */}
                            <div className="bg-white p-4 md:p-6 rounded shadow">
                                <div className="flex justify-between items-center mb-4">
                                    <h2 className="text-lg font-bold">Register New Item</h2>
                                    <div>
                                        <input
                                            type="file"
                                            accept=".csv"
                                            id="csvInput"
                                            className="hidden"
                                            onChange={handleFileUpload}
                                        />
                                        <label
                                            htmlFor="csvInput"
                                            className="cursor-pointer bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded text-sm font-bold flex items-center gap-2"
                                        >
                                            📂 Import CSV
                                        </label>
                                    </div>
                                </div>
                                <form onSubmit={handleCreateItem} className="flex flex-col md:flex-row gap-4">
                                    <div className="flex-1">
                                        <input
                                            placeholder="Item Title"
                                            className="border p-2 rounded w-full"
                                            value={newItem.title}
                                            onChange={e => setNewItem({ ...newItem, title: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="flex gap-2">
                                        <input
                                            type="number"
                                            placeholder="Start Price"
                                            className="border p-2 rounded w-28 md:w-32"
                                            value={newItem.startPrice}
                                            onChange={e => setNewItem({ ...newItem, startPrice: e.target.value })}
                                            required
                                        />
                                        <input
                                            placeholder="Provider"
                                            className="border p-2 rounded w-32 md:w-40"
                                            value={newItem.provider}
                                            onChange={e => setNewItem({ ...newItem, provider: e.target.value })}
                                            required
                                        />
                                        <input
                                            placeholder="Category"
                                            className="border p-2 rounded w-32 md:w-40"
                                            value={newItem.category}
                                            onChange={e => setNewItem({ ...newItem, category: e.target.value })}
                                        />
                                    </div>
                                    <button className="bg-black text-white px-6 py-2 rounded font-bold">Add</button>
                                </form>
                            </div>

                            {/* Item List */}
                            <div className="space-y-4">
                                <h2 className="text-lg font-bold">Item List</h2>
                                {/* Desktop Table - Hidden on Mobile */}
                                <div className="hidden md:block bg-white rounded shadow overflow-hidden">
                                    <table className="w-full text-left">
                                        <thead>
                                            <tr className="bg-gray-50 border-b text-gray-500 text-sm">
                                                <th className="py-3 px-4">Info</th>
                                                <th className="px-4">Status</th>
                                                <th className="px-4">Last Winner</th>
                                                <th className="px-4">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map(item => (
                                                <tr key={item.id} className="border-b last:border-0 hover:bg-gray-50">
                                                    <td className="py-3 px-4">
                                                        <div className="font-bold">{item.title}</div>
                                                        <div className="text-sm text-gray-500">
                                                            <span className="bg-gray-100 text-gray-600 px-1 rounded text-xs mr-2">{item.category || '미분류'}</span>
                                                            Provider: {item.provider} | Start: {item.start_price.toLocaleString()}
                                                        </div>
                                                    </td>
                                                    <td className="px-4">
                                                        <Badge status={item.status} />
                                                    </td>
                                                    <td className="px-4 text-sm">
                                                        {item.status === 'RUNNING' && item.currentHighestBid ? (
                                                            <div>
                                                                <span className="text-[10px] font-bold text-red-500 uppercase block mb-0.5">Current Highest</span>
                                                                <span className="font-bold text-blue-600">{item.currentHighestBid.userName}</span>
                                                                <div className="text-gray-500">{item.currentHighestBid.amount?.toLocaleString()} ₩</div>
                                                            </div>
                                                        ) : item.lastAuction?.winner_name ? (
                                                            <div>
                                                                <span className="text-[10px] font-bold text-gray-400 uppercase block mb-0.5">Last Winner</span>
                                                                <span className="font-bold text-blue-600">{item.lastAuction.winner_name}</span>
                                                                <div className="text-gray-500">{item.lastAuction.final_price?.toLocaleString()} ₩</div>
                                                            </div>
                                                        ) : '-'}
                                                    </td>
                                                    <td className="px-4">
                                                        <Actions
                                                            item={item}
                                                            runningItem={runningItem}
                                                            activeAuction={activeAuction}
                                                            remainingSeconds={remainingSeconds}
                                                            onStart={() => startAuction(item.id)}
                                                            onClose={() => closeAuction(item.id)}
                                                            onStandby={() => standbyAuction(item.id)}
                                                            onDelete={() => setDeleteModal({ show: true, item })}
                                                            onEdit={() => handleEditClick(item)}
                                                            onExtend={handleExtend}
                                                        />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile Cards - Hidden on Desktop */}
                                <div className="md:hidden space-y-4">
                                    {items.map(item => (
                                        <div key={item.id} className="bg-white p-4 rounded shadow border border-gray-100">
                                            <div className="flex justify-between items-start mb-2">
                                                <div>
                                                    <h3 className="font-bold text-lg">{item.title}</h3>
                                                    <p className="text-sm text-gray-500">{item.provider}</p>
                                                </div>
                                                <Badge status={item.status} />
                                            </div>

                                            <div className="flex justify-between items-end mb-4 text-sm">
                                                <div>
                                                    <span className="text-gray-400">Start Price</span>
                                                    <div className="font-mono">{item.start_price.toLocaleString()}</div>
                                                </div>
                                                {item.status === 'RUNNING' && item.currentHighestBid ? (
                                                    <div className="text-right">
                                                        <span className="text-[10px] font-bold text-red-500 uppercase block">Current Highest</span>
                                                        <div className="font-bold text-blue-600">{item.currentHighestBid.userName}</div>
                                                        <div className="font-mono">{item.currentHighestBid.amount?.toLocaleString()} ₩</div>
                                                    </div>
                                                ) : item.lastAuction?.winner_name ? (
                                                    <div className="text-right">
                                                        <span className="text-[10px] font-bold text-gray-400 uppercase block">Last Winner</span>
                                                        <div className="font-bold text-blue-600">{item.lastAuction.winner_name}</div>
                                                        <div className="font-mono">{item.lastAuction.final_price?.toLocaleString()} ₩</div>
                                                    </div>
                                                ) : null}
                                            </div>

                                            <div className="pt-2 border-t">
                                                <Actions
                                                    item={item}
                                                    runningItem={runningItem}
                                                    activeAuction={activeAuction}
                                                    remainingSeconds={remainingSeconds}
                                                    onStart={() => startAuction(item.id)}
                                                    onClose={() => closeAuction(item.id)}
                                                    onStandby={() => standbyAuction(item.id)}
                                                    onDelete={() => setDeleteModal({ show: true, item })}
                                                    onEdit={() => handleEditClick(item)}
                                                    onExtend={handleExtend}
                                                    fullWidth
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                    )}

                    {activeTab === 'USERS' && (
                        <div className="bg-white p-6 rounded shadow space-y-4">
                            <h2 className="text-lg font-bold">User Participation Stats</h2>
                            <input
                                placeholder="Search by Name"
                                className="border p-2 rounded w-full max-w-sm mb-4"
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />

                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="bg-gray-50 border-b text-gray-500 text-sm">
                                            <th className="py-3 px-4">User</th>
                                            <th className="px-4 text-right">Won Count</th>
                                            <th className="px-4 text-right">Total Payment</th>
                                            <th className="px-4">Items</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {users.filter(u => u.name.toLowerCase().includes(searchTerm.toLowerCase())).map(u => (
                                            <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50">
                                                <td className="py-3 px-4 font-bold">{u.name}</td>
                                                <td className="px-4 text-right text-sm">{u.wonItems.length}</td>
                                                <td className="px-4 text-right font-mono font-bold text-blue-600">{u.totalPayment.toLocaleString()} ₩</td>
                                                <td className="px-4 text-sm text-gray-500">
                                                    {u.wonItems.length > 0 ? (
                                                        <details>
                                                            <summary className="cursor-pointer hover:text-black">View {u.wonItems.length} items</summary>
                                                            <ul className="pl-4 mt-2 list-disc bg-gray-50 p-2 rounded">
                                                                {u.wonItems.map((item, idx) => (
                                                                    <li key={idx}>
                                                                        {item.title} - <span className="font-mono">{item.price.toLocaleString()}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </details>
                                                    ) : '-'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </main>

                {/* DELETE CONFIRMATION MODAL */}
                {deleteModal.show && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded p-6 max-w-sm w-full shadow-lg">
                            <h3 className="text-lg font-bold text-red-600 mb-2">⚠️ 물품 삭제</h3>
                            <p className="text-gray-700 mb-4">
                                <b>{deleteModal.item.title}</b>을(를) 삭제하시겠습니까?
                                <br /><br />
                                삭제 시 <span className="text-red-600 font-bold">모든 입찰/낙찰 기록이 제거</span>되며,
                                누적 기부금 및 사용자별 집계 금액이 감소합니다.
                                <br />
                                이 작업은 되돌릴 수 없습니다.
                            </p>
                            <div className="flex gap-2 justify-end">
                                <button
                                    onClick={() => setDeleteModal({ show: false, item: null })}
                                    className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300 font-bold"
                                >
                                    취소
                                </button>
                                <button
                                    onClick={confirmDelete}
                                    className="px-4 py-2 rounded bg-red-500 hover:bg-red-600 text-white font-bold"
                                >
                                    삭제
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* EDIT ITEM MODAL */}
                {editModal.show && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white rounded p-6 max-w-sm w-full shadow-lg">
                            <h3 className="text-lg font-bold mb-4">Edit Item</h3>
                            <form onSubmit={handleUpdateItem} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700">Title</label>
                                    <input
                                        className="w-full border p-2 rounded"
                                        value={editModal.title}
                                        onChange={e => setEditModal({ ...editModal, title: e.target.value })}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700">Provider</label>
                                    <input
                                        className="w-full border p-2 rounded"
                                        value={editModal.provider}
                                        onChange={e => setEditModal({ ...editModal, provider: e.target.value })}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700">Category</label>
                                    <input
                                        className="w-full border p-2 rounded"
                                        value={editModal.category}
                                        onChange={e => setEditModal({ ...editModal, category: e.target.value })}
                                        placeholder="Ex: Electronics"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700">Start Price</label>
                                    <input
                                        type="number"
                                        className="w-full border p-2 rounded"
                                        value={editModal.startPrice}
                                        onChange={e => setEditModal({ ...editModal, startPrice: e.target.value })}
                                        disabled={editModal.item.status === 'RUNNING' || editModal.item.status === 'CLOSED'}
                                        required
                                    />
                                    {(editModal.item.status === 'RUNNING' || editModal.item.status === 'CLOSED') && (
                                        <p className="text-xs text-red-500 mt-1">Cannot change price of active/closed auction</p>
                                    )}
                                </div>
                                <div className="flex gap-2 justify-end pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setEditModal({ show: false, item: null, title: '', startPrice: '', provider: '', category: '' })}
                                        className="px-4 py-2 rounded bg-gray-200 hover:bg-gray-300 font-bold"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold"
                                    >
                                        Save
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div >
        </div >
    );
}

function Badge({ status }) {
    let color = 'bg-gray-200 text-gray-600';
    if (status === 'RUNNING') color = 'bg-red-100 text-red-700';
    else if (status === 'STANDBY') color = 'bg-yellow-100 text-yellow-800';
    else if (status === 'CLOSED') color = 'bg-gray-200 text-gray-600';
    else color = 'bg-blue-50 text-blue-600'; // Default/Other

    return <span className={`px-2 py-1 rounded text-xs font-bold ${color}`}>{status || 'NONE'}</span>;
}

function Actions({ item, runningItem, activeAuction, remainingSeconds, onStart, onClose, onStandby, onDelete, onEdit, onExtend, fullWidth }) {
    const btnClass = `font-bold py-2 px-4 rounded text-sm flex-1`;

    // Check if another auction is currently running (global constraint)
    const anotherAuctionRunning = runningItem && runningItem.id !== item.id;

    // This item is running - show Timer, Extend, and Stop buttons
    if (item.status === 'RUNNING') {
        return (
            <div className={`flex flex-col gap-2 ${fullWidth ? 'w-full' : ''}`}>
                <div className="flex gap-2 items-center">
                    <span className={`flex-1 text-center py-2 rounded font-mono font-bold text-lg ${remainingSeconds <= 30 ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-gray-100 text-gray-700'
                        }`}>
                        ⏱ {formatTime(remainingSeconds)}
                    </span>
                    <button
                        onClick={() => onExtend(activeAuction?.id)}
                        className="bg-blue-500 text-white px-4 py-2 rounded font-bold hover:bg-blue-600 shadow-sm"
                    >
                        +30s
                    </button>
                </div>
                <button onClick={onClose} className={`${btnClass} w-full bg-red-500 text-white hover:bg-red-600 shadow-md`}>
                    Stop Auction
                </button>
            </div>
        )
    }

    // Determine if Standby button should be disabled (when another auction is running)
    const standbyDisabled = anotherAuctionRunning;
    const standbyTitle = anotherAuctionRunning
        ? `다른 경매가 진행 중입니다 (${runningItem.title})`
        : (item.status === 'STANDBY' ? 'Standby 상태를 취소합니다' : '');

    // Determine if Start should be disabled
    const startDisabled = item.status !== 'STANDBY' || anotherAuctionRunning;
    const startTitle = anotherAuctionRunning
        ? `다른 경매가 진행 중입니다 (${runningItem.title})`
        : (item.status !== 'STANDBY' ? 'Set to Standby first' : '');

    // Standby button text (toggle: Standby <-> Cancel Standby)
    const isStandby = item.status === 'STANDBY';
    const standbyBtnText = isStandby ? '❌ Cancel Standby' : 'Standby';
    const standbyBtnClass = isStandby
        ? `${btnClass} bg-orange-100 text-orange-700 hover:bg-orange-200`
        : `${btnClass} bg-yellow-100 text-yellow-700 hover:bg-yellow-200`;

    return (
        <div className={`flex gap-2 ${fullWidth ? 'w-full' : ''}`}>
            <button
                onClick={onStandby}
                disabled={standbyDisabled}
                className={standbyDisabled
                    ? `${btnClass} bg-gray-100 text-gray-400 cursor-not-allowed`
                    : standbyBtnClass}
                title={standbyTitle}
            >
                {standbyBtnText}
            </button>
            <button
                onClick={onStart}
                disabled={startDisabled}
                className={`${btnClass} ${!startDisabled ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                title={startTitle}
            >
                {item.lastAuction ? 'Re-Start' : 'Start'}
            </button>
            <button onClick={onEdit} className={`font-bold py-2 px-3 rounded text-sm bg-gray-200 text-gray-600 hover:bg-blue-100 hover:text-blue-600`}>
                ✏️
            </button>
            <button onClick={onDelete} className={`font-bold py-2 px-3 rounded text-sm bg-gray-200 text-gray-600 hover:bg-red-100 hover:text-red-600`}>
                🗑️
            </button>
        </div>
    );
}
