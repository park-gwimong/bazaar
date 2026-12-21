const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ADMIN_PASSWORD, startTestServer } = require('./helpers');
const { MAX_IMAGE_BYTES } = require('../src/constants');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const registration = (name, extra = {}) => ({ name, pin: '1234', registrationType: 'DONOR', donationMode: 'BENEFICIARY', ...extra });
const itemInput = { title: '직접 등록한 물품', startPrice: 1000, category: '생활', description: '새 물품이에요.' };

test('item self registration requires an account linked to a donor and unlinking revokes access', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const guest = server.client();
    assert.equal((await guest('GET', '/api/user/items')).status, 401);
    assert.equal((await guest('POST', '/api/user/items', itemInput)).status, 401);
    const legacy = server.models.donors.findOrCreate('기존 기부자');
    const person = server.client();
    const user = (await person('POST', '/api/public/register', registration(legacy.name, { registrationType: 'PARTICIPANT' }))).data.user;
    assert.equal((await person('POST', '/api/user/items', { ...itemInput, donorId: legacy.id, provider: legacy.name, images: [PNG] })).data.code, 'DONOR_REQUIRED');
    assert.equal((await person('GET', `/api/user/items?donorId=${legacy.id}`)).status, 403);
    assert.equal(server.models.items.listWithResults().length, 0);
    assert.equal(fs.readdirSync(server.uploadDir).length, 0);
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    assert.equal((await admin('PUT', `/api/admin/donors/${legacy.id}/owner`, { userId: user.id })).status, 200);
    const created = await person('POST', '/api/user/items', itemInput);
    assert.equal(created.status, 201);
    assert.equal(created.data.item.donorId, legacy.id);
    await admin('PUT', `/api/admin/donors/${legacy.id}/owner`, { userId: null });
    assert.equal((await person('GET', '/api/user/items')).status, 403);
    assert.equal((await person('POST', '/api/user/items', itemInput)).status, 403);
    assert.equal(server.models.items.listWithResults().length, 1);
});

test('donor items always belong to the session donor and ignore injected ownership, image paths and auction state', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    await person('POST', '/api/public/register', registration('직접 등록 기부자'));
    const donor = (await person('GET', '/api/user/donor')).data.donor;
    const other = server.models.donors.create({ name: '다른 기부자', donationMode: 'BENEFICIARY' });
    const previous = server.models.items.create({ ...itemInput, donorId: other.id });
    const created = await person('POST', '/api/user/items', {
        ...itemInput, id: previous.id, donorId: other.id, provider: other.name, userId: 9999,
        status: 'RUNNING', image_path: '../../private.db', imageUrl: '/uploads/not-owned.jpg', bankAccount: { account: 'ignored' },
    });
    assert.equal(created.status, 201);
    assert.notEqual(created.data.item.id, previous.id);
    assert.equal(created.data.item.donorId, donor.id);
    assert.equal(created.data.item.provider, donor.name);
    assert.equal(created.data.item.status, 'NONE');
    assert.equal(created.data.item.imageUrl, null);
    assert.equal(server.models.auctions.getActive(), null);
    assert.deepEqual(server.models.items.get(previous.id), previous);
    const own = await person('GET', `/api/user/items?donorId=${other.id}&userId=9999`);
    assert.deepEqual(own.data.items.map((item) => item.id), [created.data.item.id]);
    assert.equal(own.data.nextCursor, null);
    assert.equal((await person('PUT', `/api/admin/items/${previous.id}`, itemInput)).status, 403);
    assert.equal((await person('DELETE', `/api/admin/items/${previous.id}`)).status, 403);
    assert.equal((await person('POST', '/api/admin/auction/start', { itemId: created.data.item.id })).status, 403);
    const publicList = (await server.client()('GET', '/api/public/items')).data.items;
    assert.equal(publicList[0].id, created.data.item.id);
    assert.equal(publicList[0].bankAccount, undefined);
    assert.equal(publicList[0].ownerUserId, undefined);
});

test('own-item cursor pagination stays scoped to the donor and includes administrator-registered items', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    await person('POST', '/api/public/register', registration('페이지 기부자'));
    const donor = (await person('GET', '/api/user/donor')).data.donor;
    const other = server.models.donors.create({ name: '외부 기부자', donationMode: 'BENEFICIARY' });
    const ids = [];
    for (let i = 0; i < 7; i++) {
        ids.push(server.models.items.create({ ...itemInput, title: `내 물품 ${i}`, donorId: donor.id }).id);
        server.models.items.create({ ...itemInput, title: `타인 물품 ${i}`, donorId: other.id });
    }
    const first = (await person('GET', '/api/user/items?limit=5')).data;
    assert.deepEqual(first.items.map((item) => item.id), ids.slice(-5).reverse());
    const second = (await person('GET', `/api/user/items?limit=5&cursor=${first.nextCursor}`)).data;
    assert.deepEqual(second.items.map((item) => item.id), ids.slice(0, 2).reverse());
    assert.equal(second.nextCursor, null);
    const exact = (await person('GET', '/api/user/items?limit=7')).data;
    assert.equal(exact.items.length, 7);
    assert.equal(exact.nextCursor, null);
    assert.equal((await person('GET', '/api/user/items?cursor=1')).data.items.length, 0);
});

