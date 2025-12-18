
const express = require('express');
const router = express.Router();

module.exports = (DataModel, io) => {

    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';

    // --- Middleware ---
    const requireClientAuth = (req, res, next) => {
        if (!req.session.userName) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
        next();
    };

    const requireAdminAuth = (req, res, next) => {
        if (!req.session.isAdmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        next();
    };

    // --- Public ---
    router.get('/public/state', (req, res) => {
        const bazaarStatus = DataModel.getConfig('BAZAAR_STATUS');
        const startTime = DataModel.getConfig('BAZAAR_START_TIME');

        // Find if any auction is running
        const items = DataModel.getItems();
        const activeAuction = items.find(i => i.status === 'RUNNING');
        let auctionData = null;

        if (activeAuction) {
            const highestBid = DataModel.getHighestBid(activeAuction.id);
            const bids = DataModel.getBids(activeAuction.id);
            auctionData = {
                item: activeAuction,
                highestBid,
                bids
            };
        }

        res.json({
            bazaarStatus,
            startTime,
            activeAuction: auctionData,
            currentUser: req.session.userName || null
        });
    });

    router.post('/public/enter', (req, res) => {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name required' });

        const result = DataModel.createUser(name);
        if (!result.success) {
            // If exists, checks if it's the same user session? 
            // Simplified: Allow login if name exists, just set session. 
            // Or strictest: Fail. Let's allow for simplicity but warn.
            // Actually request says: "Names are unique". Let's assume if unique constraint fails, user can't enter with that name.
            return res.status(400).json({ error: result.error });
        }

        req.session.userName = name;
        res.json({ success: true, name });
    });

    // --- Admin ---
    router.post('/admin/login', (req, res) => {
        const { password } = req.body;
        if (password === ADMIN_PASSWORD) {
            req.session.isAdmin = true;
            res.json({ success: true });
        } else {
            res.status(401).json({ error: 'Invalid password' });
        }
    });

    router.get('/admin/logout', (req, res) => {
        req.session = null;
        res.json({ success: true });
    });

    // Wrapped in Admin Auth
    router.use('/admin', requireAdminAuth);

    router.post('/admin/bazaar/start', (req, res) => {
        DataModel.setConfig('BAZAAR_STATUS', 'LIVE');
        io.emit('state:update', { bazaarStatus: 'LIVE' });
        res.json({ success: true });
    });

    router.post('/admin/bazaar/end', (req, res) => {
        DataModel.setConfig('BAZAAR_STATUS', 'ENDED');
        io.emit('state:update', { bazaarStatus: 'ENDED' });
        res.json({ success: true });
    });

    router.put('/admin/bazaar/start-time', (req, res) => {
        const { startTime } = req.body;
        DataModel.setConfig('BAZAAR_START_TIME', startTime);
        io.emit('state:update', { startTime });
        res.json({ success: true });
    });

    router.get('/admin/items', (req, res) => {
        res.json(DataModel.getItems());
    });

    router.post('/admin/items', (req, res) => {
        const { title, startPrice, provider } = req.body;
        DataModel.createItem(title, startPrice, provider);
        // Push update to admin? usually just fetch again.
        res.json({ success: true });
    });

    // Auction Control
    router.post('/admin/auction/start', (req, res) => {
        const { itemId } = req.body;

        // 1. Stop any currently running
        DataModel.stopOtherAuctions();

        // 2. Start this one
        DataModel.updateItemStatus(itemId, 'RUNNING');

        const item = DataModel.getItem(itemId);

        // Broadcast
        io.emit('auction:start', { item });
        res.json({ success: true });
    });

    router.post('/admin/auction/close', (req, res) => {
        const { itemId } = req.body;
        DataModel.updateItemStatus(itemId, 'CLOSED');

        const item = DataModel.getItem(itemId);
        const highestBid = DataModel.getHighestBid(itemId);

        io.emit('auction:end', { item, winner: highestBid });
        res.json({ success: true });
    });

    return router;
};
