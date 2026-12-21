const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { migrate, migrations } = require('../src/db/migrations');
const { createModels } = require('../src/models');
const { createTestModels, startAuction } = require('./helpers');

const bankAccount = { bank: '테스트은행', account: 'SELF-1234', holder: '기부자' };
const designatedBeneficiary = { name: '나눔 재단', bankAccount: { ...bankAccount, account: 'SHARED-5678' } };
const missing = { status: 404, code: 'SETTLEMENT_NOT_FOUND' };
const forbidden = { status: 403, code: 'CONFIRMER_REQUIRED' };
const confirmed = { status: 409, code: 'PAYMENT_ALREADY_CONFIRMED' };

function setup(t) {
    const { db, models } = createTestModels();
    t.after(() => db.close());
    const { users, donors, auctions, settlement } = models;
    const buyer = users.register('낙찰자', '1234');
    const owner = users.register('기부자 계정', '5678');
    const donor = donors.createForUser(owner.id, { name: '기부자', donationMode: 'SELF', bankAccount });
    const win = (donorId = donor.id, userId = buyer.id, amount = 2000) => {
        const { auction } = startAuction(models, { donorId });
        auctions.placeBid(auction.id, userId, amount);
        return auctions.close(auction.id);
    };
    const history = () => settlement.userHistory(buyer.id);
    const summary = () => settlement.userSummaries().find((user) => user.id === buyer.id);
    return { db, models, settlement, buyer, owner, donor, win, history, summary };
}

test('confirmer follows donation mode, linked account and manager', (t) => {
    const { models, settlement, buyer, owner, win, summary } = setup(t);
    const unlinked = models.donors.create({ name: '미연결', donationMode: 'SELF', bankAccount });
    const shared = models.donors.create({ name: '공동 기부', donationMode: 'BENEFICIARY' });
    const legacy = models.donors.findOrCreate('이전 기부자');
    const manager = models.users.register('담당자', '1111');
    models.donors.setOwner(shared.id, buyer.id);
    models.settings.update({ designatedBeneficiary, beneficiaryManagerUserId: manager.id });
    assert.equal(settlement.userSettlement(buyer.id).isConfirmer, false);
    assert.equal(settlement.userSettlement(owner.id).isConfirmer, true);
    assert.equal(settlement.userSettlement(manager.id).isConfirmer, true);
    win();
    win(unlinked.id);
    win(shared.id);
    win(legacy.id);
    const roles = () => summary().wonItems.map((w) => w.confirmer.role);
    assert.deepEqual(roles(), ['DONOR', 'ADMIN', 'MANAGER', 'ADMIN']);
    assert.deepEqual(summary().wonItems.map((w) => w.confirmer.name), [owner.name, null, manager.name, null]);
    assert.deepEqual(summary().wonItems.map((w) => w.adminCanConfirm), [false, true, false, true]);
    assert.deepEqual(settlement.userSettlement(buyer.id).receive, []);
    models.settings.update({ beneficiaryManagerUserId: null });
    assert.deepEqual(roles(), ['DONOR', 'ADMIN', 'ADMIN', 'ADMIN']);
    assert.equal(settlement.userSettlement(manager.id).isConfirmer, false);
});

test('only the confirmer can confirm', (t) => {
    const { settlement, buyer, owner, win, summary } = setup(t);
    const { id } = win();
    assert.throws(() => settlement.setAuctionPaid(id, true), forbidden);
    assert.throws(() => settlement.returnAuction(id), forbidden);
    assert.throws(() => settlement.confirmPayments(buyer.id, [id], true), missing);
    assert.throws(() => settlement.returnPayments(buyer.id, [id]), missing);
    assert.throws(() => settlement.reportPayments(owner.id, [id], true), missing);
    assert.deepEqual(settlement.confirmPayments(owner.id, [id], true), { updated: 1 });
    assert.equal(summary().wonItems[0].confirmedBy, owner.name);
    assert.throws(() => settlement.confirmPayments(buyer.id, [id], false), missing);
    assert.deepEqual(settlement.confirmPayments(owner.id, [id], false), { updated: 1 });
    assert.equal(summary().wonItems[0].status, 'UNPAID');
    assert.equal(summary().wonItems[0].confirmedBy, null);
});

