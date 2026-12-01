const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { migrate, migrations } = require('../src/db/migrations');
const { createModels } = require('../src/models');
const { ADMIN_PASSWORD, createTestModels, startTestServer } = require('./helpers');

const bankAccount = { bank: '등록은행', account: 'PRIVATE-1234', holder: '본인 기부자' };
const registration = (name, extra = {}) => ({ name, pin: '1234', registrationType: 'PARTICIPANT', ...extra });
const code = (expected) => (err) => err.code === expected;

test('registration validates and atomically creates a PIN account with its optional donor', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    for (const [input, expected] of [
        [registration('오류', { registrationType: 'ADMIN' }), 'REGISTRATION_TYPE_INVALID'],
        [registration('오류', { pin: 'abc' }), 'PIN_INVALID'],
        [registration('오류', { registrationType: 'DONOR' }), 'INVALID_DONATION_MODE'],
        [registration('오류', { registrationType: 'DONOR', donationMode: 'SELF' }), 'BANK_ACCOUNT_REQUIRED'],
    ]) assert.throws(() => models.register(input), code(expected));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
    assert.equal(models.donors.list().length, 0);
    const user = models.register(registration('  본인   기부자 ', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount }));
    assert.equal(user.name, '본인 기부자');
    assert.deepEqual(models.donors.getForUser(user.id).bankAccount, bankAccount);
    assert.notEqual(db.prepare('SELECT pin_hash FROM users WHERE id = ?').get(user.id).pin_hash, '1234');
    assert.throws(() => models.register(registration(user.name)), code('NAME_TAKEN'));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('new login never creates an account and registration does not overwrite an existing PIN', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    assert.throws(() => models.users.enter('미등록', '1234', { allowCreate: false }), code('ACCOUNT_NOT_FOUND'));
    const user = models.register(registration('참여자'));
    assert.throws(() => models.register(registration('참여자', { pin: '9999' })), code('NAME_TAKEN'));
    assert.throws(() => models.users.enter('참여자', '9999', { allowCreate: false }), code('PIN_MISMATCH'));
    assert.deepEqual(models.users.enter('참여자', '1234', { allowCreate: false }).user, user);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('migration preserves existing donors and PINs without claiming donors by matching names', (t) => {
    const db = new Database(':memory:');
    t.after(() => db.close());
    db.pragma('foreign_keys = ON');
    migrations.slice(0, 4).forEach((migration) => migration(db));
    db.pragma('user_version = 4');
    db.exec("INSERT INTO users (name, pin_hash) VALUES ('같은이름', 'existing-hash'); INSERT INTO donors (name, donation_mode, bank_name, bank_account, bank_holder) VALUES ('같은이름', 'SELF', '기존은행', 'old-account', '기존예금주')");
    const before = db.prepare('SELECT * FROM donors').get();
    migrate(db);
    migrate(db);
    const { owner_user_id, ...after } = db.prepare('SELECT * FROM donors').get();
    assert.equal(owner_user_id, null);
    assert.deepEqual(after, before);
    assert.equal(db.prepare('SELECT pin_hash FROM users').get().pin_hash, 'existing-hash');
    assert.equal(createModels(db).donors.getForUser(1), null);
    assert.deepEqual(db.pragma('foreign_key_check'), []);
});

test('public self registration works before opening and after login donors can also bid', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const person = server.client();
    assert.equal((await person('GET', '/api/public/state')).data.bazaarStatus, 'SCHEDULED');
    const registered = await person('POST', '/api/public/register', registration('직접 기부', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount }));
    assert.equal(registered.status, 201);
    const user = registered.data.user;
    const donor = (await person('GET', '/api/user/donor')).data.donor;
    assert.deepEqual(donor.bankAccount, bankAccount);
    assert.equal((await person('POST', '/api/user/bids', { auctionId: 1, amount: 1000 })).data.code, 'BAZAAR_NOT_LIVE');
    assert.equal((await person('GET', '/api/public/state')).data.currentUser.id, user.id);
    await person('POST', '/api/public/logout');
    assert.equal((await person('GET', '/api/user/donor')).status, 401);
    const secondDevice = server.client();
    assert.equal((await secondDevice('POST', '/api/public/login', { name: user.name, pin: '9999' })).data.code, 'PIN_MISMATCH');
    assert.equal((await secondDevice('POST', '/api/public/login', { name: user.name, pin: '1234' })).data.user.id, user.id);
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' });
    const item = (await admin('POST', '/api/admin/items', { title: '직접 기부 물품', donorId: donor.id, startPrice: 1000 })).data.item;
    await admin('POST', '/api/admin/auction/standby', { itemId: item.id });
    const auction = (await admin('POST', '/api/admin/auction/start', { itemId: item.id })).data.auction;
    assert.equal((await secondDevice('POST', '/api/user/bids', { auctionId: auction.id, amount: 1000 })).status, 200);
    await secondDevice('PUT', '/api/user/name', { name: '변경한 로그인 이름' });
    assert.equal((await secondDevice('GET', '/api/user/donor')).data.donor.id, donor.id);
    await secondDevice('PUT', '/api/user/donor', { name: '변경한 기부자 이름' });
    assert.equal(server.models.items.get(item.id).provider, '변경한 기부자 이름');
    const guest = server.client();
    for (const path of ['/api/public/state', '/api/public/items', '/api/public/ranking']) {
        const data = JSON.stringify((await guest('GET', path)).data);
        assert.ok(!data.includes(bankAccount.account));
        assert.ok(!data.includes('ownerUserId'));
    }
});

