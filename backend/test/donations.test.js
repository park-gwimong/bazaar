const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { migrate, migrations } = require('../src/db/migrations');
const { createModels } = require('../src/models');
const { ADMIN_PASSWORD, createTestModels, startAuction, startTestServer } = require('./helpers');

const code = (expected) => (err) => err.code === expected;
const bankAccount = { bank: '테스트은행', account: 'TEST-0000', holder: '테스트 운영진' };
const selfDonor = (name) => ({ name, donationMode: 'SELF', bankAccount });

test('registered donors link items, merge CSV names, and keep rankings in sync after renaming', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    const donor = models.donors.create(selfDonor('  김기부  '));
    assert.equal(donor.name, '김기부');
    assert.throws(() => models.donors.create(selfDonor('김기부')), code('DONOR_NAME_TAKEN'));
    assert.throws(() => models.donors.create({ name: '  ' }), code('DONOR_NAME_INVALID'));
    assert.throws(() => models.donors.create({ name: '가'.repeat(51) }), code('DONOR_NAME_INVALID'));
    const { item, auction } = startAuction(models, { donorId: donor.id, provider: 'ignored' });
    assert.equal(item.provider, donor.name);
    assert.equal(item.donorId, donor.id);
    models.items.createBulk([{ title: 'CSV 물품', provider: '김기부', startPrice: 1000 }]);
    const user = models.users.enter('낙찰자', '1234').user;
    models.auctions.placeBid(auction.id, user.id, 2000);
    models.auctions.close(auction.id);
    models.donors.update(donor.id, { name: '김나눔' });
    assert.equal(models.items.get(item.id).provider, '김나눔');
    assert.deepEqual(models.donors.list(), [{ ...donor, name: '김나눔', ownerUserId: null, ownerName: null, itemCount: 2, total: 2000 }]);
    assert.deepEqual(models.settlement.donorRanking(), [{ name: '김나눔', total: 2000 }]);
    assert.throws(() => models.donors.remove(donor.id), code('DONOR_HAS_ITEMS'));
    const unused = models.donors.create(selfDonor('미사용 기부자'));
    assert.throws(() => models.donors.update(unused.id, { name: '김나눔' }), code('DONOR_NAME_TAKEN'));
    models.donors.remove(unused.id);
    assert.throws(() => models.donors.get(unused.id), code('DONOR_NOT_FOUND'));
});

test('invalid donor references roll back bulk items and automatically created donors', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    assert.throws(() => models.items.createBulk([
        { title: '첫 물품', provider: '새 기부자', startPrice: 1000 },
        { title: '둘째 물품', donorId: 9999, startPrice: 2000 },
    ]), /2번째 물품/);
    assert.equal(models.items.listWithResults().length, 0);
    assert.equal(models.donors.list().length, 0);
    assert.throws(() => models.items.create({ title: '물품', donorId: -1, startPrice: 0 }), code('ITEM_DONOR_INVALID'));
});

test('the donor migration adopts previous providers and preserves payment history and settings', (t) => {
    const db = new Database(':memory:');
    t.after(() => db.close());
    migrations.slice(0, 2).forEach((migration) => migration(db));
    db.pragma('user_version = 2');
    db.exec(`
        INSERT INTO users (id, name) VALUES (1, '기존 참가자');
        INSERT INTO items (id, title, start_price, provider) VALUES (1, '물품 A', 1000, ' 기존 기부자 '), (2, '물품 B', 1000, '기존 기부자');
        INSERT INTO auctions (item_id, status, winner_user_id, final_price, paid_at) VALUES (1, 'CLOSED', 1, 2000, '2026-01-01T00:00:00.000Z');
        INSERT INTO config (key, value) VALUES ('BENEFICIARY', '기존 기부처'), ('BANK_ACCOUNT', 'LEGACY-TEST');
    `);
    migrate(db);
    migrate(db);
    const models = createModels(db);
    assert.equal(models.donors.list().length, 1);
    assert.equal(models.items.get(1).donorId, models.items.get(2).donorId);
    assert.equal(models.settlement.userHistory(1)[0].paidAt, '2026-01-01T00:00:00.000Z');
    assert.equal(models.settlement.totalDonation(), 2000);
    assert.equal(models.settings.getPublic().donationMode, undefined);
    assert.equal(models.settings.getPublic().bankAccount, undefined);
    assert.equal(models.donors.list()[0].donationMode, null);
    assert.equal(models.donors.list()[0].bankAccount, null);
    assert.equal(db.prepare("SELECT value FROM config WHERE key = 'BANK_ACCOUNT'").get().value, 'LEGACY-TEST');
});

