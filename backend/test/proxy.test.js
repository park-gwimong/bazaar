const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ADMIN_PASSWORD, startTestServer } = require('./helpers');

async function login(server, forwardedFor, password = ADMIN_PASSWORD) {
    return fetch(`${server.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-Proto': 'https',
            'X-Forwarded-For': forwardedFor,
        },
        body: JSON.stringify({ password }),
    });
}

test('HTTPS proxy sessions use secure cookies and remain authenticated', async (t) => {
    const server = await startTestServer({ trustProxy: 1 });
    t.after(() => server.close());
    const response = await login(server, '192.0.2.1');
    assert.equal(response.status, 200);
    const cookies = response.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    for (const cookie of cookies) {
        assert.match(cookie, /; secure/i);
        assert.match(cookie, /; httponly/i);
    }
    const authenticated = await fetch(`${server.baseUrl}/api/admin/items`, {
        headers: {
            Cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
            'X-Forwarded-Proto': 'https',
        },
    });
    assert.equal(authenticated.status, 200);
});

test('direct HTTP deployment does not trust forwarded HTTPS headers', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const response = await login(server, '192.0.2.1');
    assert.equal(response.status, 200);
    const cookies = response.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    for (const cookie of cookies) assert.doesNotMatch(cookie, /; secure/i);
});

test('proxy login limits apply per client and ignore extra forwarded addresses', async (t) => {
    const server = await startTestServer({ trustProxy: 1 });
    t.after(() => server.close());
    for (let attempt = 0; attempt < 10; attempt += 1) {
        assert.equal((await login(server, '192.0.2.1', 'incorrect')).status, 401);
    }
    assert.equal((await login(server, '192.0.2.99, 192.0.2.1')).status, 429);
    assert.equal((await login(server, '192.0.2.2')).status, 200);
});