test('report, cancel, return, confirm and undo move between the three states', (t) => {
    const { settlement, buyer, owner, win, history } = setup(t);
    const ids = [win().id];
    const report = (reported) => settlement.reportPayments(buyer.id, ids, reported);
    const confirm = (paid) => settlement.confirmPayments(owner.id, ids, paid);
    assert.equal(history()[0].status, 'UNPAID');
    assert.equal(history()[0].canReport, true);
    assert.deepEqual(report(true), { updated: 1 });
    assert.equal(history()[0].status, 'REPORTED');
    assert.equal(history()[0].canReport, true);
    assert.deepEqual(report(false), { updated: 1 });
    assert.equal(history()[0].status, 'UNPAID');
    assert.equal(history()[0].reportedAt, null);
    assert.equal(history()[0].returned, false);
    report(true);
    assert.equal(history()[0].status, 'REPORTED');
    assert.deepEqual(settlement.returnPayments(owner.id, ids), { updated: 1 });
    assert.equal(history()[0].status, 'UNPAID');
    assert.equal(history()[0].reportedAt, null);
    assert.equal(history()[0].returned, true);
    assert.deepEqual(settlement.returnPayments(owner.id, ids), { updated: 0 });
    report(true);
    assert.equal(history()[0].status, 'REPORTED');
    assert.equal(history()[0].returned, false);
    const { reportedAt } = history()[0];
    assert.ok(reportedAt);
    confirm(true);
    assert.equal(history()[0].status, 'PAID');
    assert.equal(history()[0].canReport, false);
    assert.equal(settlement.userSettlement(owner.id).pendingCount, 0);
    confirm(false);
    assert.equal(history()[0].status, 'REPORTED');
    assert.equal(history()[0].reportedAt, reportedAt);
    assert.equal(history()[0].paidAt, null);
    settlement.returnPayments(owner.id, ids);
    confirm(true);
    assert.equal(history()[0].returned, false);
});

test('repeated requests keep the first timestamps and updated is 0', (t) => {
    const { settlement, buyer, owner, win, history } = setup(t);
    const { id } = win();
    const ids = [id, id];
    win();
    assert.deepEqual(settlement.reportPayments(buyer.id, ids, true), { updated: 1 });
    assert.equal(history()[1].status, 'UNPAID');
    const { reportedAt } = history()[0];
    assert.ok(reportedAt);
    assert.deepEqual(settlement.reportPayments(buyer.id, ids, true), { updated: 0 });
    assert.equal(history()[0].reportedAt, reportedAt);
    assert.deepEqual(settlement.confirmPayments(owner.id, ids, true), { updated: 1 });
    const { paidAt } = history()[0];
    assert.ok(paidAt);
    assert.deepEqual(settlement.confirmPayments(owner.id, ids, true), { updated: 0 });
    assert.equal(history()[0].paidAt, paidAt);
    assert.equal(history()[0].reportedAt, reportedAt);
    assert.deepEqual(settlement.confirmPayments(owner.id, ids, false), { updated: 1 });
    assert.deepEqual(settlement.confirmPayments(owner.id, ids, false), { updated: 0 });
    assert.deepEqual(settlement.reportPayments(buyer.id, ids, false), { updated: 1 });
    assert.deepEqual(settlement.reportPayments(buyer.id, ids, false), { updated: 0 });
});

