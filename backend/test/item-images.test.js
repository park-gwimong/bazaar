const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Database = require('better-sqlite3');
const { ADMIN_PASSWORD, startTestServer } = require('./helpers');
const { migrate, migrations } = require('../src/db/migrations');
const { createModels } = require('../src/models');
const { MAX_ITEM_IMAGES } = require('../src/constants');

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const itemInput = { title: '사진 많은 물품', startPrice: 1000, category: '생활', description: '여러 각도에서 찍었어요.' };
const registration = (name) => ({ name, pin: '1234', registrationType: 'DONOR', donationMode: 'BENEFICIARY' });
const uploads = (server) => fs.readdirSync(server.uploadDir).sort();
const fileOf = (url) => url.replace('/uploads/', '');

async function donorClient(server, name = '사진 기부자') {
    const person = server.client();
    await person('POST', '/api/public/register', registration(name));
    return person;
}

test('donors register several photos in order; the first is the cover', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = await donorClient(server);

    const created = await person('POST', '/api/user/items', { ...itemInput, images: [PNG, PNG, PNG] });
    assert.equal(created.status, 201);
    const { item } = created.data;
    assert.equal(item.images.length, 3);
    assert.equal(new Set(item.images).size, 3);
    assert.equal(item.imageUrl, item.images[0]);
    assert.deepEqual(uploads(server), item.images.map(fileOf).sort());
    for (const url of item.images) assert.equal((await fetch(server.baseUrl + url)).status, 200);

    const listed = (await server.client()('GET', '/api/public/items')).data.items[0];
    assert.deepEqual(listed.images, item.images);
});

test('editing keeps, reorders, adds and removes photos and deletes files no longer used', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = await donorClient(server);
    const item = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG, PNG, PNG] })).data.item;
    const [first, second, third] = item.images;

    const untouched = (await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, title: '제목만 수정' })).data.item;
    assert.deepEqual(untouched.images, item.images, 'photos stay when `images` is not sent');

    const reordered = (await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, images: [third, first, PNG] })).data.item;
    assert.equal(reordered.images[0], third);
    assert.equal(reordered.imageUrl, third);
    assert.equal(reordered.images[1], first);
    assert.ok(!reordered.images.includes(second));
    assert.deepEqual(uploads(server), reordered.images.map(fileOf).sort(), 'the dropped photo file is deleted');

    const cleared = (await person('PUT', `/api/user/items/${item.id}`, { ...itemInput, images: [] })).data.item;
    assert.deepEqual(cleared.images, []);
    assert.equal(cleared.imageUrl, null);
    assert.deepEqual(uploads(server), []);
});

test('invalid photo lists change nothing and leave no new files behind', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = await donorClient(server);
    const other = await donorClient(server, '다른 기부자');
    const mine = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG] })).data.item;
    const theirs = (await other('POST', '/api/user/items', { ...itemInput, images: [PNG] })).data.item;
    const before = uploads(server);

    for (const [images, code] of [
        [Array(MAX_ITEM_IMAGES + 1).fill(PNG), 'IMAGES_TOO_MANY'],
        ['not-a-list', 'IMAGES_INVALID'],
        [[PNG, theirs.imageUrl], 'IMAGES_INVALID'],
        [[mine.imageUrl, mine.imageUrl], 'IMAGES_INVALID'],
        [[PNG, '/uploads/../private.db'], 'IMAGE_INVALID'],
        [[PNG, 'data:text/html;base64,PGI+'], 'IMAGE_INVALID'],
    ]) {
        const result = await person('PUT', `/api/user/items/${mine.id}`, { ...itemInput, images });
        assert.equal(result.data.code, code, JSON.stringify(images).slice(0, 80));
        assert.deepEqual(uploads(server), before);
    }
    assert.deepEqual(server.models.items.get(mine.id).images, mine.images);
    assert.deepEqual(server.models.items.get(theirs.id).images, theirs.images);

    const stolen = await person('POST', '/api/user/items', { ...itemInput, images: [theirs.imageUrl] });
    assert.equal(stolen.data.code, 'IMAGES_INVALID', 'a new item cannot claim an existing photo');
    assert.deepEqual(uploads(server), before);
});

test('administrators edit photos with the item, and deleting an item deletes all its photos', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    const fields = { title: '운영자 물품', provider: '운영 기부자', startPrice: 2000 };
    const item = (await admin('POST', '/api/admin/items', fields)).data.item;
    assert.deepEqual(item.images, []);

    const withPhotos = (await admin('PUT', `/api/admin/items/${item.id}`, { ...fields, images: [PNG, PNG] })).data.item;
    assert.equal(withPhotos.images.length, 2);
    const kept = (await admin('PUT', `/api/admin/items/${item.id}`, { ...fields, title: '이름 변경' })).data.item;
    assert.deepEqual(kept.images, withPhotos.images);
    assert.equal(uploads(server).length, 2);

    assert.equal((await admin('DELETE', `/api/admin/items/${item.id}`)).status, 200);
    assert.deepEqual(uploads(server), []);
});

test('the public detail endpoint returns one item with its photos and likes', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = await donorClient(server);
    const item = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG, PNG] })).data.item;
    await person('PUT', `/api/user/items/${item.id}/like`);

    const guest = await server.client()('GET', `/api/public/items/${item.id}`);
    assert.equal(guest.status, 200);
    assert.equal(guest.data.item.title, itemInput.title);
    assert.deepEqual(guest.data.item.images, item.images);
    assert.equal(guest.data.item.likeCount, 1);
    assert.equal(guest.data.item.liked, false);
    assert.deepEqual(guest.data.item.likerNames, ['사진 기부자']);
    assert.equal(guest.data.item.bankAccount, undefined);

    const own = await person('GET', `/api/public/items/${item.id}`);
    assert.equal(own.data.item.liked, true);
    assert.deepEqual(own.data.item.likerNames, [], 'the viewer is shown as 회원님 from `liked`');

    assert.equal((await person('GET', '/api/public/items/9999')).data.code, 'ITEM_NOT_FOUND');
    assert.equal((await person('GET', '/api/public/items/abc')).status, 404);
});

test('the live auction snapshot carries every photo of the running item', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = await donorClient(server);
    const item = (await person('POST', '/api/user/items', { ...itemInput, images: [PNG, PNG] })).data.item;
    server.models.settings.setStatus('LIVE');
    server.models.auctions.toggleStandby(item.id);
    assert.deepEqual(server.models.auctions.getStandbyItem().images, item.images);
    server.models.auctions.start(item.id);
    assert.deepEqual(server.models.auctions.getActive().item.images, item.images);
});

test('the photo migration moves each single photo into the ordered list', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    migrations.slice(0, 6).forEach((migration) => migration(db));
    db.pragma('user_version = 6');
    db.prepare("INSERT INTO items (title, start_price, provider, image_path) VALUES ('사진 물품', 1000, '김기부', 'old.jpg')").run();
    db.prepare("INSERT INTO items (title, start_price, provider, image_path) VALUES ('사진 없는 물품', 1000, '김기부', NULL)").run();

    migrate(db);
    migrate(db);
    const items = createModels(db).items;
    assert.deepEqual(items.get(1).images, ['/uploads/old.jpg']);
    assert.equal(items.get(1).imageUrl, '/uploads/old.jpg');
    assert.deepEqual(items.get(2).images, []);
    assert.equal(db.pragma('table_info(items)').some((column) => column.name === 'image_path'), false);
    db.close();
});
