const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { ADMIN_PASSWORD, startTestServer } = require('./helpers');

// 1x1 transparent PNG
const PNG_DATA_URL =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let server;
let admin;

before(async () => {
    server = await startTestServer();
    admin = server.client();
    const login = await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    assert.equal(login.status, 200);
});

after(async () => {
    await server.close();
});

test('admin routes require an admin session', async () => {
    const guest = server.client();
    assert.equal((await guest('GET', '/api/admin/items')).status, 403);
    assert.equal((await guest('POST', '/api/admin/items', { title: 'x', provider: 'y', startPrice: 1 })).status, 403);
    assert.equal((await guest('GET', '/api/admin/export/settlement.csv')).status, 403);

    const wrong = await guest('POST', '/api/admin/login', { password: 'nope' });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.code, 'INVALID_PASSWORD');
});

test('participants can register before the bazaar opens, but cannot bid yet', async () => {
    const guest = server.client();
    const res = await guest('POST', '/api/public/enter', { name: '일찍온사람', pin: '1234' });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.name, '일찍온사람');
    const bid = await guest('POST', '/api/user/bids', { auctionId: 1, amount: 1000 });
    assert.equal(bid.status, 409);
    assert.equal(bid.data.code, 'BAZAAR_NOT_LIVE');
});

test('full flow: enter, bid as yourself only, win, settle', async () => {
    assert.equal((await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' })).status, 200);

    const created = await admin('POST', '/api/admin/items', { title: '무선 이어폰', provider: '박기부', startPrice: 10000 });
    assert.equal(created.status, 201);
    const itemId = created.data.item.id;

    const itemFields = { title: '무선 이어폰', provider: '박기부', startPrice: 10000 };
    const image = await admin('PUT', `/api/admin/items/${itemId}`, { ...itemFields, images: [PNG_DATA_URL] });
    assert.equal(image.status, 200);
    assert.match(image.data.item.imageUrl, /^\/uploads\/.+\.png$/);
    assert.deepEqual(image.data.item.images, [image.data.item.imageUrl]);
    assert.equal((await fetch(server.baseUrl + image.data.item.imageUrl)).status, 200);
    const badImage = await admin('PUT', `/api/admin/items/${itemId}`, { ...itemFields, images: ['data:text/html;base64,PGI+'] });
    assert.equal(badImage.data.code, 'IMAGE_INVALID');

    await admin('POST', '/api/admin/auction/standby', { itemId });
    const started = await admin('POST', '/api/admin/auction/start', { itemId });
    assert.equal(started.status, 200);
    const auctionId = started.data.auction.id;

    const alice = server.client();
    const bob = server.client();
    const aliceUser = (await alice('POST', '/api/public/enter', { name: '앨리스', pin: '1111' })).data.user;
    await bob('POST', '/api/public/enter', { name: '밥', pin: '2222' });

    // No session: no bid.
    const anonymous = await server.client()('POST', '/api/user/bids', { auctionId, amount: 10000 });
    assert.equal(anonymous.status, 401);

    // Bob tries to bid as Alice by sending her id: the server ignores it and uses his session.
    const spoofed = await bob('POST', '/api/user/bids', { auctionId, amount: 10000, userId: aliceUser.id });
    assert.equal(spoofed.status, 200);
    assert.equal(spoofed.data.bid.userName, '밥');

    const tooLow = await alice('POST', '/api/user/bids', { auctionId, amount: 10050 });
    assert.equal(tooLow.status, 409);
    assert.equal(tooLow.data.minAllowed, 10100);

    assert.equal((await alice('POST', '/api/user/bids', { auctionId, amount: 15000 })).status, 200);

    const state = (await alice('GET', '/api/public/state')).data;
    assert.equal(state.currentUser.name, '앨리스');
    assert.equal(state.activeAuction.bids[0].amount, 15000);
    assert.equal(typeof state.serverTime, 'number');

    await admin('POST', '/api/admin/auction/close', { itemId });
    const after = (await bob('GET', '/api/public/state')).data;
    assert.equal(after.activeAuction, null);
    assert.equal(after.lastResult.winner.name, '앨리스');
    assert.equal(after.totalDonation, 15000);

    const history = (await alice('GET', '/api/user/history')).data.history;
    assert.deepEqual(history.map((win) => [win.title, win.finalPrice, win.paid]), [['무선 이어폰', 15000, false]]);

    assert.equal((await admin('PUT', `/api/admin/users/${aliceUser.id}/paid`, { paid: true })).data.updated, 1);
    assert.equal((await alice('GET', '/api/user/history')).data.history[0].paid, true);

    const csv = await admin('GET', '/api/admin/export/settlement.csv');
    assert.equal(csv.status, 200);
    assert.match(csv.data, /앨리스,1,무선 이어폰\(15000\),15000,15000,0,입금 완료/);
});

test('winners can still get in after the bazaar ends, and wrong PINs are locked out', async () => {
    await admin('PUT', '/api/admin/bazaar/status', { status: 'ENDED' });

    const returning = server.client();
    const ok = await returning('POST', '/api/public/enter', { name: '앨리스', pin: '1111' });
    assert.equal(ok.status, 200);
    assert.equal((await returning('GET', '/api/user/history')).data.history.length, 1);
    assert.equal((await returning('POST', '/api/user/bids', { auctionId: 1, amount: 99999 })).status, 409);

    const attacker = server.client();
    for (let i = 0; i < 5; i++) {
        assert.equal((await attacker('POST', '/api/public/enter', { name: '밥', pin: '0000' })).status, 401);
    }
    const blocked = await attacker('POST', '/api/public/enter', { name: '밥', pin: '2222' });
    assert.equal(blocked.status, 429);
});

test('unknown API routes return JSON 404', async () => {
    const res = await server.client()('GET', '/api/nope');
    assert.equal(res.status, 404);
    assert.equal(res.data.code, 'NOT_FOUND');
});
