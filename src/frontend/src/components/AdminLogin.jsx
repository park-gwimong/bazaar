
import React, { useState } from 'react';
import axios from 'axios';

export default function AdminLogin({ onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            await axios.post('/api/admin/login', { password });
            onLogin(); // Parent handles view switch
        } catch (err) {
            setError('Invalid Password');
        }
    };

    return (
        <div className="min-h-screen bg-black flex items-center justify-center p-4">
            <div className="w-full max-w-sm bg-neutral-900 p-8 rounded-xl border border-neutral-800">
                <h2 className="text-2xl font-bold text-white mb-6">Admin Access</h2>
                <form onSubmit={handleLogin} className="space-y-4">
                    <input
                        type="password"
                        placeholder="Password"
                        className="w-full bg-black border border-neutral-700 rounded p-3 text-white"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                    />
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button className="w-full bg-white text-black font-bold py-3 rounded">Login</button>
                </form>
            </div>
        </div>
    );
}