test('a batch with one invalid auction changes nothing', (t) => {
    const { settlement, buyer, owner, donor, win, history } = setup(t);
    const mine = win().id;
    const other = win(donor.id, owner.id).id;
    assert.throws(() => settlement.reportPayments(buyer.id, [mine, other], true), missing);
    assert.equal(history()[0].status, 'UNPAID');
    assert.throws(() => settlement.confirmPayments(owner.id, [mine, 9999], true), missing);
    assert.equal(history()[0].status, 'UNPAID');
    for (const ids of [undefined, null, 1, [], ['1'], [1.5], [0], [-1], Array(1), Array(201).fill(mine)]) {
        assert.throws(() => settlement.reportPayments(buyer.id, ids, true), { status: 400, code: 'AUCTION_IDS_INVALID' });
    }
    settlement.confirmPayments(owner.id, [other], true);
    settlement.reportPayments(buyer.id, [mine], true);
    assert.throws(() => settlement.returnPayments(owner.id, [mine, other]), confirmed);
    assert.equal(history()[0].status, 'REPORTED');
});

test('cancelling a report after confirmation is rejected and stays paid', (t) => {
    const { settlement, buyer, owner, win, history } = setup(t);
    const ids = [win().id];
    settlement.reportPayments(buyer.id, ids, true);
    settlement.confirmPayments(owner.id, ids, true);
    assert.throws(() => settlement.reportPayments(buyer.id, ids, false), confirmed);
    assert.throws(() => settlement.reportPayments(buyer.id, ids, true), confirmed);
    assert.throws(() => settlement.returnPayments(owner.id, ids), confirmed);
    assert.equal(history()[0].status, 'PAID');
});

test('a win without a bank account cannot be reported but can be confirmed', (t) => {
    const { models, settlement, buyer, win, history } = setup(t);
    const shared = models.donors.create({ name: '기부처 기부자', donationMode: 'BENEFICIARY' });
    const first = win().id;
    const second = win(shared.id).id;
    assert.equal(history()[1].canReport, false);
    assert.throws(() => settlement.reportPayments(buyer.id, [first, second], true), { status: 409, code: 'BANK_ACCOUNT_NOT_READY' });
    assert.equal(history()[0].status, 'UNPAID');
    assert.equal(settlement.setAuctionPaid(second, true).paid, true);
    assert.equal(history()[1].status, 'PAID');
});

test('linking the donor account moves the right to undo an admin confirmation', (t) => {
    const { models, settlement, owner, donor, win, history, summary } = setup(t);
    models.donors.setOwner(donor.id, null);
    const { id } = win();
    const { paidAt } = settlement.setAuctionPaid(id, true);
    models.donors.setOwner(donor.id, owner.id);
    assert.throws(() => settlement.setAuctionPaid(id, false), forbidden);
    assert.deepEqual(settlement.confirmPayments(owner.id, [id], true), { updated: 0 });
    assert.equal(summary().wonItems[0].confirmedBy, null);
    assert.equal(history()[0].paidAt, paidAt);
    assert.deepEqual(settlement.confirmPayments(owner.id, [id], false), { updated: 1 });
    assert.equal(history()[0].status, 'UNPAID');
});

test('clearing the manager keeps the report and hands it to the admin', (t) => {
    const { models, settlement, buyer, owner, win, history } = setup(t);
    const shared = models.donors.create({ name: '공동 기부', donationMode: 'BENEFICIARY' });
    models.settings.update({ designatedBeneficiary, beneficiaryManagerUserId: owner.id });
    const { id } = win(shared.id);
    settlement.reportPayments(buyer.id, [id], true);
    const { reportedAt } = history()[0];
    assert.equal(settlement.userSettlement(owner.id).pendingCount, 1);
    assert.throws(() => settlement.returnAuction(id), forbidden);
    models.settings.update({ beneficiaryManagerUserId: null });
    assert.deepEqual(settlement.userSettlement(owner.id).receive, []);
    assert.throws(() => settlement.confirmPayments(owner.id, [id], true), missing);
    assert.equal(history()[0].confirmerRole, 'ADMIN');
    assert.equal(history()[0].status, 'REPORTED');
    assert.equal(history()[0].reportedAt, reportedAt);
    assert.deepEqual(settlement.returnAuction(id), { updated: 1 });
    assert.equal(history()[0].returned, true);
    assert.equal(settlement.setAuctionPaid(id, true).paid, true);
    assert.equal(history()[0].returned, false);
});

