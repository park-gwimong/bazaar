/**
 * Schema migrations, applied in order. The applied count is stored in SQLite's `user_version`.
 * Never edit a released migration: append a new one instead.
 */

const hasTable = (db, table) =>
    !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);

const hasColumn = (db, table, column) =>
    db.pragma(`table_info(${table})`).some((col) => col.name === column);

const addColumnIfMissing = (db, table, column, definition) => {
    if (!hasColumn(db, table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
};

const migrations = [
    // 1. Baseline. Idempotent so databases created before migrations existed are adopted as-is.
    function baseline(db) {
        if (hasTable(db, 'bids') && !hasColumn(db, 'bids', 'auction_id')) {
            db.exec('ALTER TABLE bids RENAME TO bids_v1_backup');
        }

        db.exec(`
            CREATE TABLE IF NOT EXISTS config (
                key TEXT PRIMARY KEY,
                value TEXT
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                start_price INTEGER NOT NULL,
                provider TEXT NOT NULL,
                status TEXT DEFAULT 'NONE',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS auctions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id INTEGER NOT NULL,
                status TEXT DEFAULT 'RUNNING',
                start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
                end_time DATETIME,
                ends_at DATETIME,
                winner_user_id INTEGER,
                final_price INTEGER,
                FOREIGN KEY(item_id) REFERENCES items(id),
                FOREIGN KEY(winner_user_id) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS bids (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                auction_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                amount INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(auction_id) REFERENCES auctions(id),
                FOREIGN KEY(user_id) REFERENCES users(id)
            );
        `);

        addColumnIfMissing(db, 'items', 'category', 'TEXT');
        addColumnIfMissing(db, 'auctions', 'ends_at', 'DATETIME');
    },

    // 2. PIN login, item description/image, payment tracking, indexes.
    function identityAndSettlement(db) {
        addColumnIfMissing(db, 'users', 'pin_hash', 'TEXT');
        addColumnIfMissing(db, 'items', 'description', 'TEXT');
        addColumnIfMissing(db, 'items', 'image_path', 'TEXT');
        addColumnIfMissing(db, 'auctions', 'paid_at', 'DATETIME');

        db.exec(`
            UPDATE items SET status = 'NONE' WHERE status IS NULL;

            CREATE INDEX IF NOT EXISTS idx_bids_auction_amount ON bids(auction_id, amount DESC);
            CREATE INDEX IF NOT EXISTS idx_auctions_item ON auctions(item_id);
            CREATE INDEX IF NOT EXISTS idx_auctions_status ON auctions(status);
        `);
    },

    // 3. Register item donors and link existing provider names without losing auction history.
    function registeredDonors(db) {
        db.exec(`
            CREATE TABLE donors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
        addColumnIfMissing(db, 'items', 'donor_id', 'INTEGER REFERENCES donors(id)');
        db.exec(`
            INSERT INTO donors (name)
            SELECT DISTINCT TRIM(provider) FROM items WHERE TRIM(provider) <> '';
            UPDATE items SET donor_id = (SELECT id FROM donors WHERE name = TRIM(items.provider));
            UPDATE items SET provider = (SELECT name FROM donors WHERE id = items.donor_id) WHERE donor_id IS NOT NULL;
            CREATE INDEX idx_items_donor ON items(donor_id);
        `);
    },

    // 4. Each donor chooses their own destination. Existing donors need individual setup.
    function donorDonationDetails(db) {
        addColumnIfMissing(db, 'donors', 'donation_mode', "TEXT CHECK(donation_mode IN ('SELF', 'BENEFICIARY'))");
        addColumnIfMissing(db, 'donors', 'beneficiary', "TEXT NOT NULL DEFAULT ''");
        addColumnIfMissing(db, 'donors', 'bank_name', "TEXT NOT NULL DEFAULT ''");
        addColumnIfMissing(db, 'donors', 'bank_account', "TEXT NOT NULL DEFAULT ''");
        addColumnIfMissing(db, 'donors', 'bank_holder', "TEXT NOT NULL DEFAULT ''");
    },

    // 5. Self-service donors belong to an authenticated account. Legacy donors stay unclaimed.
    function donorOwnership(db) {
        addColumnIfMissing(db, 'donors', 'owner_user_id', 'INTEGER REFERENCES users(id)');
        db.exec('CREATE UNIQUE INDEX idx_donors_owner ON donors(owner_user_id)');
    },

    // 6. Participants like items. A like disappears with its item.
    function itemLikes(db) {
        db.exec(`
            CREATE TABLE item_likes (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (user_id, item_id)
            );
            CREATE INDEX idx_item_likes_item ON item_likes(item_id);
        `);
    },

    // 7. Items carry several photos in order; the first is the cover. The single photo moves over.
    function itemImages(db) {
        db.exec(`
            CREATE TABLE item_images (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
                file_name TEXT NOT NULL,
                position INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX idx_item_images_item ON item_images(item_id, position);
            INSERT INTO item_images (item_id, file_name, position)
            SELECT id, image_path, 0 FROM items WHERE TRIM(COALESCE(image_path, '')) <> '';
            ALTER TABLE items DROP COLUMN image_path;
        `);
    },

    // 8. Existing confirmations with no recorded user were made by the admin.
    function settlementReports(db) {
        addColumnIfMissing(db, 'auctions', 'payment_reported_at', 'DATETIME');
        addColumnIfMissing(db, 'auctions', 'payment_returned_at', 'DATETIME');
        addColumnIfMissing(db, 'auctions', 'paid_by_user_id', 'INTEGER REFERENCES users(id)');
    },
];

function migrate(db) {
    const current = db.pragma('user_version', { simple: true });
    for (let version = current; version < migrations.length; version++) {
        db.transaction(() => {
            migrations[version](db);
            db.pragma(`user_version = ${version + 1}`);
        })();
    }
    return migrations.length;
}

module.exports = { migrate, migrations };
