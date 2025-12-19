
// --- Auction Constants ---
const MAX_BID_AMOUNT = 999999;
const DEFAULT_AUCTION_DURATION_SECONDS = 120; // 2 minutes
const EXTEND_SECONDS = 30;

module.exports = (db) => {
    return {
        // Export constants for routes
        MAX_BID_AMOUNT,
        DEFAULT_AUCTION_DURATION_SECONDS,
        EXTEND_SECONDS,

        // --- Config ---
        getConfig: (key) => {
            const row = db.prepare("SELECT value FROM config WHERE key = ?").get(key);
            return row ? row.value : null;
        },
        setConfig: (key, value) => {
            db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run(key, value);
        },

        // --- Users ---
        createUser: (name) => {
            try {
                // Return existing user if name matches?
                const existing = db.prepare("SELECT * FROM users WHERE name = ?").get(name);
                if (existing) return { success: true, user: existing };

                const res = db.prepare("INSERT INTO users (name) VALUES (?)").run(name);
                return { success: true, user: { id: res.lastInsertRowid, name } };
            } catch (err) {
                return { success: false, error: 'Error creating user' };
            }
        },
        getUser: (id) => {
            return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
        },
        getUserByName: (name) => {
            return db.prepare("SELECT * FROM users WHERE name = ?").get(name);
        },
        updateUserName: (id, newName) => {
            try {
                db.prepare("UPDATE users SET name = ? WHERE id = ?").run(newName, id);
                return { success: true };
            } catch (e) {
                if (e.code === 'SQLITE_CONSTRAINT_UNIQUE') return { success: false, error: 'Name taken' };
                throw e;
            }
        },
        getUserHistory: (userId) => {
            // Get auctions where this user is the winner
            // FILTER: Only show the LATEST closed auction for each item.
            // If an item is re-auctioned, previous wins are voided in this view.
            return db.prepare(`
                SELECT a.*, i.title, i.provider 
                FROM auctions a
                JOIN items i ON a.item_id = i.id
                WHERE a.winner_user_id = ? 
                AND a.status = 'CLOSED'
                AND a.id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
                ORDER BY a.end_time DESC
            `).all(userId);
        },

        // --- Items ---
        createItem: (title, startPrice, provider, category) => {
            // Ensure table has category column (Auto-migration for dev)
            try {
                db.prepare("ALTER TABLE items ADD COLUMN category TEXT").run();
            } catch (e) {
                // Ignore if exists
            }

            return db.prepare("INSERT INTO items (title, start_price, provider, category) VALUES (?, ?, ?, ?)")
                .run(title, startPrice, provider, category || null);
        },
        createItemsBulk: (items) => {
            // items: array of { title, startPrice, provider, category }
            const insert = db.prepare("INSERT INTO items (title, start_price, provider, category) VALUES (?, ?, ?, ?)");
            const insertMany = db.transaction((items) => {
                let count = 0;
                for (const item of items) {
                    insert.run(item.title, item.startPrice, item.provider, item.category || null);
                    count++;
                }
                return count;
            });
            // Ensure table col exists
            try { db.prepare("ALTER TABLE items ADD COLUMN category TEXT").run(); } catch (e) { }

            return insertMany(items);
        },
        getItems: () => {
            // Legacy support if needed, or just return first page? 
            // Only used by admin mostly, so keep all or default? 
            // Admin logic uses this. Let's keep it as "get ALL" for admin use.
            const items = db.prepare("SELECT * FROM items ORDER BY id DESC").all();
            const populated = items.map(item => {
                // Requirement 1: Reset previous win info on Start/Re-Start
                const lastAuction = (item.status === 'RUNNING') ? null : db.prepare(`
                     SELECT a.*, u.name as winner_name 
                     FROM auctions a 
                     LEFT JOIN users u ON a.winner_user_id = u.id
                     WHERE a.item_id = ? AND a.status = 'CLOSED' 
                     ORDER BY a.end_time DESC LIMIT 1
                 `).get(item.id);

                // Requirement 2: Real-time current highest bid for RUNNING items
                let currentHighestBid = null;
                if (item.status === 'RUNNING') {
                    currentHighestBid = db.prepare(`
                        SELECT b.*, u.name as userName 
                        FROM bids b
                        JOIN users u ON b.user_id = u.id
                        WHERE b.auction_id = (SELECT id FROM auctions WHERE item_id = ? AND status = 'RUNNING' ORDER BY id DESC LIMIT 1)
                        ORDER BY b.amount DESC LIMIT 1
                    `).get(item.id);
                }

                return { ...item, lastAuction, currentHighestBid };
            });
            return populated;
        },
        getItemsPaginated: (cursor, limit = 10) => {
            let queryStr = "SELECT * FROM items";
            const params = [];

            if (cursor) {
                queryStr += " WHERE id < ?";
                params.push(cursor);
            }

            queryStr += " ORDER BY id DESC LIMIT ?";
            params.push(limit);

            const items = db.prepare(queryStr).all(...params);

            // Populate lastAuction info (same logic as getItems)
            const populated = items.map(item => {
                // Requirement 1: Reset previous win info on Start/Re-Start
                const lastAuction = (item.status === 'RUNNING') ? null : db.prepare(`
                     SELECT a.*, u.name as winner_name 
                     FROM auctions a 
                     LEFT JOIN users u ON a.winner_user_id = u.id
                     WHERE a.item_id = ? AND a.status = 'CLOSED' 
                     ORDER BY a.end_time DESC LIMIT 1
                 `).get(item.id);

                // Requirement 2: Real-time current highest bid for RUNNING items
                let currentHighestBid = null;
                if (item.status === 'RUNNING') {
                    currentHighestBid = db.prepare(`
                        SELECT b.*, u.name as userName 
                        FROM bids b
                        JOIN users u ON b.user_id = u.id
                        WHERE b.auction_id = (SELECT id FROM auctions WHERE item_id = ? AND status = 'RUNNING' ORDER BY id DESC LIMIT 1)
                        ORDER BY b.amount DESC LIMIT 1
                    `).get(item.id);
                }

                return { ...item, lastAuction, currentHighestBid };
            });

            return populated;
        },
        getItem: (id) => {
            return db.prepare("SELECT * FROM items WHERE id = ?").get(id);
        },
        deleteItem: (itemId) => {
            const deleteTransaction = db.transaction((id) => {
                // 1. Delete bids associated with auctions of this item
                db.prepare(`
                    DELETE FROM bids 
                    WHERE auction_id IN (SELECT id FROM auctions WHERE item_id = ?)
                `).run(id);

                // 2. Delete auctions associated with this item
                db.prepare("DELETE FROM auctions WHERE item_id = ?").run(id);

                // 3. Delete the item itself
                db.prepare("DELETE FROM items WHERE id = ?").run(id);
            });

            deleteTransaction(itemId);
            return { success: true };
        },
        updateItem: (id, { title, startPrice, provider, category }) => {
            const item = db.prepare("SELECT * FROM items WHERE id = ?").get(id);
            if (!item) return { success: false, error: 'Item not found' };

            // Policy: Cannot change start_price if auction is/was RUNNING or CLOSED
            // Assuming item.status tracks this (updates to RUNNING then CLOSED)
            if (startPrice !== undefined && startPrice != item.start_price) {
                if (item.status === 'RUNNING' || item.status === 'CLOSED') {
                    return { success: false, error: 'Cannot change start price of active/closed auction' };
                }
            }

            // Build Update
            // We allow partial updates if we wanted, but UI sends all.
            // Using COALESCE or JS logic
            const newTitle = title || item.title;
            const newPrice = startPrice !== undefined ? startPrice : item.start_price;
            const newProvider = provider || item.provider;
            const newCategory = category !== undefined ? category : item.category;

            db.prepare("UPDATE items SET title = ?, start_price = ?, provider = ?, category = ? WHERE id = ?")
                .run(newTitle, newPrice, newProvider, newCategory, id);

            return { success: true };
        },

        // --- Auctions (V2 Control) ---
        // "Start Auction" now means creating a new Auction row
        startNewAuction: (itemId) => {
            // --- Global RUNNING constraint ---
            const runningItem = db.prepare("SELECT id, title FROM items WHERE status = 'RUNNING' AND id != ? LIMIT 1").get(itemId);
            if (runningItem) {
                const err = new Error(`Another auction is currently running. Stop it before starting another auction.`);
                err.code = 'AUCTION_RUNNING';
                err.runningItem = runningItem;
                throw err;
            }

            // Validator: Must be STANDBY
            const item = db.prepare("SELECT status FROM items WHERE id = ?").get(itemId);
            if (!item || item.status !== 'STANDBY') {
                throw new Error("Only standby auctions can be started or restarted.");
            }

            // 1. Close any existing RUNNING auctions for this item (safety)
            db.prepare("UPDATE auctions SET status = 'CLOSED', end_time = CURRENT_TIMESTAMP WHERE item_id = ? AND status = 'RUNNING'").run(itemId);

            // 2. Create new Auction with ends_at
            const durationRow = db.prepare("SELECT value FROM config WHERE key = ?").get('AUCTION_DURATION');
            const duration = parseInt(durationRow ? durationRow.value : '120');
            const endsAt = new Date(Date.now() + duration * 1000).toISOString();
            const res = db.prepare("INSERT INTO auctions (item_id, status, ends_at) VALUES (?, 'RUNNING', ?)").run(itemId, endsAt);

            // 3. Update Item status cache
            db.prepare("UPDATE items SET status = 'RUNNING' WHERE id = ?").run(itemId);

            // 4. Clear Standby
            db.prepare("DELETE FROM config WHERE key = 'STANDBY_ITEM_ID'").run();

            return db.prepare("SELECT * FROM auctions WHERE id = ?").get(res.lastInsertRowid);
        },

        setStandbyItem: (itemId) => {
            // --- Global RUNNING constraint ---
            const runningItem = db.prepare("SELECT id, title FROM items WHERE status = 'RUNNING' LIMIT 1").get();
            if (runningItem) {
                const err = new Error(`Another auction is currently running. Stop it before setting another item to standby.`);
                err.code = 'AUCTION_RUNNING';
                err.runningItem = runningItem;
                throw err;
            }

            // Check if item is already STANDBY (toggle OFF = cancel standby)
            const currentItem = db.prepare("SELECT * FROM items WHERE id = ?").get(itemId);
            if (!currentItem) {
                throw new Error('Item not found');
            }

            if (currentItem.status === 'STANDBY') {
                // --- CANCEL STANDBY: Revert to previous state ---
                return db.transaction(() => {
                    // Determine previous state based on auction history
                    const hasHistory = db.prepare("SELECT 1 FROM auctions WHERE item_id = ? AND status = 'CLOSED' LIMIT 1").get(itemId);
                    const previousStatus = hasHistory ? 'CLOSED' : null;

                    db.prepare("UPDATE items SET status = ? WHERE id = ?").run(previousStatus, itemId);
                    db.prepare("DELETE FROM config WHERE key = 'STANDBY_ITEM_ID' AND value = ?").run(String(itemId));

                    return { cancelled: true, previousStatus };
                })();
            }

            // --- SET NEW STANDBY ---
            return db.transaction(() => {
                // 1. Clear existing STANDBY items (revert them)
                const existingItems = db.prepare("SELECT id FROM items WHERE status = 'STANDBY'").all();

                for (const item of existingItems) {
                    if (item.id == itemId) continue; // Skip if same (shouldn't happen due to above check)

                    // Check if this item has any CLOSED auctions (meaning it was previously active)
                    const hasHistory = db.prepare("SELECT 1 FROM auctions WHERE item_id = ? AND status = 'CLOSED' LIMIT 1").get(item.id);
                    const newStatus = hasHistory ? 'CLOSED' : null;

                    db.prepare("UPDATE items SET status = ? WHERE id = ?").run(newStatus, item.id);
                }

                // 2. Set new item to STANDBY
                db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run('STANDBY_ITEM_ID', itemId);
                db.prepare("UPDATE items SET status = 'STANDBY' WHERE id = ?").run(itemId);

                return { cancelled: false };
            })();
        },

        getStandbyItem: () => {
            const row = db.prepare("SELECT value FROM config WHERE key = 'STANDBY_ITEM_ID'").get();
            if (!row) return null;
            return db.prepare("SELECT * FROM items WHERE id = ?").get(row.value);
        },

        // Check if any auction is currently running (for global lock)
        hasRunningAuction: () => {
            const running = db.prepare("SELECT id FROM items WHERE status = 'RUNNING' LIMIT 1").get();
            return !!running;
        },

        // Get the running item (for constraint messages)
        getRunningItem: () => {
            return db.prepare("SELECT * FROM items WHERE status = 'RUNNING' LIMIT 1").get();
        },

        closeAuction: (auctionId) => {
            // Calculate winner
            const highestBid = db.prepare("SELECT * FROM bids WHERE auction_id = ? ORDER BY amount DESC LIMIT 1").get(auctionId);
            const winnerId = highestBid ? highestBid.user_id : null;
            const finalPrice = highestBid ? highestBid.amount : 0;

            db.prepare(`
                UPDATE auctions 
                SET status = 'CLOSED', end_time = CURRENT_TIMESTAMP, winner_user_id = ?, final_price = ? 
                WHERE id = ?
            `).run(winnerId, finalPrice, auctionId);

            // Update item cache
            const auction = db.prepare("SELECT * FROM auctions WHERE id = ?").get(auctionId);
            if (auction) {
                db.prepare("UPDATE items SET status = 'CLOSED' WHERE id = ?").run(auction.item_id);
            }

            // Return full info
            if (winnerId) {
                const winner = db.prepare("SELECT * FROM users WHERE id = ?").get(winnerId);
                return { ...auction, winner };
            }
            return { ...auction, winner: null };
        },

        getExpiredAuctions: () => {
            // Find RUNNING auctions where ends_at is in the past
            // SQLite DATETIME comparison: '2023-12-19T10:00:00Z' < 'now'
            // We use CURRENT_TIMESTAMP in UTC or pass a JS date string
            const now = new Date().toISOString();
            return db.prepare(`
                SELECT * FROM auctions 
                WHERE status = 'RUNNING' AND ends_at IS NOT NULL AND ends_at < ?
            `).all(now);
        },

        shutdownAllAuctions: () => {
            // For "End Bazaar" or "Reset"
            // 1. Identify running items to close them
            // const runningItems = db.prepare("SELECT item_id FROM auctions WHERE status = 'RUNNING'").all();

            // 2. Close Auctions
            db.prepare("UPDATE auctions SET status = 'CLOSED', end_time = CURRENT_TIMESTAMP WHERE status = 'RUNNING'").run();

            // 3. Close Item Statuses (Reset to CLOSED or NONE? CLOSED is safer)
            db.prepare("UPDATE items SET status = 'CLOSED' WHERE status = 'RUNNING'").run();

            // 4. Clear Standby
            db.prepare("DELETE FROM config WHERE key = 'STANDBY_ITEM_ID'").run();
        },

        getActiveAuction: () => {
            // Find one running auction
            // Assuming only 1 global auction running allowed
            const auction = db.prepare(`
                SELECT a.*, i.title, i.start_price, i.provider, i.category 
                FROM auctions a
                JOIN items i ON a.item_id = i.id
                WHERE a.status = 'RUNNING' 
                LIMIT 1
            `).get();
            return auction;
        },
        getRunningAuctionByItemId: (itemId) => {
            return db.prepare("SELECT * FROM auctions WHERE item_id = ? AND status = 'RUNNING' ORDER BY id DESC LIMIT 1").get(itemId);
        },

        // Extend auction by 30 seconds
        extendAuction: (auctionId) => {
            const auction = db.prepare("SELECT * FROM auctions WHERE id = ?").get(auctionId);
            if (!auction) {
                throw new Error("Auction not found");
            }
            if (auction.status !== 'RUNNING') {
                const err = new Error("Only running auctions can be extended.");
                err.code = 'AUCTION_NOT_RUNNING';
                throw err;
            }

            // Calculate new ends_at
            const currentEndsAt = auction.ends_at ? new Date(auction.ends_at) : new Date();
            const newEndsAt = new Date(currentEndsAt.getTime() + EXTEND_SECONDS * 1000).toISOString();

            db.prepare("UPDATE auctions SET ends_at = ? WHERE id = ?").run(newEndsAt, auctionId);

            return db.prepare("SELECT * FROM auctions WHERE id = ?").get(auctionId);
        },

        // --- Bids V2 ---
        addBid: (auctionId, userId, amount) => {
            // Validate max bid amount
            if (amount > MAX_BID_AMOUNT) {
                const err = new Error(`Maximum bid amount is ${MAX_BID_AMOUNT.toLocaleString()} KRW.`);
                err.code = 'BID_EXCEEDS_MAX';
                throw err;
            }
            if (amount <= 0 || isNaN(amount)) {
                throw new Error("Bid amount must be a positive number.");
            }

            // Verify auction RUNNING
            const auction = db.prepare("SELECT * FROM auctions WHERE id = ?").get(auctionId);
            if (!auction || auction.status !== 'RUNNING') {
                throw new Error("Auction is not running");
            }
            const item = db.prepare("SELECT * FROM items WHERE id = ?").get(auction.item_id);

            // Verify amount
            const maxBid = db.prepare("SELECT MAX(amount) as max FROM bids WHERE auction_id = ?").get(auctionId);
            const currentMax = maxBid.max || item.start_price;

            if (amount <= currentMax) {
                throw new Error(`Bid must be higher than ${currentMax}`);
            }

            // Check if user already bid on this auction
            const existingBid = db.prepare("SELECT id FROM bids WHERE auction_id = ? AND user_id = ?").get(auctionId, userId);

            if (existingBid) {
                // Upsert: Update existing bid
                db.prepare("UPDATE bids SET amount = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?")
                    .run(amount, existingBid.id);
            } else {
                // Insert new bid
                db.prepare("INSERT INTO bids (auction_id, user_id, amount) VALUES (?, ?, ?)")
                    .run(auctionId, userId, amount);
            }

            // --- Auto-extension (LAST 5 SECONDS) ---
            let isExtended = false;
            let newEndsAt = auction.ends_at;

            if (auction.ends_at) {
                const now = new Date();
                const endsAtDate = new Date(auction.ends_at);
                const diffMs = endsAtDate - now;

                if (diffMs > 0 && diffMs <= 5000) {
                    // Extend by another 5 seconds from the current endsAt
                    const extendedDate = new Date(endsAtDate.getTime() + 5000);
                    newEndsAt = extendedDate.toISOString();
                    db.prepare("UPDATE auctions SET ends_at = ? WHERE id = ?").run(newEndsAt, auctionId);
                    isExtended = true;
                }
            }

            const user = db.prepare("SELECT name FROM users WHERE id = ?").get(userId);

            return {
                auctionId,
                userId,
                userName: user.name,
                amount,
                prevMax: currentMax,
                isExtended,
                newEndsAt
            };
        },
        getBids: (auctionId) => {
            return db.prepare(`
                SELECT b.*, u.name as userName 
                FROM bids b
                JOIN users u ON b.user_id = u.id
                WHERE b.auction_id = ? 
                ORDER BY b.amount DESC
            `).all(auctionId);
        },
        getHighestBid: (auctionId) => {
            return db.prepare(`
                SELECT b.*, u.name as userName 
                FROM bids b
                JOIN users u ON b.user_id = u.id
                WHERE b.auction_id = ? 
                ORDER BY b.amount DESC LIMIT 1
            `).get(auctionId);
        },
        // --- Statistics & Admin V2 ---
        getValidAuctions: () => {
            // Returns only the LATEST closed auction for each item.
            return db.prepare(`
                SELECT a.*, i.title, i.provider 
                FROM auctions a
                JOIN items i ON a.item_id = i.id
                WHERE a.status = 'CLOSED'
                AND a.id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
            `).all();
        },

        getTotalDonation: () => {
            // Sum of final_price of all valid closed auctions
            const rows = db.prepare(`
                SELECT SUM(final_price) as total
                FROM auctions
                WHERE status = 'CLOSED'
                AND id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
            `).get();
            return rows ? (rows.total || 0) : 0;
        },

        getAllUserStats: () => {
            // We need a list of users, and for each:
            // 1. Total Amount (Sum of valid wins)
            // 2. Won Items (List of titles)

            // Get all users
            const users = db.prepare("SELECT id, name FROM users").all();

            // Get all valid auctions
            const validAuctions = db.prepare(`
                SELECT a.*, i.title 
                FROM auctions a
                JOIN items i ON a.item_id = i.id
                WHERE a.status = 'CLOSED'
                AND a.id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
            `).all();

            // Map stats
            const userMap = {};
            users.forEach(u => {
                userMap[u.id] = { ...u, totalPayment: 0, wonItems: [] };
            });

            validAuctions.forEach(auction => {
                if (auction.winner_user_id && userMap[auction.winner_user_id]) {
                    userMap[auction.winner_user_id].totalPayment += auction.final_price;
                    userMap[auction.winner_user_id].wonItems.push({
                        title: auction.title,
                        price: auction.final_price,
                        date: auction.end_time
                    });
                }
            });

            return Object.values(userMap).sort((a, b) => b.totalPayment - a.totalPayment);
        },

        getUserRanking: () => {
            // Aggregate total donation by user (from valid closed auctions)
            // JOINs similar to getAllUserStats logic but aggregated in SQL preferably or same logic

            // Note: getAllUserStats already calculates valid totalPayment. 
            // We can reuse logic or write optimized SQL. 
            // Normalized stats logic is safer to keep consistent.
            // Let's use the same logic as getAllUserStats for consistency across endpoints.

            // However, for efficiency, let's try SQL.
            // SELECT user_id, SUM(final_price) ... FROM auctions ...

            const rows = db.prepare(`
                SELECT u.id, u.name, SUM(a.final_price) as totalDonation
                FROM auctions a
                JOIN users u ON a.winner_user_id = u.id
                WHERE a.status = 'CLOSED'
                AND a.id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
                GROUP BY u.id
                ORDER BY totalDonation DESC
            `).all();

            return rows;
        },

        getDonorRanking: () => {
            // Aggregate total donation by provider string (Donation King)
            // Note: We group by the 'provider' field in items table.
            return db.prepare(`
                SELECT i.provider as name, SUM(a.final_price) as totalAmount
                FROM auctions a
                JOIN items i ON a.item_id = i.id
                WHERE a.status = 'CLOSED'
                AND a.id IN (SELECT MAX(id) FROM auctions GROUP BY item_id)
                GROUP BY i.provider
                ORDER BY totalAmount DESC
            `).all();
        }
    };
};
