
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

    const broadcastState = () => {
        const totalDonation = DataModel.getTotalDonation();
        const bazaarStatus = DataModel.getConfig('BAZAAR_STATUS');
        const startTime = DataModel.getConfig('BAZAAR_START_TIME');
        const auctionDuration = DataModel.getConfig('AUCTION_DURATION') || '120';
        io.emit('state:update', { totalDonation, bazaarStatus, startTime, auctionDuration });
    };

    // --- Public ---
    router.get('/public/state', (req, res) => {
        const bazaarStatus = DataModel.getConfig('BAZAAR_STATUS');
        const startTime = DataModel.getConfig('BAZAAR_START_TIME');
        const auctionDuration = DataModel.getConfig('AUCTION_DURATION') || '120';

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

        // Bank account info from DB (with env fallback)
        const bankAccount = {
            bank: DataModel.getConfig('BANK_NAME') || process.env.BANK_NAME || '하나은행',
            account: DataModel.getConfig('BANK_ACCOUNT') || process.env.BANK_ACCOUNT || '123-456789-12345',
            holder: DataModel.getConfig('BANK_HOLDER') || process.env.BANK_HOLDER || '바자회운영'
        };

        res.json({
            bazaarStatus,
            startTime,
            activeAuction: auctionData,
            standbyItem,
            currentUser,
            totalDonation,
            bankAccount,
            auctionDuration
        });
    });

    router.get('/public/items', (req, res) => {
        const cursor = req.query.cursor ? parseInt(req.query.cursor) : null;
        const limit = req.query.limit ? parseInt(req.query.limit) : 10;

        const items = DataModel.getItemsPaginated(cursor, limit);

        const simpleList = items.map(item => ({
            id: item.id,
            title: item.title,
            provider: item.provider,
            category: item.category
        }));

        let nextCursor = null;
        if (items.length === limit) {
            nextCursor = items[items.length - 1].id;
        }

        res.json({
            items: simpleList,
            nextCursor
        });
    });

    router.get('/public/ranking', (req, res) => {
        const shopping = DataModel.getUserRanking();
        const donating = DataModel.getDonorRanking();
        res.json({ shopping, donating });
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

    router.post('/admin/config/bazaar', requireAdminAuth, (req, res) => {
        const { status, startTime, auctionDuration } = req.body;
        if (status) DataModel.setConfig('BAZAAR_STATUS', status);
        if (startTime) DataModel.setConfig('BAZAAR_START_TIME', startTime);
        if (auctionDuration) DataModel.setConfig('AUCTION_DURATION', String(auctionDuration));

        broadcastState();
        res.json({ success: true });
    });

    router.post('/admin/config/bank', requireAdminAuth, (req, res) => {
        const { bank, account, holder } = req.body;
        if (bank) DataModel.setConfig('BANK_NAME', bank);
        if (account) DataModel.setConfig('BANK_ACCOUNT', account);
        if (holder) DataModel.setConfig('BANK_HOLDER', holder);

        broadcastState();
        res.json({ success: true });
    });

    router.put('/admin/bazaar/start-time', (req, res) => {
        const { startTime } = req.body;
        DataModel.setConfig('BAZAAR_START_TIME', startTime);
        io.emit('state:update', { startTime });
        res.json({ success: true });
    });

    router.get('/admin/items', (req, res) => {
        const items = DataModel.getItems(); // Returns items with lastAuction info
        const runningItem = DataModel.getRunningItem(); // Get currently running item if any
        // Get active auction for ends_at info
        const activeAuction = DataModel.getActiveAuction();
        res.json({ items, runningItem, activeAuction });
    });

    router.post('/admin/items', (req, res) => {
        const { title, startPrice, provider, category } = req.body;
        DataModel.createItem(title, startPrice, provider, category);
        res.json({ success: true });
    });

    router.post('/admin/items/bulk', requireAdminAuth, (req, res) => {
        const { items } = req.body; // Expects array
        if (!items || !Array.isArray(items)) {
            return res.status(400).json({ error: 'Invalid items array' });
        }
        try {
            const count = DataModel.createItemsBulk(items);
            res.json({ success: true, count });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Bulk import failed' });
        }
    });

    router.delete('/admin/items/:id', requireAdminAuth, (req, res) => {
        try {
            DataModel.deleteItem(req.params.id);
            broadcastState();
            res.json({ success: true });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Failed to delete item' });
        }
    });

    router.put('/admin/items/:id', requireAdminAuth, (req, res) => {
        const { title, startPrice, provider, category } = req.body;
        // Basic validation
        if (!title || !provider || startPrice === undefined) {
            return res.status(400).json({ error: 'Missing fields' });
        }

        try {
            const result = DataModel.updateItem(req.params.id, { title, startPrice, provider, category });
            if (!result.success) {
                return res.status(400).json({ error: result.error });
            }
            broadcastState(); // Title/Price changes might affect State (if active) or Logs
            res.json({ success: true });
        } catch (e) {
            console.error(e);
            res.status(500).json({ error: 'Internal Error' });
        }
    });

    router.get('/admin/users', (req, res) => {
        const stats = DataModel.getAllUserStats();
        res.json(stats);
    });

    // Auction Control V2
    router.post('/admin/auction/standby', (req, res) => {
        const { itemId } = req.body;

        try {
            const result = DataModel.setStandbyItem(itemId);
            const itemInfo = DataModel.getItem(itemId); // Fetch updated info

            if (result && result.cancelled) {
                // Standby was cancelled (toggled off)
                io.emit('auction:standby:cancel', { item: itemInfo });
                res.json({ success: true, cancelled: true, item: itemInfo });
            } else {
                // Item set to standby
                io.emit('auction:standby', { item: itemInfo });
                res.json({ success: true, cancelled: false, item: itemInfo });
            }
        } catch (e) {
            if (e.code === 'AUCTION_RUNNING') {
                return res.status(409).json({
                    error: e.message,
                    code: 'AUCTION_RUNNING',
                    runningItem: e.runningItem
                });
            }
            return res.status(400).json({ error: e.message });
        }
    });

    router.post('/admin/auction/start', requireAdminAuth, (req, res) => {
        const { itemId } = req.body;
        // 1. Close current running (handled by model)
        // 2. Start this one (creates new row)
        try {
            DataModel.startNewAuction(itemId);
        } catch (e) {
            return res.status(409).json({ error: e.message });
        }

        // Need item info for broadcast
        const auction = DataModel.getRunningAuctionByItemId(itemId);
        const itemInfo = DataModel.getItem(itemId);

        const activeAuction = {
            ...auction,
            title: itemInfo.title,
            start_price: itemInfo.start_price,
            provider: itemInfo.provider,
            category: itemInfo.category
        };

        // Broadcast
        const socketPayload = {
            item: activeAuction,
            bids: [],
            highestBid: null
        };
        io.emit('auction:start', socketPayload);
        broadcastState();
        res.json({ success: true });
    });

    router.post('/admin/auction/close', requireAdminAuth, (req, res) => {
        const { itemId } = req.body;
        // Get running auction
        const running = DataModel.getRunningAuctionByItemId(itemId);

        if (!running) {
            return res.json({ success: true });
        }

        const result = DataModel.closeAuction(running.id);
        const item = DataModel.getItem(itemId);

        io.emit('auction:end', { item: { ...item, ...result, status: 'CLOSED' }, winner: result.winner });
        broadcastState();
        res.json({ success: true });
    });

    // Extend auction by 30 seconds
    router.post('/admin/auction/extend', requireAdminAuth, (req, res) => {
        const { auctionId } = req.body;
        try {
            const auction = DataModel.extendAuction(auctionId);
            // Broadcast timer update
            io.emit('auction:timer:update', { auctionId, ends_at: auction.ends_at });
            res.json({ success: true, auction });
        } catch (e) {
            if (e.code === 'AUCTION_NOT_RUNNING') {
                return res.status(409).json({ error: e.message, code: e.code });
            }
            return res.status(400).json({ error: e.message });
        }
    });

    // Background Task: Check for expired auctions every 1 second
    setInterval(() => {
        try {
            const expired = DataModel.getExpiredAuctions();
            if (expired && expired.length > 0) {
                console.log(`Auto-closing ${expired.length} expired auctions...`);
                expired.forEach(auction => {
                    const result = DataModel.closeAuction(auction.id);
                    const item = DataModel.getItem(auction.item_id);

                    // Broadcast termination
                    io.emit('auction:end', {
                        item: { ...item, ...result, status: 'CLOSED' },
                        winner: result.winner
                    });
                    broadcastState();
                });
            }
        } catch (e) {
            console.error("Expired auction check failed:", e);
        }
    }, 1000);

    return router;
};
