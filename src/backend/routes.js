
const express = require('express');
const router = express.Router();

module.exports = (DataModel, io) => {

    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';

    // --- Middleware ---
    const requireClientAuth = (req, res, next) => {
        if (!req.session.userId) { // Changed to userId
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

        let activeAuction = DataModel.getActiveAuction();
        let auctionData = null;

        if (activeAuction) {
            const highestBid = DataModel.getHighestBid(activeAuction.id);
            const bids = DataModel.getBids(activeAuction.id);
            auctionData = {
                item: activeAuction, // Now includes auctionId as 'id' and item details
                highestBid, // includes userName
                bids // includes userName
            };
        }

        const standbyItem = DataModel.getStandbyItem();

        const totalDonation = DataModel.getTotalDonation();

        // Current User Info
        let currentUser = null;
        if (req.session.userId) {
            currentUser = DataModel.getUser(req.session.userId);
        }

        res.json({
            bazaarStatus,
            startTime,
            activeAuction: auctionData,
            standbyItem,
            currentUser,
            totalDonation
        });
    });

    router.post('/public/enter', (req, res) => {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name required' });

        // Logic Check: If name exists, get ID. If not, create.
        // V1 was simple name check. V2 requires binding.
        const result = DataModel.createUser(name);

        if (!result.success) {
            // Could act as "Login" if name exists? 
            // result.success is true if existing returned.
            // If error is something else:
            return res.status(400).json({ error: result.error });
        }

        req.session.userId = result.user.id;
        res.json({ success: true, user: result.user });
    });

    // --- User Protected ---
    router.use('/user', requireClientAuth);

    router.post('/user/name', (req, res) => {
        const { newName } = req.body;
        if (!newName) return res.status(400).json({ error: 'Empty Name' });

        const result = DataModel.updateUserName(req.session.userId, newName);
        if (!result.success) return res.status(400).json({ error: result.error });

        // Broadcast name change? Complex for history, but for active bids:
        // We might want to refresh lists.
        // Ideally emit an event or just let next poll/event handle it.
        // Let's emit a specific event "user:update" so clients can refresh?
        // Or simpler: Clients relying on real-time `bids:update` which sends name. 
        // Past bids might show old name until refresh. Acceptable for now.

        res.json({ success: true, newName });
    });

    router.get('/user/history', (req, res) => {
        const history = DataModel.getUserHistory(req.session.userId);
        res.json(history);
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
        DataModel.shutdownAllAuctions(); // Close any running
        io.emit('state:update', { bazaarStatus: 'ENDED' });
        res.json({ success: true });
    });

    router.post('/admin/bazaar/reset', (req, res) => {
        DataModel.setConfig('BAZAAR_STATUS', 'SCHEDULED');
        DataModel.shutdownAllAuctions(); // Ensure clean slate
        io.emit('state:update', { bazaarStatus: 'SCHEDULED' });
        res.json({ success: true });
    });

    router.put('/admin/bazaar/start-time', (req, res) => {
        const { startTime } = req.body;
        DataModel.setConfig('BAZAAR_START_TIME', startTime);
        io.emit('state:update', { startTime });
        res.json({ success: true });
    });

    router.get('/admin/items', (req, res) => {
        res.json(DataModel.getItems()); // Returns items with lastAuction info
    });

    router.post('/admin/items', (req, res) => {
        const { title, startPrice, provider } = req.body;
        DataModel.createItem(title, startPrice, provider);
        res.json({ success: true });
    });

    router.delete('/admin/items/:id', requireAdminAuth, (req, res) => {
        try {
            DataModel.deleteItem(req.params.id);
            res.json({ success: true });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Failed to delete item' });
        }
    });

    router.get('/admin/users', (req, res) => {
        const stats = DataModel.getAllUserStats();
        res.json(stats);
    });

    // Auction Control V2
    router.post('/admin/auction/standby', (req, res) => {
        const { itemId } = req.body;

        DataModel.setStandbyItem(itemId);
        const itemInfo = DataModel.getItem(itemId);

        io.emit('auction:standby', { item: itemInfo });
        res.json({ success: true });
    });

    router.post('/admin/auction/start', (req, res) => {
        const { itemId } = req.body;

        // 1. Stop any currently running
        DataModel.shutdownAllAuctions();

        // 2. Start this one (creates new row)
        const newAuction = DataModel.startNewAuction(itemId); // Returns auction row

        // Need to join item info for broadcast
        const itemInfo = DataModel.getItem(itemId);
        // Combine for frontend convenience: ActiveAuction object
        const activeAuction = {
            ...newAuction,
            title: itemInfo.title,
            start_price: itemInfo.start_price,
            provider: itemInfo.provider
        };

        // Broadcast
        io.emit('auction:start', { item: activeAuction });
        res.json({ success: true });
    });

    router.post('/admin/auction/close', (req, res) => {
        const { auctionId, itemId } = req.body;
        // Admin UI might send itemId. We need active auction ID.
        // Safest is to close active auction for this item.
        // Assuming single global auction needed?
        // Let's assume frontend sends correct ID, or we hunt for running auction for this item.

        // Simplified: Close ALL running auctions for this item (should be 1)
        // Or cleaner: DataModel.closeAuction accepts auctionId.

        // Let's try to get running auction for item if auctionId missing
        let targetId = auctionId;
        if (!targetId && itemId) {
            const active = DataModel.getActiveAuction(); // This gets global active
            if (active && active.item_id == itemId) targetId = active.id;
        }

        if (!targetId) return res.status(400).json({ error: "No active auction found" });

        const result = DataModel.closeAuction(targetId);

        io.emit('auction:end', { item: result, winner: result.winner });
        res.json({ success: true });
    });

    return router;
};
