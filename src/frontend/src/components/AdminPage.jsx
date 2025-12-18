
import React, { useState, useEffect } from 'react';
import axios from 'axios';

export default function AdminPage({ socket, onLogout }) {
    const [activeTab, setActiveTab] = useState('BAZAAR'); // BAZAAR, ITEMS
    const [items, setItems] = useState([]);
    const [newItem, setNewItem] = useState({ title: '', startPrice: '', provider: '' });
    const [bazaarStatus, setBazaarStatus] = useState('SCHEDULED');
    const [startTime, setStartTime] = useState('');

    // Fetch initial data
    useEffect(() => {
        fetchItems();
        axios.get('/api/public/state').then(res => {
            setBazaarStatus(res.data.bazaarStatus);
            setStartTime(res.data.startTime ? res.data.startTime.slice(0, 16) : ''); // Format for input datetime-local
        });
    }, []);

    const fetchItems = () => axios.get('/api/admin/items').then(res => setItems(res.data));

    const handleCreateItem = async (e) => {
        e.preventDefault();
        await axios.post('/api/admin/items', newItem);
        setNewItem({ title: '', startPrice: '', provider: '' });
        fetchItems();
    };

    const startAuction = async (itemId) => {
        await axios.post('/api/admin/auction/start', { itemId });
        fetchItems(); // Status update
    };

    const closeAuction = async (itemId) => {
        await axios.post('/api/admin/auction/close', { itemId });
        fetchItems();
    };

    const updateBazaarTime = async () => {
        await axios.put('/api/admin/bazaar/start-time', { startTime: new Date(startTime).toISOString() });
        alert('Time Updated');
    };

    const setBazaarState = async (state) => {
        if (state === 'LIVE') await axios.post('/api/admin/bazaar/start');
        if (state === 'ENDED') await axios.post('/api/admin/bazaar/end');
        setBazaarStatus(state);
    };

    return (
        <div className="min-h-screen bg-gray-100 text-gray-900 font-sans">
            {/* Header */}
            <header className="bg-white shadow p-4 flex justify-between items-center">
                <h1 className="text-xl font-bold text-gray-800">Admin Dashboard</h1>
                <div className="flex gap-4 items-center">
                    <span className={`px-2 py-1 rounded text-xs font-bold ${bazaarStatus === 'LIVE' ? 'bg-red-500 text-white' : 'bg-gray-200 text-gray-700'}`}>
                        {bazaarStatus}
                    </span>
                    <button onClick={onLogout} className="text-sm text-red-500 hover:underline">Logout</button>
                </div>
            </header>

            <div className="flex h-[calc(100vh-64px)]">
                {/* Sidebar */}
                <aside className="w-64 bg-white border-r border-gray-200 p-4 space-y-2">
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
                </aside>

                {/* Main Content */}
                <main className="flex-1 p-8 overflow-y-auto">
                    {activeTab === 'BAZAAR' && (
                        <div className="max-w-xl bg-white p-6 rounded shadow space-y-6">
                            <h2 className="text-xl font-bold border-b pb-2">Bazaar Controls</h2>

                            <div>
                                <label className="block text-sm font-medium mb-1">Start Time</label>
                                <div className="flex gap-2">
                                    <input
                                        type="datetime-local"
                                        className="border p-2 rounded w-full"
                                        value={startTime}
                                        onChange={e => setStartTime(e.target.value)}
                                    />
                                    <button onClick={updateBazaarTime} className="bg-blue-500 text-white px-4 rounded text-sm">Save</button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <button
                                    onClick={() => setBazaarState('LIVE')}
                                    className="bg-green-500 hover:bg-green-600 text-white py-3 rounded font-bold"
                                >
                                    START LIVE
                                </button>
                                <button
                                    onClick={() => setBazaarState('ENDED')}
                                    className="bg-red-500 hover:bg-red-600 text-white py-3 rounded font-bold"
                                >
                                    END BAZAAR
                                </button>
                            </div>
                        </div>
                    )}

                    {activeTab === 'ITEMS' && (
                        <div className="space-y-8">
                            {/* Add Item */}
                            <div className="bg-white p-6 rounded shadow">
                                <h2 className="text-lg font-bold mb-4">Register New Item</h2>
                                <form onSubmit={handleCreateItem} className="flex gap-4">
                                    <input
                                        placeholder="Item Title"
                                        className="border p-2 rounded flex-1"
                                        value={newItem.title}
                                        onChange={e => setNewItem({ ...newItem, title: e.target.value })}
                                        required
                                    />
                                    <input
                                        type="number"
                                        placeholder="Start Price"
                                        className="border p-2 rounded w-32"
                                        value={newItem.startPrice}
                                        onChange={e => setNewItem({ ...newItem, startPrice: e.target.value })}
                                        required
                                    />
                                    <input
                                        placeholder="Provider"
                                        className="border p-2 rounded w-48"
                                        value={newItem.provider}
                                        onChange={e => setNewItem({ ...newItem, provider: e.target.value })}
                                        required
                                    />
                                    <button className="bg-black text-white px-6 rounded font-bold">Add</button>
                                </form>
                            </div>

                            {/* Item List */}
                            <div className="bg-white p-6 rounded shadow">
                                <h2 className="text-lg font-bold mb-4">Item List</h2>
                                <table className="w-full text-left">
                                    <thead>
                                        <tr className="border-b text-gray-500 text-sm">
                                            <th className="py-2">ID</th>
                                            <th>Title</th>
                                            <th>Price</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map(item => (
                                            <tr key={item.id} className="border-b last:border-0 hover:bg-gray-50">
                                                <td className="py-3 text-gray-500">#{item.id}</td>
                                                <td className="font-medium">{item.title}</td>
                                                <td>{item.start_price.toLocaleString()}</td>
                                                <td>
                                                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${item.status === 'RUNNING' ? 'bg-green-100 text-green-700' :
                                                        item.status === 'CLOSED' ? 'bg-gray-200 text-gray-600' : 'bg-yellow-100 text-yellow-700'
                                                        }`}>
                                                        {item.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    {item.status === 'NONE' && (
                                                        <button onClick={() => startAuction(item.id)} className="text-blue-600 text-sm font-bold hover:underline">Start Auction</button>
                                                    )}
                                                    {item.status === 'RUNNING' && (
                                                        <button onClick={() => closeAuction(item.id)} className="text-red-500 text-sm font-bold hover:underline">Close Auction</button>
                                                    )}
                                                    {item.status === 'CLOSED' && (
                                                        <span className="text-gray-400 text-sm">Closed</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