test('self donation requires a personal account; beneficiary donation only requires choosing its mode', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    assert.throws(() => models.donors.create({ name: '누락' }), code('INVALID_DONATION_MODE'));
    assert.throws(() => models.donors.create({ ...selfDonor('오류'), donationMode: null }), code('INVALID_DONATION_MODE'));
    assert.throws(() => models.donors.create({ ...selfDonor('오류'), donationMode: 'INVALID' }), code('INVALID_DONATION_MODE'));
    assert.throws(() => models.donors.create({ name: '계좌 누락', donationMode: 'SELF' }), code('BANK_ACCOUNT_REQUIRED'));
    const own = models.donors.create(selfDonor('직접 기부자'));
    const charityAccount = { bank: '재단은행', account: 'CHARITY-2222', holder: '이웃 재단' };
    const charity = models.donors.create({ name: '기부처 기부자', donationMode: 'BENEFICIARY' });
    assert.equal(charity.bankAccount, null, 'a donor can choose the shared destination before the admin configures it');
    models.settings.update({ designatedBeneficiary: { name: '이웃 재단', bankAccount: charityAccount } });
    assert.deepEqual(models.donors.get(charity.id).bankAccount, charityAccount);
    assert.throws(() => models.donors.update(own.id, { name: '바뀌면 안 됨', bankAccount: { ...bankAccount, holder: '' } }), code('BANK_ACCOUNT_REQUIRED'));
    assert.equal(models.donors.update(charity.id, { beneficiary: '임의 기부처', bankAccount: {} }).beneficiary, '이웃 재단');
    assert.throws(() => models.donors.update(own.id, { bankAccount: { ...bankAccount, account: '1'.repeat(41) } }), code('BANK_ACCOUNT_INVALID'));
    assert.deepEqual(models.donors.get(own.id), own, 'invalid input must not partially change donor details');
    models.donors.update(own.id, { bankAccount: { ...bankAccount, account: 'UPDATED-1111' } });
    assert.deepEqual(models.donors.get(charity.id).bankAccount, charityAccount, 'a personal account does not override the shared destination');
    assert.throws(() => models.donors.update(charity.id, { donationMode: 'SELF' }), code('BANK_ACCOUNT_REQUIRED'), 'switching to self must not inherit the common bank account');
    const switched = models.donors.update(charity.id, { donationMode: 'SELF', bankAccount });
    assert.equal(switched.beneficiary, '', 'stale beneficiary text is cleared on self donation');
    const backToShared = models.donors.update(charity.id, { donationMode: 'BENEFICIARY' });
    assert.deepEqual(backToShared.bankAccount, charityAccount);
    assert.equal(db.prepare('SELECT bank_account FROM donors WHERE id = ?').get(charity.id).bank_account, '');
    const restarted = createModels(db);
    assert.equal(restarted.donors.get(own.id).bankAccount.account, 'UPDATED-1111');
    const before = models.settings.getPublic().eventTitle;
    assert.throws(() => models.settings.update({ eventTitle: '바뀌면 안 됨', donationMode: 'SELF', bankAccount }), code('DONATION_SETTINGS_MOVED'));
    assert.equal(models.settings.getPublic().eventTitle, before);
});