test('photo and item are saved together; invalid images or item input leave no row or orphan file', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    await person('POST', '/api/public/register', registration('사진 기부자'));
    const created = await person('POST', '/api/user/items', { ...itemInput, images: [PNG] });
    assert.equal(created.status, 201);
    assert.match(created.data.item.imageUrl, /^\/uploads\/[a-z0-9-]+\.png$/);
    const image = await fetch(server.baseUrl + created.data.item.imageUrl);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.equal(fs.readdirSync(server.uploadDir).length, 1);
    for (const [input, errorCode] of [
        [{ ...itemInput, images: ['data:image/png;base64,YWJj'] }, 'IMAGE_INVALID'],
        [{ ...itemInput, images: ['data:text/html;base64,PGI+'] }, 'IMAGE_INVALID'],
        [{ ...itemInput, title: ' ', images: [PNG] }, 'ITEM_TITLE_REQUIRED'],
        [{ ...itemInput, startPrice: -1, images: [PNG] }, 'ITEM_PRICE_INVALID'],
    ]) {
        assert.equal((await person('POST', '/api/user/items', input)).data.code, errorCode);
        assert.equal(server.models.items.listWithResults().length, 1);
        assert.equal(fs.readdirSync(server.uploadDir).length, 1);
    }
    const large = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(large);
    const result = await person('POST', '/api/user/items', { ...itemInput, images: ['data:image/png;base64,' + large.toString('base64')] });
    assert.equal(result.data.code, 'IMAGE_TOO_LARGE');
    assert.equal(fs.readdirSync(server.uploadDir).length, 1);
    assert.equal(server.models.items.listWithResults().length, 1);
});

test('self-registered items retain the normal auction, donor destination and settlement flow', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const donorClient = server.client();
    const bankAccount = { bank: '기부은행', account: 'SELF-ITEM-ACCOUNT', holder: '기부자' };
    await donorClient('POST', '/api/public/register', registration('물품 기부자', { donationMode: 'SELF', bankAccount }));
    const item = (await donorClient('POST', '/api/user/items', itemInput)).data.item;
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    assert.equal((await admin('GET', '/api/admin/items')).data.items[0].id, item.id);
    await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' });
    await admin('POST', '/api/admin/auction/standby', { itemId: item.id });
    assert.equal((await donorClient('GET', '/api/user/items')).data.items[0].status, 'STANDBY');
    const auction = (await admin('POST', '/api/admin/auction/start', { itemId: item.id })).data.auction;
    assert.equal((await donorClient('GET', '/api/user/items')).data.items[0].status, 'RUNNING');
    const buyer = server.client();
    await buyer('POST', '/api/public/register', registration('물품 낙찰자', { registrationType: 'PARTICIPANT' }));
    await buyer('POST', '/api/user/bids', { auctionId: auction.id, amount: 2000 });
    await admin('POST', '/api/admin/auction/close', { itemId: item.id });
    assert.equal((await donorClient('GET', '/api/user/items')).data.items[0].status, 'CLOSED');
    const history = (await buyer('GET', '/api/user/history')).data.history;
    assert.equal(history[0].provider, '물품 기부자');
    assert.deepEqual(history[0].donor.bankAccount, bankAccount);
    const blocked = await admin('PUT', `/api/admin/settlement/${auction.id}/paid`, { paid: true });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.code, 'CONFIRMER_REQUIRED');
    assert.equal((await buyer('GET', '/api/user/history')).data.history[0].paid, false);
    const confirmed = await donorClient('PUT', '/api/user/settlement/paid', { auctionIds: [auction.id], paid: true });
    assert.equal(confirmed.status, 200);
    assert.deepEqual(confirmed.data, { updated: 1 });
    assert.equal((await buyer('GET', '/api/user/history')).data.history[0].paid, true);
    assert.equal((await donorClient('GET', '/api/user/items')).data.items[0].bankAccount, undefined);
});