test('participant upgrade uses only the session owner and cannot read or change another donor', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const guest = server.client();
    for (const method of ['GET', 'POST', 'PUT']) assert.equal((await guest(method, '/api/user/donor')).status, 401);
    const first = server.client();
    const user = (await first('POST', '/api/public/register', registration('계좌 소유자', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount }))).data.user;
    const original = (await first('GET', '/api/user/donor')).data.donor;
    const other = server.client();
    const outsider = (await other('POST', '/api/public/register', registration('다른 참여자'))).data.user;
    assert.equal((await other('GET', `/api/user/donor?userId=${user.id}&donorId=${original.id}`)).data.donor, null);
    assert.equal((await other('PUT', '/api/user/donor', { id: original.id, userId: user.id, donationMode: 'BENEFICIARY' })).status, 404);
    const added = await other('POST', '/api/user/donor', { name: '추가 기부자', donationMode: 'BENEFICIARY', ownerUserId: user.id, id: original.id, bankAccount });
    assert.equal(added.status, 201);
    assert.equal(added.data.donor.bankAccount, null);
    assert.equal(server.models.donors.getForUser(outsider.id).name, '추가 기부자');
    assert.equal((await other('POST', '/api/user/donor', { name: '중복 기부자', donationMode: 'BENEFICIARY' })).data.code, 'DONOR_ALREADY_REGISTERED');
    assert.equal((await other('PUT', '/api/user/donor', { id: original.id, ownerUserId: user.id, name: '내 이름 수정' })).status, 200);
    assert.deepEqual((await first('GET', '/api/user/donor')).data.donor, original);
    assert.equal((await other('PUT', `/api/admin/donors/${original.id}/owner`, { userId: outsider.id })).status, 403);
    const count = (await server.client()('POST', '/api/public/login', { name: '없는 계정', pin: '1234' }));
    assert.equal(count.data.code, 'ACCOUNT_NOT_FOUND');
    assert.equal(server.models.settlement.userSummaries().length, 2);
});

test('existing donors require admin account linking; unlinking revokes self-service access', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const original = server.models.donors.create({ name: '기존 기부자', donationMode: 'SELF', bankAccount });
    const person = server.client();
    const failed = await person('POST', '/api/public/register', registration(original.name, { registrationType: 'DONOR', donationMode: 'BENEFICIARY' }));
    assert.equal(failed.data.code, 'DONOR_NAME_TAKEN');
    assert.equal((await person('GET', '/api/public/state')).data.currentUser, null);
    assert.equal(server.models.settlement.userSummaries().length, 0);
    const user = (await person('POST', '/api/public/register', registration(original.name))).data.user;
    assert.equal((await person('GET', '/api/user/donor')).data.donor, null);
    const admin = server.client();
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    assert.equal((await admin('PUT', `/api/admin/donors/${original.id}/owner`, { userId: 9999 })).data.code, 'DONOR_OWNER_INVALID');
    assert.equal((await admin('PUT', `/api/admin/donors/${original.id}/owner`, { userId: user.id })).status, 200);
    assert.deepEqual((await person('GET', '/api/user/donor')).data.donor, original);
    const another = server.models.donors.create({ name: '다른 기부자', donationMode: 'BENEFICIARY' });
    assert.equal((await admin('PUT', `/api/admin/donors/${another.id}/owner`, { userId: user.id })).data.code, 'DONOR_OWNER_TAKEN');
    assert.equal((await admin('GET', '/api/admin/donors')).data.donors.find((d) => d.id === original.id).ownerName, user.name);
    assert.equal((await admin('PUT', `/api/admin/donors/${original.id}/owner`, { userId: null })).status, 200);
    assert.equal((await person('GET', '/api/user/donor')).data.donor, null);
    assert.equal((await person('PUT', '/api/user/donor', { name: '수정 시도' })).status, 404);
    assert.deepEqual(server.models.donors.get(original.id), original);
});

test('beneficiary self registration uses the common destination without exposing its bank details', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    server.models.settings.update({ designatedBeneficiary: { name: '바자회 재단', bankAccount } });
    const person = server.client();
    assert.equal((await person('GET', '/api/public/state')).data.designatedBeneficiaryName, '바자회 재단');
    const result = await person('POST', '/api/public/register', registration('지정 기부자', { registrationType: 'DONOR', donationMode: 'BENEFICIARY', beneficiary: '무시할 재단', bankAccount }));
    assert.equal(result.status, 201);
    const data = (await person('GET', '/api/user/donor')).data;
    assert.equal(data.designatedBeneficiaryName, '바자회 재단');
    assert.equal(data.donor.beneficiary, '바자회 재단');
    assert.equal(data.donor.bankAccount, null);
    assert.equal((await person('PUT', '/api/user/donor', { donationMode: 'SELF' })).data.code, 'BANK_ACCOUNT_REQUIRED');
    assert.equal((await person('PUT', '/api/user/donor', { donationMode: 'SELF', bankAccount })).status, 200);
    assert.equal((await person('GET', '/api/user/donor')).data.donor.bankAccount.account, bankAccount.account);
    assert.equal((await person('PUT', '/api/user/donor', { donationMode: 'BENEFICIARY' })).data.donor.bankAccount, null);
});

test('PIN attempts share one limit across login routes and normalized name spacing', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    await server.client()('POST', '/api/public/register', registration('한 이름'));
    const guest = server.client();
    for (let i = 1; i <= 5; i++) {
        const result = await guest('POST', i % 2 ? '/api/public/login' : '/api/public/enter', { name: `한${' '.repeat(i)}이름`, pin: '9999' });
        assert.equal(result.data.code, 'PIN_MISMATCH');
    }
    assert.equal((await guest('POST', '/api/public/login', { name: '한 이름', pin: '1234' })).status, 429);
    assert.equal((await guest('POST', '/api/public/register', registration('한 이름'))).data.code, 'NAME_TAKEN');
    assert.equal((await guest('GET', '/api/public/state')).data.currentUser, null);
});