test('the designated beneficiary is validated atomically and resolves for all beneficiary donors without changing self donors', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    const own = models.donors.create(selfDonor('직접 기부자'));
    const first = models.donors.create({ name: '공통 기부자 A', donationMode: 'BENEFICIARY' });
    const second = models.donors.create({ name: '공통 기부자 B', donationMode: 'BENEFICIARY', beneficiary: '무시할 이름', bankAccount: { ...bankAccount, account: 'IGNORED' } });
    // Existing version-4 per-donor destinations must not be used for shared donations.
    db.prepare("UPDATE donors SET beneficiary = '이전 개별 기부처', bank_account = 'OLD-PER-DONOR' WHERE id = ?").run(first.id);
    assert.equal(models.donors.get(first.id).bankAccount, null);
    const shared = { name: '바자회 재단', bankAccount: { bank: '공통 은행', account: 'SHARED-1111', holder: '바자회 재단' } };
    models.settings.update({ designatedBeneficiary: shared });
    for (const donor of [first, second]) {
        assert.equal(models.donors.get(donor.id).beneficiary, shared.name);
        assert.deepEqual(models.donors.get(donor.id).bankAccount, shared.bankAccount);
    }
    const beforeTitle = models.settings.getPublic().eventTitle;
    assert.throws(() => models.settings.update({ eventTitle: '바뀌면 안 됨', designatedBeneficiary: { name: '', bankAccount } }), code('BENEFICIARY_REQUIRED'));
    assert.throws(() => models.settings.update({ designatedBeneficiary: { ...shared, bankAccount: {} } }), code('BANK_ACCOUNT_REQUIRED'));
    assert.throws(() => models.settings.update({ designatedBeneficiary: { ...shared, bankAccount: { ...bankAccount, account: '1'.repeat(41) } } }), code('BANK_ACCOUNT_INVALID'));
    assert.equal(models.settings.getPublic().eventTitle, beforeTitle);
    assert.deepEqual(models.settings.getDesignatedBeneficiary(), shared);
    const next = { name: '새 지정 재단', bankAccount: { ...shared.bankAccount, account: 'SHARED-UPDATED' } };
    models.settings.update({ designatedBeneficiary: next });
    const restarted = createModels(db);
    assert.deepEqual(restarted.settings.getAdmin().designatedBeneficiary, next);
    assert.deepEqual(restarted.donors.get(second.id).bankAccount, next.bankAccount);
    assert.deepEqual(restarted.donors.get(own.id), own);
    assert.equal(restarted.settings.getPublic().designatedBeneficiary, undefined);
});

test('version 3 donors and CSV names await their own setup without inheriting the old shared account', (t) => {
    const db = new Database(':memory:');
    t.after(() => db.close());
    migrations.slice(0, 3).forEach((migration) => migration(db));
    db.pragma('user_version = 3');
    db.exec(`INSERT INTO donors (id, name) VALUES (1, '기존 기부자');
        INSERT INTO config (key, value) VALUES ('DONATION_MODE', 'SELF'), ('BANK_NAME', '이전 은행'), ('BANK_ACCOUNT', 'OLD-SHARED'), ('BANK_HOLDER', '이전 운영진');`);
    migrate(db);
    const models = createModels(db, { defaults: { bankAccount: 'OLD-ENV' } });
    assert.equal(models.donors.get(1).bankAccount, null);
    assert.equal(models.donors.get(1).donationMode, null);
    const imported = models.items.create({ title: 'CSV 물품', provider: 'CSV 기부자', startPrice: 1000 });
    assert.equal(models.donors.get(imported.donorId).bankAccount, null);
    assert.equal(models.settings.getPublic().bankAccount, undefined);
    models.donors.update(1, selfDonor('기존 기부자'));
    assert.deepEqual(models.donors.get(1).bankAccount, bankAccount);
    assert.equal(models.donors.get(imported.donorId).donationMode, null);
});

test('per-item deposit confirmation supports partial payments, idempotency, reversal and reauction rules', (t) => {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    const user = models.users.enter('정산 참가자', '1234').user;
    const first = startAuction(models, { title: '물품 A' });
    models.auctions.placeBid(first.auction.id, user.id, 2000);
    models.auctions.close(first.auction.id);
    const second = startAuction(models, { title: '물품 B' });
    models.auctions.placeBid(second.auction.id, user.id, 3000);
    assert.throws(() => models.settlement.setAuctionPaid(second.auction.id, true), code('SETTLEMENT_NOT_FOUND'));
    models.auctions.close(second.auction.id);
    const paid = models.settlement.setAuctionPaid(first.auction.id, true);
    assert.ok(paid.paidAt);
    assert.deepEqual(models.settlement.setAuctionPaid(first.auction.id, true), paid);
    let summary = models.settlement.userSummaries()[0];
    assert.equal(summary.paidAmount, 2000);
    assert.equal(summary.unpaidAmount, 3000);
    assert.equal(models.settlement.setUserPaid(user.id, true), 1);
    assert.equal(models.settlement.userHistory(user.id)[0].paidAt, paid.paidAt, 'bulk confirmation retains previous timestamps');
    models.settlement.setAuctionPaid(second.auction.id, false);
    assert.equal(models.settlement.userHistory(user.id)[1].paidAt, null);
    assert.throws(() => models.settlement.setUserPaid(user.id, 'false'), code('PAYMENT_STATUS_INVALID'));
    assert.throws(() => models.settlement.setAuctionPaid(first.auction.id, undefined), code('PAYMENT_STATUS_INVALID'));
    models.auctions.toggleStandby(first.item.id);
    const unsold = models.auctions.start(first.item.id);
    models.auctions.close(unsold.id);
    assert.equal(models.settlement.setAuctionPaid(first.auction.id, true).paidAt, paid.paidAt);
    models.auctions.toggleStandby(first.item.id);
    const replacement = models.auctions.start(first.item.id);
    models.auctions.placeBid(replacement.id, user.id, 4000);
    models.auctions.close(replacement.id);
    assert.throws(() => models.settlement.setAuctionPaid(first.auction.id, true), code('SETTLEMENT_NOT_FOUND'));
    summary = models.settlement.userSummaries()[0];
    assert.equal(summary.total, 7000);
    assert.equal(summary.paidAmount, 0);
});