test('changing managers transfers authority without rewriting the original confirmation', (t) => {
    const { models, settlement, owner, win, summary } = setup(t);
    const shared = models.donors.create({ name: '공동 기부', donationMode: 'BENEFICIARY' });
    const next = models.users.register('새 담당자', '1111');
    models.settings.update({ designatedBeneficiary, beneficiaryManagerUserId: owner.id });
    const ids = [win(shared.id).id];
    settlement.confirmPayments(owner.id, ids, true);
    models.settings.update({ beneficiaryManagerUserId: next.id });
    assert.throws(() => settlement.confirmPayments(owner.id, ids, false), missing);
    assert.deepEqual(settlement.confirmPayments(next.id, ids, true), { updated: 0 });
    const [item] = summary().wonItems;
    assert.deepEqual(item.confirmer, { role: 'MANAGER', name: next.name });
    assert.equal(item.confirmedBy, owner.name);
    assert.deepEqual(settlement.confirmPayments(next.id, ids, false), { updated: 1 });
    assert.equal(summary().wonItems[0].confirmedBy, null);
});

test('one person can be buyer, donor and manager at once', (t) => {
    const { models, settlement, buyer, owner, donor, win } = setup(t);
    const shared = models.donors.create({ name: '공동 기부', donationMode: 'BENEFICIARY' });
    models.settings.update({ designatedBeneficiary, beneficiaryManagerUserId: owner.id });
    const own = win(donor.id, owner.id).id;
    const other = win(shared.id).id;
    settlement.reportPayments(buyer.id, [other], true);
    const { pay, receive, isConfirmer, pendingCount } = settlement.userSettlement(owner.id);
    assert.equal(isConfirmer, true);
    assert.equal(pendingCount, 1);
    assert.equal(pay.length, 1);
    assert.deepEqual(pay, settlement.userHistory(owner.id));
    assert.deepEqual(receive.map((item) => [item.auctionId, item.role, item.own]), [
        [own, 'DONOR', true], [other, 'MANAGER', false],
    ]);
    assert.deepEqual(settlement.confirmPayments(owner.id, [own, other], true), { updated: 2 });
});

test('bulk confirmation covers only admin items and only the listed auctions', (t) => {
    const { models, settlement, buyer, owner, win, history } = setup(t);
    const unlinked = models.donors.create({ name: '미연결', donationMode: 'SELF', bankAccount });
    const first = win(unlinked.id).id;
    const linked = win().id;
    assert.equal(settlement.setUserPaid(buyer.id, true), 1);
    assert.deepEqual(history().map((w) => w.status), ['PAID', 'UNPAID']);
    assert.equal(settlement.setUserPaid(buyer.id, false), 1);
    const later = win(unlinked.id).id;
    const other = win(unlinked.id, owner.id).id;
    assert.equal(settlement.setUserPaid(buyer.id, true, [first]), 1);
    assert.deepEqual(history().map((w) => w.status), ['PAID', 'UNPAID', 'UNPAID']);
    assert.throws(() => settlement.setUserPaid(buyer.id, true, [later, linked]), forbidden);
    assert.throws(() => settlement.setUserPaid(buyer.id, true, [later, other]), missing);
    assert.throws(() => settlement.setUserPaid(buyer.id, true, []), { status: 400, code: 'AUCTION_IDS_INVALID' });
    assert.equal(history()[2].status, 'UNPAID');
});

