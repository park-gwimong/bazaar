
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const cookieSession = require('cookie-session');
const cors = require('cors');
require('dotenv').config();

const db = require('./db');
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*", // Allow all for simplicity in this closed env
        methods: ["GET", "POST"]
    }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(cookieSession({
    name: 'session',
    keys: ['secret_key_1', 'secret_key_2'], // In prod, use env
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
}));

// Serves static files from public (which contains built React app)
app.use(express.static(path.join(__dirname, 'public')));

// Database Helpers (Modules)
const DataModel = require('./model')(db);

// Socket Logic
require('./socket')(io, DataModel);

// Routes
app.use('/api', require('./routes')(DataModel, io));

// Catch-all handle for React Router
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