test('administrators edit and delete items registered by any donor, except while the auction is running', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    await person('POST', '/api/public/register', registration('관리 대상 기부자'));
    const donor = (await person('GET', '/api/user/donor')).data.donor;
    const item = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG] })).data.item;
    const kept = (await person('POST', '/api/user/items', { ...itemInput, title: '경매할 물품' })).data.item;
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });

    const edited = await admin('PUT', `/api/admin/items/${item.id}`, {
        title: '관리자가 고친 물품', startPrice: 5000, category: '도서', description: '관리자 수정', donorId: donor.id,
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.item.title, '관리자가 고친 물품');
    assert.equal(edited.data.item.startPrice, 5000);
    assert.equal(edited.data.item.donorId, donor.id, 'the item still belongs to the donor');
    assert.equal(edited.data.item.imageUrl, item.imageUrl);
    const own = (await person('GET', '/api/user/items')).data.items.find((row) => row.id === item.id);
    assert.equal(own.title, '관리자가 고친 물품', 'the donor sees the administrator edit');

    assert.equal(fs.readdirSync(server.uploadDir).length, 1);
    assert.equal((await admin('DELETE', `/api/admin/items/${item.id}`)).status, 200);
    assert.equal(server.models.items.get(item.id), null);
    assert.equal(fs.readdirSync(server.uploadDir).length, 0, 'the donor photo is removed with the item');
    assert.deepEqual((await person('GET', '/api/user/items')).data.items.map((row) => row.id), [kept.id]);

    await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' });
    await admin('POST', '/api/admin/auction/standby', { itemId: kept.id });
    await admin('POST', '/api/admin/auction/start', { itemId: kept.id });
    assert.equal((await admin('DELETE', `/api/admin/items/${kept.id}`)).data.code, 'ITEM_RUNNING');
    assert.equal((await admin('PUT', `/api/admin/items/${kept.id}`, { ...itemInput, startPrice: 9000, donorId: donor.id })).data.code, 'ITEM_PRICE_LOCKED');
    assert.notEqual(server.models.items.get(kept.id), null);
});

test('donors edit and delete only their own items that are not yet queued for auction', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    await person('POST', '/api/public/register', registration('수정 기부자'));
    const donor = (await person('GET', '/api/user/donor')).data.donor;
    const other = server.models.donors.create({ name: '남의 기부자', donationMode: 'BENEFICIARY' });
    const foreign = server.models.items.create({ ...itemInput, donorId: other.id });
    const item = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG] })).data.item;
    const firstImage = item.imageUrl;

    assert.equal((await server.client()('PUT', `/api/user/items/${item.id}`, itemInput)).status, 401);
    assert.equal((await person('PUT', `/api/user/items/${foreign.id}`, itemInput)).status, 404);
    assert.equal((await person('DELETE', `/api/user/items/${foreign.id}`)).status, 404);
    assert.equal((await person('PUT', '/api/user/items/abc', itemInput)).status, 404);
    assert.deepEqual(server.models.items.get(foreign.id), foreign);

    const edited = await person('PUT', `/api/user/items/${item.id}`, {
        title: '고친 물품', startPrice: 3000, category: '도서', description: '설명 수정',
        donorId: other.id, provider: other.name, status: 'RUNNING',
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.item.title, '고친 물품');
    assert.equal(edited.data.item.startPrice, 3000);
    assert.equal(edited.data.item.donorId, donor.id);
    assert.equal(edited.data.item.status, 'NONE');
    assert.equal(edited.data.item.imageUrl, firstImage, 'photo is kept when not sent');
    assert.equal((await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, title: ' ' })).data.code, 'ITEM_TITLE_REQUIRED');
    assert.equal((await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, title: ' ', images: [PNG] })).data.code, 'ITEM_TITLE_REQUIRED');
    assert.equal(fs.readdirSync(server.uploadDir).length, 1, 'failed edit leaves no orphan file');

    const replaced = (await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, images: [PNG] })).data.item;
    assert.notEqual(replaced.imageUrl, firstImage);
    assert.equal(fs.readdirSync(server.uploadDir).length, 1, 'previous photo is removed');
    const cleared = (await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, images: [] })).data.item;
    assert.equal(cleared.imageUrl, null);
    assert.equal(fs.readdirSync(server.uploadDir).length, 0);

    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' });
    await admin('POST', '/api/admin/auction/standby', { itemId: item.id });
    assert.equal((await person('PUT', `/api/user/items/${item.id}`, itemInput)).data.code, 'ITEM_LOCKED');
    assert.equal((await person('DELETE', `/api/user/items/${item.id}`)).data.code, 'ITEM_LOCKED');
    await admin('POST', '/api/admin/auction/standby', { itemId: item.id });

    await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, images: [PNG] });
    assert.equal(fs.readdirSync(server.uploadDir).length, 1);
    assert.equal((await person('DELETE', `/api/user/items/${item.id}`)).status, 200);
    assert.equal(server.models.items.get(item.id), null);
    assert.equal(fs.readdirSync(server.uploadDir).length, 0);
    assert.equal((await person('DELETE', `/api/user/items/${item.id}`)).status, 404);
});
