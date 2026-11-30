const path = require('path');

// Load .env from the repository root first, then from backend/ (if present).
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const WEAK_ADMIN_PASSWORDS = new Set(['admin', 'admin1234', 'change-me', 'password']);
const DEV_ADMIN_PASSWORD = 'admin1234';

function loadConfig(env = process.env) {
    const isProduction = env.NODE_ENV === 'production';
    const dbPath = env.DB_PATH || path.resolve(__dirname, '../data/bazaar.db');

    const config = {
        isProduction,
        port: parseInt(env.PORT, 10) || 3000,
        dbPath,
        uploadDir: env.UPLOAD_DIR || path.join(path.dirname(dbPath), 'uploads'),
        publicDir: env.PUBLIC_DIR || path.resolve(__dirname, '../public'),
        adminPassword: env.ADMIN_PASSWORD || (isProduction ? '' : DEV_ADMIN_PASSWORD),
        // Optional. When empty, a random secret is generated once and stored in the database.
        sessionSecret: env.SESSION_SECRET || '',
        debugSql: env.DEBUG_SQL === 'true',
        // Fallbacks used until an admin saves the values in the dashboard.
        defaults: {
            eventTitle: env.EVENT_TITLE || '연말 자선 바자회',
            beneficiary: env.BENEFICIARY || '',
            bankName: env.BANK_NAME || '',
            bankAccount: env.BANK_ACCOUNT || '',
            bankHolder: env.BANK_HOLDER || '',
        },
    };

    if (isProduction && (!config.adminPassword || WEAK_ADMIN_PASSWORDS.has(config.adminPassword))) {
        throw new Error(
            'ADMIN_PASSWORD is missing or too weak. Set a strong ADMIN_PASSWORD in your .env file before starting in production.'
        );
    }

    return config;
}

module.exports = { loadConfig };
