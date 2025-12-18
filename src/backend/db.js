
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Ensure data directory exists (should be handled by Docker, but safe check)
const dbPath = process.env.DB_PATH || path.join(__dirname, 'bazaar.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

console.log(`Connecting to database at ${dbPath}`);
const db = new Database(dbPath, { verbose: console.log });
db.pragma('journal_mode = WAL');

// Initialize Tables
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
        status TEXT DEFAULT 'NONE', -- NONE, RUNNING, CLOSED
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS bids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER,
        user_name TEXT,
        amount INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(item_id) REFERENCES items(id)
    );
`;

db.exec(initSql);

// Seed Initial Config if not exists
const seedConfig = db.transaction(() => {
    const getConfig = db.prepare("SELECT value FROM config WHERE key = ?");

    // Bazaar Start Time (Default: Now + 24h, or as needed)
    if (!getConfig.get('BAZAAR_START_TIME')) {
        const defaultStart = new Date();
        defaultStart.setHours(defaultStart.getHours() + 24);
        db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run('BAZAAR_START_TIME', defaultStart.toISOString());
    }

    // Bazaar Status (SCHEDULED, LIVE, ENDED)
    if (!getConfig.get('BAZAAR_STATUS')) {
        db.prepare("INSERT INTO config (key, value) VALUES (?, ?)").run('BAZAAR_STATUS', 'SCHEDULED');
    }
});

seedConfig();

module.exports = db;
