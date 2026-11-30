const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { migrate } = require('./migrations');

/**
 * Opens (and migrates) the SQLite database.
 * Pass ':memory:' for an isolated in-memory database (used by tests).
 */
function openDatabase(dbPath, { debugSql = false } = {}) {
    if (dbPath !== ':memory:') {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    const db = new Database(dbPath, debugSql ? { verbose: console.log } : {});
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    migrate(db);
    return db;
}

module.exports = { openDatabase };