test('donor and settlement APIs require admin authorization and expose confirmed payments in history and CSV', async (t) => {
    const server = await startTestServer();
    t.after(() => server.close());
    const admin = server.client();
    const guest = server.client();
    for (const [method, url, body] of [
        ['GET', '/api/admin/donors'],
        ['GET', '/api/admin/settings'],
        ['POST', '/api/admin/donors', { name: '권한 없음' }],
        ['PUT', '/api/admin/donors/1', { name: '권한 없음' }],
        ['DELETE', '/api/admin/donors/1'],
        ['PUT', '/api/admin/settlement/1/paid', { paid: true }],
        ['PUT', '/api/admin/settings', { donationMode: 'SELF', bankAccount }],
        ['PUT', '/api/admin/settings', { designatedBeneficiary: { name: '기부처', bankAccount } }],
    ]) assert.equal((await guest(method, url, body)).status, 403);
    await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD });
    const registered = await admin('POST', '/api/admin/donors', selfDonor('등록 기부자'));
    assert.equal(registered.status, 201);
    const donor = registered.data.donor;
    assert.equal((await admin('POST', '/api/admin/donors', selfDonor(donor.name))).status, 409);
    assert.equal((await admin('PUT', '/api/admin/settings', { donationMode: 'SELF', bankAccount })).status, 400);
    assert.equal((await guest('GET', '/api/public/state')).data.bankAccount, undefined);
    await admin('PUT', '/api/admin/bazaar/status', { status: 'LIVE' });
    const entered = await guest('POST', '/api/public/enter', { name: '입금 참가자', pin: '1234' });
    const item = (await admin('POST', '/api/admin/items', { title: '등록 물품', donorId: donor.id, startPrice: 1000 })).data.item;
    await admin('POST', '/api/admin/auction/standby', { itemId: item.id });
    const auction = (await admin('POST', '/api/admin/auction/start', { itemId: item.id })).data.auction;
    await guest('POST', '/api/user/bids', { auctionId: auction.id, amount: 2000 });
    await admin('POST', '/api/admin/auction/close', { itemId: item.id });
    assert.equal((await admin('PUT', `/api/admin/users/${entered.data.user.id}/paid`, { paid: 'false' })).status, 400);
    assert.equal((await admin('PUT', `/api/admin/settlement/${auction.id}/paid`, { paid: true })).status, 200);
    let history = (await guest('GET', '/api/user/history')).data.history;
    assert.equal(history[0].paid, true);
    assert.ok(history[0].paidAt);
    assert.deepEqual(history[0].donor.bankAccount, bankAccount);
    assert.equal(history[0].donor.donationMode, 'SELF');
    const csv = (await admin('GET', '/api/admin/export/settlement.csv')).data;
    assert.match(csv, /물품별 입금 확인/);
    assert.match(csv, new RegExp(history[0].paidAt.replaceAll('.', '\\.')));
    await admin('PUT', `/api/admin/settlement/${auction.id}/paid`, { paid: false });
    history = (await guest('GET', '/api/user/history')).data.history;
    assert.equal(history[0].paid, false);
    assert.equal(history[0].paidAt, null);
    assert.equal((await admin('DELETE', `/api/admin/donors/${donor.id}`)).status, 409);
    await admin('PUT', `/api/admin/donors/${donor.id}`, { name: '변경 기부자' });
    assert.equal((await guest('GET', '/api/public/items')).data.items[0].provider, '변경 기부자');
    assert.equal((await admin('GET', '/api/admin/donors')).data.donors[0].itemCount, 1);

    const charityAccount = { bank: '재단은행', account: 'CHARITY-2222', holder: '이웃 재단' };
    assert.equal((await admin('PUT', '/api/admin/settings', { designatedBeneficiary: { name: '이웃 재단', bankAccount: charityAccount } })).status, 200);
    assert.deepEqual((await admin('GET', '/api/admin/settings')).data.settings.designatedBeneficiary.bankAccount, charityAccount);
    const charity = (await admin('POST', '/api/admin/donors', { name: '재단 기부자', donationMode: 'BENEFICIARY' })).data.donor;
    const nextItem = (await admin('POST', '/api/admin/items', { title: '재단 물품', donorId: charity.id, startPrice: 1000 })).data.item;
    await admin('POST', '/api/admin/auction/standby', { itemId: nextItem.id });
    const nextAuction = (await admin('POST', '/api/admin/auction/start', { itemId: nextItem.id })).data.auction;
    // Even during a live auction, bank details are only available to admins and the eventual winner.
    for (const url of ['/api/public/state', '/api/public/items', '/api/public/ranking']) {
        const publicData = JSON.stringify((await guest('GET', url)).data);
        assert.ok(!publicData.includes('TEST-0000') && !publicData.includes('CHARITY-2222'));
    }
    await guest('POST', '/api/user/bids', { auctionId: nextAuction.id, amount: 3000 });
    await admin('POST', '/api/admin/auction/close', { itemId: nextItem.id });
    history = (await guest('GET', '/api/user/history')).data.history;
    assert.equal(history.length, 2);
    assert.deepEqual(history.map((win) => [win.finalPrice, win.donor.donationMode, win.donor.bankAccount.account]), [[2000, 'SELF', 'TEST-0000'], [3000, 'BENEFICIARY', 'CHARITY-2222']]);
    const other = server.client();
    await other('POST', '/api/public/enter', { name: '다른 참가자', pin: '5678' });
    assert.deepEqual((await other('GET', `/api/user/history?userId=${entered.data.user.id}`)).data.history, []);
    const firstPaid = (await admin('PUT', `/api/admin/settlement/${auction.id}/paid`, { paid: true })).data.payment.paidAt;
    await admin('PUT', `/api/admin/donors/${donor.id}`, { bankAccount: { ...bankAccount, account: 'UPDATED-1111' } });
    history = (await guest('GET', '/api/user/history')).data.history;
    assert.equal(history[0].donor.bankAccount.account, 'UPDATED-1111');
    assert.equal(history[0].paidAt, firstPaid);
    assert.equal(history[1].donor.bankAccount.account, 'CHARITY-2222');
    const exported = (await admin('GET', '/api/admin/export/settlement.csv')).data;
    assert.match(exported, /물품별 기부 방식·입금 계좌/);
    assert.match(exported, /UPDATED-1111/);
    assert.match(exported, /CHARITY-2222/);
    const summary = (await admin('GET', '/api/admin/users')).data.users.find((user) => user.id === entered.data.user.id);
    assert.equal(summary.total, 5000);
    assert.equal(summary.unpaidAmount, 3000);
    assert.deepEqual(summary.wonItems.map((win) => win.donor.bankAccount.account), ['UPDATED-1111', 'CHARITY-2222']);
    const newSharedAccount = { ...charityAccount, account: 'SHARED-UPDATED' };
    await admin('PUT', '/api/admin/settings', { designatedBeneficiary: { name: '새 지정 재단', bankAccount: newSharedAccount } });
    history = (await guest('GET', '/api/user/history')).data.history;
    assert.equal(history[1].donor.beneficiary, '새 지정 재단');
    assert.deepEqual(history[1].donor.bankAccount, newSharedAccount);
    assert.equal(history[0].donor.bankAccount.account, 'UPDATED-1111');
    assert.equal(history[0].paidAt, firstPaid);
    assert.match((await admin('GET', '/api/admin/export/settlement.csv')).data, /SHARED-UPDATED/);
});