test('re-auctioned items start unpaid for the new winner', (t) => {
    const { models, settlement, buyer, owner, win, history } = setup(t);
    const { id, itemId } = win();
    settlement.reportPayments(buyer.id, [id], true);
    settlement.confirmPayments(owner.id, [id], true);
    models.auctions.toggleStandby(itemId);
    const next = models.auctions.start(itemId);
    models.auctions.placeBid(next.id, owner.id, 3000);
    models.auctions.close(next.id);
    assert.deepEqual(history(), []);
    assert.throws(() => settlement.confirmPayments(owner.id, [id], false), missing);
    const [replacement] = settlement.userHistory(owner.id);
    assert.equal(replacement.status, 'UNPAID');
    assert.equal(replacement.reportedAt, null);
    assert.equal(replacement.paidAt, null);
});

test('donation mode and item donor are locked while a report is pending', (t) => {
    const { models, settlement, buyer, owner, donor, win, history } = setup(t);
    const { id, itemId } = win();
    const other = models.donors.create({ name: '다른 기부자', donationMode: 'BENEFICIARY' });
    const item = models.items.get(itemId);
    const pending = { status: 409, code: 'PAYMENT_PENDING' };
    settlement.reportPayments(buyer.id, [id], true);
    assert.throws(() => models.donors.update(donor.id, { donationMode: 'BENEFICIARY' }), pending);
    assert.throws(() => models.items.update(itemId, { ...item, donorId: other.id }), pending);
    models.donors.update(donor.id, { name: '새 이름', bankAccount: { ...bankAccount, account: 'CHANGED' } });
    assert.equal(history()[0].provider, '새 이름');
    assert.equal(history()[0].donor.bankAccount.account, 'CHANGED');
    settlement.confirmPayments(owner.id, [id], true);
    assert.equal(models.donors.update(donor.id, { donationMode: 'BENEFICIARY' }).donationMode, 'BENEFICIARY');
    assert.equal(models.items.update(itemId, { ...item, donorId: other.id }).item.donorId, other.id);
});

test('migration 8 keeps existing confirmations', (t) => {
    const db = new Database(':memory:');
    t.after(() => db.close());
    migrations.slice(0, 7).forEach((migration) => migration(db));
    db.pragma('user_version = 7');
    db.exec(`
        INSERT INTO users (id, name) VALUES (1, '기존 참가자');
        INSERT INTO items (id, title, start_price, provider) VALUES (1, '물품', 1000, '기존 기부자');
        INSERT INTO auctions (item_id, status, winner_user_id, final_price, paid_at)
        VALUES (1, 'CLOSED', 1, 2000, '2026-01-01T00:00:00.000Z');
    `);
    migrate(db);
    const { settlement } = createModels(db);
    const [item] = settlement.userSummaries()[0].wonItems;
    assert.equal(item.paidAt, '2026-01-01T00:00:00.000Z');
    assert.equal(item.status, 'PAID');
    assert.equal(item.confirmedBy, null);
    assert.equal(item.reportedAt, null);
});

test('summaries count pending amounts separately and prioritize them over partial payment', (t) => {
    const { settlement, buyer, owner, donor, win, summary } = setup(t);
    assert.equal(summary().paymentStatus, 'NONE');
    const first = win().id;
    const second = win(donor.id, buyer.id, 3000).id;
    assert.equal(summary().paymentStatus, 'UNPAID');
    settlement.confirmPayments(owner.id, [first], true);
    assert.equal(summary().paymentStatus, 'PARTIAL');
    settlement.reportPayments(buyer.id, [second], true);
    assert.equal(summary().paymentStatus, 'REPORTED');
    assert.equal(summary().reportedAmount, 3000);
    assert.equal(summary().unpaidAmount, 3000);
    settlement.confirmPayments(owner.id, [second], true);
    assert.equal(summary().paymentStatus, 'PAID');
    assert.equal(summary().reportedAmount, 0);
    assert.equal(summary().paidAmount, 5000);
});
