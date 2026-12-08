const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ADMIN_PASSWORD, startTestServer } = require('./helpers');

const register = (client, name) => client('POST', '/api/public/register', { name, pin: '1234', registrationType: 'PARTICIPANT' });

test('likes are per account, counted for everyone and listed for the liker', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const first = server.models.items.create({ title: '첫 물품', provider: '김기부', startPrice: 1000 });
    const second = server.models.items.create({ title: '둘째 물품', provider: '김기부', startPrice: 1000 });

    const guest = server.client();
    assert.equal((await guest('PUT', `/api/user/items/${first.id}/like`)).status, 401);
    assert.equal((await guest('GET', '/api/user/items/liked')).status, 401);

    const alice = server.client();
    const bob = server.client();
    await register(alice, '앨리스');
    await register(bob, '밥');

    assert.deepEqual((await alice('PUT', `/api/user/items/${first.id}/like`)).data, { itemId: first.id, liked: true, likeCount: 1 });
    // Liking twice is idempotent.
    assert.equal((await alice('PUT', `/api/user/items/${first.id}/like`)).data.likeCount, 1);
    assert.equal((await bob('PUT', `/api/user/items/${first.id}/like`)).data.likeCount, 2);
    assert.equal((await alice('PUT', '/api/user/items/9999/like')).status, 404);

    const byId = (items) => Object.fromEntries(items.map((item) => [item.id, item]));
    const publicForAlice = byId((await alice('GET', '/api/public/items')).data.items);
    assert.equal(publicForAlice[first.id].likeCount, 2);
    assert.equal(publicForAlice[first.id].liked, true);
    assert.equal(publicForAlice[second.id].liked, false);
    const publicForGuest = byId((await guest('GET', '/api/public/items')).data.items);
    assert.equal(publicForGuest[first.id].likeCount, 2);
    assert.equal(publicForGuest[first.id].liked, false);

    const liked = (await alice('GET', '/api/user/items/liked')).data;
    assert.deepEqual(liked.items.map((item) => item.id), [first.id]);
    assert.equal(liked.nextCursor, null);

    assert.deepEqual((await alice('DELETE', `/api/user/items/${first.id}/like`)).data, { itemId: first.id, liked: false, likeCount: 1 });
    assert.deepEqual((await alice('GET', '/api/user/items/liked')).data.items, []);
});

test('liked list paginates and deleting an item removes its likes', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const items = [1, 2, 3].map((n) => server.models.items.create({ title: `물품 ${n}`, provider: '김기부', startPrice: 1000 }));
    const alice = server.client();
    await register(alice, '앨리스');
    for (const item of items) await alice('PUT', `/api/user/items/${item.id}/like`);

    const page1 = (await alice('GET', '/api/user/items/liked?limit=2')).data;
    assert.deepEqual(page1.items.map((item) => item.id), [items[2].id, items[1].id]);
    const page2 = (await alice('GET', `/api/user/items/liked?limit=2&cursor=${page1.nextCursor}`)).data;
    assert.deepEqual(page2.items.map((item) => item.id), [items[0].id]);
    assert.equal(page2.nextCursor, null);

    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    assert.equal((await admin('DELETE', `/api/admin/items/${items[1].id}`)).status, 200);
    assert.deepEqual((await alice('GET', '/api/user/items/liked')).data.items.map((item) => item.id), [items[2].id, items[0].id]);
});
