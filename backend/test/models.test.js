const { test } = require('node:test');
const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { migrate } = require('../src/db/migrations');
const { createModels } = require('../src/models');
const { buildFullState } = require('../src/realtime/snapshot');
const { createTestModels, startAuction } = require('./helpers');

const code = (expected) => (err) => err.code === expected;

test('a brand-new database serves state and accepts a bulk import', () => {
    const { models } = createTestModels();

    const state = buildFullState(models);
    assert.equal(state.bazaarStatus, 'SCHEDULED');
    assert.equal(state.activeAuction, null);
    assert.equal(state.bankAccount, undefined, 'donor accounts are not exposed in public state');

    const count = models.items.createBulk([
        { title: 'A', provider: 'P', startPrice: 1000, category: '생활' },
        { title: 'B', provider: 'P', startPrice: 0 },
    ]);
    assert.equal(count, 2);
    assert.equal(models.items.listPage(null, 10).items.length, 2);
});

test('bulk import is all-or-nothing and names the bad row', () => {
    const { models } = createTestModels();
    assert.throws(
        () => models.items.createBulk([{ title: 'ok', provider: 'P', startPrice: 100 }, { title: '', provider: 'P', startPrice: 100 }]),
        /2번째 물품/
    );
    assert.equal(models.items.listPage(null, 10).items.length, 0);
});

test('a legacy database (pre-migrations) is upgraded in place', () => {
    const db = new Database(':memory:');
    db.exec(`
        CREATE TABLE config (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, start_price INTEGER NOT NULL,
            provider TEXT NOT NULL, status TEXT DEFAULT 'NONE', created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE auctions (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, status TEXT DEFAULT 'RUNNING',
            start_time DATETIME DEFAULT CURRENT_TIMESTAMP, end_time DATETIME, winner_user_id INTEGER, final_price INTEGER);
        CREATE TABLE bids (id INTEGER PRIMARY KEY AUTOINCREMENT, auction_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
            amount INTEGER NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        INSERT INTO users (name) VALUES ('홍길동');
        INSERT INTO items (title, start_price, provider, status) VALUES ('옛 물품', 500, '기부자', NULL);
        INSERT INTO auctions (item_id, status, winner_user_id, final_price) VALUES (1, 'CLOSED', 1, 3000);
    `);
    migrate(db);
    const models = createModels(db);

    assert.equal(models.settlement.totalDonation(), 3000);
    assert.equal(models.items.get(1).status, 'NONE');
    // An account created before PINs existed is claimed by the first PIN used with it.
    assert.equal(models.users.enter('홍길동', '1234').user.id, 1);
    assert.throws(() => models.users.enter('홍길동', '9999'), code('PIN_MISMATCH'));
});

test('entering: a name is protected by its PIN', () => {
    const { models } = createTestModels();

    const first = models.users.enter('  김철수 ', '1234');
    assert.equal(first.created, true);
    assert.equal(first.user.name, '김철수');

    assert.equal(models.users.enter('김철수', '1234').user.id, first.user.id, 'same PIN logs back in');
    assert.throws(() => models.users.enter('김철수', '0000'), code('PIN_MISMATCH'));
    assert.throws(() => models.users.enter('김철수', '12'), code('PIN_INVALID'));
    assert.throws(() => models.users.enter('   ', '1234'), code('NAME_REQUIRED'));

    assert.equal(models.users.get(first.user.id).pin_hash, undefined, 'PIN hash is never exposed');

    models.users.resetPin(first.user.id);
    assert.equal(models.users.enter('김철수', '5678').user.id, first.user.id, 'after a reset the next PIN is adopted');
});

test('renaming to a taken name is rejected', () => {
    const { models } = createTestModels();
    const a = models.users.enter('A', '1111').user;
    models.users.enter('B', '2222');
    assert.throws(() => models.users.rename(a.id, 'B'), code('NAME_TAKEN'));
    assert.equal(models.users.rename(a.id, 'C'), 'C');
});

