const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../src/db');
const { createModels } = require('../src/models');
const { createApp } = require('../src/app');

const ADMIN_PASSWORD = 'test-admin-password';

function createTestModels() {
    const db = openDatabase(':memory:');
    return { db, models: createModels(db) };
}

/** Puts an item on standby and starts its auction. Returns { item, auction }. */
function startAuction(models, input = {}) {
    const item = models.items.create({ title: '텀블러', provider: '김기부', startPrice: 1000, ...input });
    models.auctions.toggleStandby(item.id);
    const auction = models.auctions.start(item.id);
    return { item, auction };
}

/** A tiny HTTP client that keeps cookies, like a browser session. */
function createClient(baseUrl) {
    const cookies = new Map();
    return async function request(method, url, body) {
        const res = await fetch(baseUrl + url, {
            method,
            headers: {
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
        for (const cookie of res.headers.getSetCookie()) {
            const [pair] = cookie.split(';');
            const index = pair.indexOf('=');
            cookies.set(pair.slice(0, index), pair.slice(index + 1));
        }
        const text = await res.text();
        let data = text;
        try {
            data = JSON.parse(text);
        } catch {
            // not JSON (e.g. CSV)
        }
        return { status: res.status, data, headers: res.headers };
    };
}

/** Starts the real HTTP server on a random port with an in-memory database. */
async function startTestServer(configOverrides = {}) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bazaar-test-'));
    const db = openDatabase(':memory:');
    const config = {
        adminPassword: ADMIN_PASSWORD,
        sessionSecret: 'test-secret',
        uploadDir: path.join(tmpDir, 'uploads'),
        publicDir: path.join(tmpDir, 'public'),
        defaults: {},
        ...configOverrides,
    };
    const application = createApp({ config, db });
    await new Promise((resolve) => application.server.listen(0, resolve));
    const baseUrl = `http://127.0.0.1:${application.server.address().port}`;

    return {
        baseUrl,
        uploadDir: config.uploadDir,
        models: application.models,
        client: () => createClient(baseUrl),
        async close() {
            await application.stop();
            db.close();
            fs.rmSync(tmpDir, { recursive: true, force: true });
        },
    };
}

module.exports = { ADMIN_PASSWORD, createTestModels, startAuction, startTestServer };
