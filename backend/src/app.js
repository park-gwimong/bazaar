const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');
const cookieSession = require('cookie-session');
const { Server } = require('socket.io');

const { createModels } = require('./models');
const createRoutes = require('./routes');
const { createBroadcaster } = require('./realtime/broadcaster');
const { createImageStore } = require('./storage/imageStore');
const { startAuctionSweeper } = require('./jobs/auctionSweeper');
const { errorHandler } = require('./middleware/errorHandler');

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Wires the application together. Nothing listens until the caller calls `server.listen()`,
 * which keeps this usable from tests.
 */
function createApp({ config, db }) {
    const app = express();
    const server = http.createServer(app);
    const io = new Server(server);

    const models = createModels(db, { defaults: config.defaults });
    const broadcaster = createBroadcaster(io, models);
    const imageStore = createImageStore(config.uploadDir);

    app.disable('x-powered-by');
    if (config.trustProxy) app.set('trust proxy', config.trustProxy);
    app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        next();
    });

    // Item images arrive as base64 JSON and need a larger body limit than everything else.
    app.use('/api/admin/items/:id/image', express.json({ limit: '4mb' }));
    app.use('/api/user/items', express.json({ limit: '4mb' }));
    app.use(express.json({ limit: '1mb' }));

    app.use(
        cookieSession({
            name: 'session',
            keys: [config.sessionSecret || models.settings.getSessionSecret()],
            maxAge: SESSION_MAX_AGE_MS,
            httpOnly: true,
            sameSite: 'lax',
        })
    );

    app.use('/api', createRoutes({ config, models, broadcaster, imageStore }));
    app.use('/uploads', express.static(imageStore.dir, { maxAge: '30d', immutable: true }));
    app.use('/uploads', (req, res) => res.status(404).end());

    // Built frontend (present in the Docker image; in development Vite serves it instead).
    const indexHtml = path.join(config.publicDir, 'index.html');
    if (fs.existsSync(indexHtml)) {
        app.use('/assets', express.static(path.join(config.publicDir, 'assets'), { maxAge: '1y', immutable: true }));
        app.use(express.static(config.publicDir, { index: false }));
        app.get('*', (req, res) => {
            res.setHeader('Cache-Control', 'no-cache');
            res.sendFile(indexHtml);
        });
    }

    app.use(errorHandler);

    let stopSweeper = null;
    return {
        app,
        server,
        io,
        models,
        /** Starts background work (auto-closing expired auctions). */
        start() {
            stopSweeper = startAuctionSweeper(models, broadcaster);
        },
        async stop() {
            if (stopSweeper) stopSweeper();
            await new Promise((resolve) => io.close(() => resolve()));
        },
    };
}

module.exports = { createApp };
