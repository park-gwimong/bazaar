
module.exports = (db) => {
    return {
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
                db.prepare("INSERT INTO users (name) VALUES (?)").run(name);
                return { success: true };
            } catch (err) {
                if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
                    return { success: false, error: 'Name already exists' };
                }
                throw err;
            }
        },

        // --- Items ---
        createItem: (title, startPrice, provider) => {
            return db.prepare("INSERT INTO items (title, start_price, provider) VALUES (?, ?, ?)")
                .run(title, startPrice, provider);
        },
        getItems: () => {
            return db.prepare("SELECT * FROM items ORDER BY id DESC").all();
        },
        getItem: (id) => {
            return db.prepare("SELECT * FROM items WHERE id = ?").get(id);
        },
        updateItemStatus: (id, status) => {
            db.prepare("UPDATE items SET status = ? WHERE id = ?").run(status, id);
        },
        stopOtherAuctions: () => {
            db.prepare("UPDATE items SET status = 'CLOSED' WHERE status = 'RUNNING'").run();
        },

        // --- Bids ---
        addBid: (itemId, userName, amount) => {
            // Verify item is RUNNING
            const item = db.prepare("SELECT * FROM items WHERE id = ?").get(itemId);
            if (!item || item.status !== 'RUNNING') {
                throw new Error("Auction is not running");
            }

            // Verify amount > current max
            const maxBid = db.prepare("SELECT MAX(amount) as max FROM bids WHERE item_id = ?").get(itemId);
            const currentMax = maxBid.max || item.start_price;

            if (amount <= currentMax) {
                throw new Error(`Bid must be higher than ${currentMax}`);
            }

            db.prepare("INSERT INTO bids (item_id, user_name, amount) VALUES (?, ?, ?)")
                .run(itemId, userName, amount);

            return { itemId, userName, amount, prevMax: currentMax };
        },
        getBids: (itemId) => {
            return db.prepare("SELECT * FROM bids WHERE item_id = ? ORDER BY amount DESC").all(itemId);
        },
        getHighestBid: (itemId) => {
            return db.prepare("SELECT * FROM bids WHERE item_id = ? ORDER BY amount DESC LIMIT 1").get(itemId);
        }
    };
};