test('bidding rules: start price, then minimum increment', () => {
    const { models } = createTestModels();
    const alice = models.users.enter('앨리스', '1111').user;
    const bob = models.users.enter('밥', '2222').user;
    const { auction } = startAuction(models, { startPrice: 1000 });

    assert.throws(() => models.auctions.placeBid(auction.id, alice.id, 999), code('BID_TOO_LOW'));
    models.auctions.placeBid(auction.id, alice.id, 1000); // opening bid at the start price

    assert.throws(() => models.auctions.placeBid(auction.id, bob.id, 1001), code('BID_TOO_LOW'));
    assert.throws(() => models.auctions.placeBid(auction.id, bob.id, 1099), code('BID_TOO_LOW'));
    models.auctions.placeBid(auction.id, bob.id, 1100);

    assert.throws(() => models.auctions.placeBid(auction.id, alice.id, 1000000), code('BID_EXCEEDS_MAX'));
    assert.throws(() => models.auctions.placeBid(auction.id, alice.id, 1200.5), code('BID_INVALID'));
    assert.throws(() => models.auctions.placeBid(auction.id, 9999, 5000), code('USER_NOT_FOUND'));

    models.auctions.placeBid(auction.id, alice.id, 2000);
    assert.deepEqual(
        models.auctions.leaderboard(auction.id).map((bid) => [bid.userName, bid.amount]),
        [['앨리스', 2000], ['밥', 1100]],
        'leaderboard shows each bidder once, at their best bid'
    );
});

test('the configured increment is enforced', () => {
    const { models } = createTestModels();
    const user = models.users.enter('A', '1111').user;
    models.settings.update({ bidIncrement: 1000 });
    const { auction } = startAuction(models, { startPrice: 5000 });

    models.auctions.placeBid(auction.id, user.id, 5000);
    assert.throws(() => models.auctions.placeBid(auction.id, user.id, 5500), code('BID_TOO_LOW'));
    models.auctions.placeBid(auction.id, user.id, 6000);
});

test('a bid in the last seconds extends the deadline; a bid after it is rejected', () => {
    const { models } = createTestModels();
    const user = models.users.enter('A', '1111').user;
    const { auction } = startAuction(models);
    const deadline = new Date(auction.endsAt).getTime();

    const early = models.auctions.placeBid(auction.id, user.id, 1000, new Date(deadline - 60000));
    assert.equal(early.extended, false);

    const late = models.auctions.placeBid(auction.id, user.id, 1100, new Date(deadline - 2000));
    assert.equal(late.extended, true);
    assert.equal(new Date(late.endsAt).getTime(), deadline + 5000);

    assert.throws(
        () => models.auctions.placeBid(auction.id, user.id, 1200, new Date(deadline + 5000)),
        code('AUCTION_NOT_RUNNING')
    );
});

test('closing picks the highest bidder; expired auctions close automatically', () => {
    const { models } = createTestModels();
    const alice = models.users.enter('앨리스', '1111').user;
    const bob = models.users.enter('밥', '2222').user;
    const { item, auction } = startAuction(models);

    models.auctions.placeBid(auction.id, alice.id, 1000);
    models.auctions.placeBid(auction.id, bob.id, 3000);

    assert.equal(models.auctions.closeExpired(new Date()).length, 0, 'not expired yet');
    const closed = models.auctions.closeExpired(new Date(new Date(auction.endsAt).getTime() + 1));
    assert.equal(closed.length, 1);
    assert.equal(closed[0].winnerUserId, bob.id);
    assert.equal(closed[0].finalPrice, 3000);

    assert.equal(models.items.get(item.id).status, 'CLOSED');
    assert.equal(models.settlement.totalDonation(), 3000);
    assert.equal(models.auctions.getLastResult().winner.name, '밥');
    assert.throws(() => models.auctions.placeBid(auction.id, alice.id, 5000), code('AUCTION_NOT_RUNNING'));
});

