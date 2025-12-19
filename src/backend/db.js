
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'bazaar.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

console.log(`Connecting to database at ${dbPath}`);
const db = new Database(dbPath, { verbose: console.log });
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON'); // Enforce Foreign Keys

// Initialize Tables (V2)
const initSql = `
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
        status TEXT DEFAULT 'NONE', -- Status cache: NONE, RUNNING, CLOSED
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- New Table for V2: Auctions
    CREATE TABLE IF NOT EXISTS auctions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        status TEXT DEFAULT 'RUNNING', -- RUNNING, CLOSED
        start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        end_time DATETIME,
        ends_at DATETIME, -- Timer end timestamp
        winner_user_id INTEGER,
        final_price INTEGER,
        FOREIGN KEY(item_id) REFERENCES items(id),
        FOREIGN KEY(winner_user_id) REFERENCES users(id)
    );

    -- V2 Bids (We create a new one if schema differs, but for simplicity in this script we try to create IF NOT EXISTS)
    -- If 'item_id' column exists from V1, this might fail or live alongside.
    -- Strict V2 requirement: bids must link to auction_id.
    -- Strategy: We'll rename old bids table if it exists and doesn't have auction_id.
    
    CREATE TABLE IF NOT EXISTS bids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        auction_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        amount INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(auction_id) REFERENCES auctions(id),
        FOREIGN KEY(user_id) REFERENCES users(id)
    );
`;

// Simple Migration: Check if 'bids' has 'auction_id'
try {
    const bidsInfo = db.pragma('table_info(bids)');
    const hasAuctionId = bidsInfo.some(col => col.name === 'auction_id');

    if (bidsInfo.length > 0 && !hasAuctionId) {
        console.log("Migrating V1 bids table to bids_v1_backup...");
        db.exec("ALTER TABLE bids RENAME TO bids_v1_backup");
    }

    // Migration: Check if 'auctions' has 'ends_at'
    const auctionsInfo = db.pragma('table_info(auctions)');
    const hasEndsAt = auctionsInfo.some(col => col.name === 'ends_at');
    if (auctionsInfo.length > 0 && !hasEndsAt) {
        console.log("Adding ends_at column to auctions table...");
        db.exec("ALTER TABLE auctions ADD COLUMN ends_at DATETIME");
    }
} catch (e) {
    console.error("Migration check failed or not needed", e);
}

db.exec(initSql);

// Seed Initial Config
const seedConfig = db.transaction(() => {
    const getConfig = db.prepare("SELECT value FROM config WHERE key = ?");

    if (!getConfig.get('BAZAAR_START_TIME')) {
        const defaultStart = new Date();
        defaultStart.setHours(defaultStart.getHours() + 24);
        db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run('BAZAAR_START_TIME', defaultStart.toISOString());
    }

    if (!getConfig.get('BAZAAR_STATUS')) {
        db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run('BAZAAR_STATUS', 'SCHEDULED');
    }

    if (!getConfig.get('AUCTION_DURATION')) {
        db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run('AUCTION_DURATION', '120');
    }
});

seedConfig();

module.exports = db;