test('only one auction runs at a time, and only from standby', () => {
    const { models } = createTestModels();
    const { item } = startAuction(models);
    const other = models.items.create({ title: '다른 물품', provider: 'P', startPrice: 100 });

    assert.throws(() => models.auctions.toggleStandby(other.id), code('AUCTION_RUNNING'));
    assert.throws(() => models.items.remove(item.id), code('ITEM_RUNNING'));

    models.auctions.closeByItem(item.id);
    assert.throws(() => models.auctions.start(other.id), code('ITEM_NOT_STANDBY'));

    assert.deepEqual(models.auctions.toggleStandby(other.id), { standby: true });
    assert.deepEqual(models.auctions.toggleStandby(other.id), { standby: false });
    assert.equal(models.items.get(other.id).status, 'NONE');
});

test('re-auction: a new winner replaces the old one, an unsold re-auction does not', () => {
    const { models } = createTestModels();
    const alice = models.users.enter('앨리스', '1111').user;
    const bob = models.users.enter('밥', '2222').user;
    const { item, auction } = startAuction(models);

    models.auctions.placeBid(auction.id, alice.id, 2000);
    models.auctions.closeByItem(item.id);
    assert.equal(models.settlement.totalDonation(), 2000);

    // Re-auction with no bids: Alice's result stands.
    models.auctions.toggleStandby(item.id);
    models.auctions.start(item.id);
    const unsold = models.auctions.closeByItem(item.id);
    assert.equal(unsold.winnerUserId, null);
    assert.equal(models.settlement.totalDonation(), 2000);
    assert.equal(models.settlement.userHistory(alice.id).length, 1);

    // Re-auction won by Bob: replaces Alice's result.
    models.auctions.toggleStandby(item.id);
    const third = models.auctions.start(item.id);
    models.auctions.placeBid(third.id, bob.id, 5000);
    models.auctions.closeByItem(item.id);

    assert.equal(models.settlement.totalDonation(), 5000);
    assert.equal(models.settlement.userHistory(alice.id).length, 0);
    assert.equal(models.settlement.userHistory(bob.id)[0].finalPrice, 5000);
});

test('ending the bazaar settles the running auction instead of discarding bids', () => {
    const { models } = createTestModels();
    const user = models.users.enter('A', '1111').user;
    const { auction } = startAuction(models);
    models.auctions.placeBid(auction.id, user.id, 4000);

    const closed = models.auctions.closeAll();
    assert.equal(closed[0].winnerUserId, user.id);
    assert.equal(models.settlement.totalDonation(), 4000);
});

test('settlement: payments are tracked per participant', () => {
    const { models } = createTestModels();
    const alice = models.users.enter('앨리스', '1111').user;

    const first = startAuction(models, { title: '첫째' });
    models.auctions.placeBid(first.auction.id, alice.id, 2000);
    models.auctions.closeByItem(first.item.id);

    assert.equal(models.settlement.setUserPaid(alice.id, true), 1);
    let summary = models.settlement.userSummaries().find((user) => user.id === alice.id);
    assert.deepEqual([summary.total, summary.paidAmount, summary.unpaidAmount], [2000, 2000, 0]);

    // A later win is unpaid until confirmed again.
    const second = startAuction(models, { title: '둘째' });
    models.auctions.placeBid(second.auction.id, alice.id, 3000);
    models.auctions.closeByItem(second.item.id);

    summary = models.settlement.userSummaries().find((user) => user.id === alice.id);
    assert.deepEqual([summary.total, summary.paidAmount, summary.unpaidAmount], [5000, 2000, 3000]);
    assert.deepEqual(models.settlement.userHistory(alice.id).map((win) => win.paid), [true, false]);

    assert.equal(models.settlement.buyerRanking()[0].total, 5000);
    assert.equal(models.settlement.donorRanking()[0].name, '김기부');
});
