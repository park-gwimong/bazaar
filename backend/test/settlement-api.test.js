const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ADMIN_PASSWORD, startAuction, startTestServer } = require('./helpers');

const bankAccount = { bank: '테스트은행', account: 'SELF-1234', holder: '기부자' };
const designatedBeneficiary = { name: '나눔 재단', bankAccount: { ...bankAccount, account: 'SHARED-5678' } };

async function setup(t) {
    const server = await startTestServer();
    t.after(() => server.close());
    const { models } = server;
    const admin = server.client();
    assert.equal((await admin('POST', '/api/admin/login', { password: ADMIN_PASSWORD })).status, 200);
    const register = async (name, extra = {}) => {
        const client = server.client();
        const result = await client('POST', '/api/public/register', {
            name, pin: '1234', registrationType: 'PARTICIPANT', ...extra,
        });
        assert.equal(result.status, 201);
        return { client, user: result.data.user };
    };
    const { client: buyer, user } = await register('낙찰자');
    const win = (donorId, title = '머그컵', price = 2000) => {
        const { auction } = startAuction(models, { donorId, title });
        models.auctions.placeBid(auction.id, user.id, price);
        models.auctions.close(auction.id);
        return auction.id;
    };
    return { server, models, admin, register, buyer, user, win };
}

test('buyer reports and donor confirms over HTTP', async (t) => {
    const { admin, register, buyer, user, win } = await setup(t);
    const { client: donor } = await register('물품 기부자', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount });
    const { id } = (await donor('GET', '/api/user/donor')).data.donor;
    const auctionId = win(id);
    const auctionIds = [auctionId];
    await donor('PUT', '/api/user/name', { name: '기부자 계정' });
    const report = await buyer('PUT', '/api/user/settlement/reports', { auctionIds, reported: true });
    assert.equal(report.status, 200);
    assert.deepEqual(report.data, { updated: 1 });
    const settlement = await donor('GET', '/api/user/settlement');
    assert.equal(settlement.status, 200);
    assert.equal(settlement.data.pendingCount, 1);
    const { reportedAt } = settlement.data.receive[0];
    assert.ok(reportedAt);
    assert.deepEqual(settlement.data.receive, [{
        auctionId, title: '머그컵', provider: '물품 기부자', price: 2000, buyerName: user.name,
        own: false, role: 'DONOR', status: 'REPORTED', reportedAt, paidAt: null,
    }]);
    assert.doesNotMatch(JSON.stringify(settlement.data), /userId|buyerId|bankAccount|SELF-1234/i);
    const blocked = await admin('PUT', `/api/admin/settlement/${auctionId}/paid`, { paid: true });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.data.code, 'CONFIRMER_REQUIRED');
    const paid = await donor('PUT', '/api/user/settlement/paid', { auctionIds, paid: true });
    assert.equal(paid.status, 200);
    assert.deepEqual(paid.data, { updated: 1 });
    const history = (await buyer('GET', '/api/user/history')).data.history;
    assert.equal(history[0].status, 'PAID');
    assert.equal(history[0].confirmerRole, 'DONOR');
    assert.deepEqual(history[0].donor.bankAccount, bankAccount);
    assert.doesNotMatch(JSON.stringify(history), /기부자 계정|userId|confirmerId|confirmedBy/i);
    assert.deepEqual((await buyer('GET', '/api/user/settlement')).data.pay, history);
    const late = await buyer('PUT', '/api/user/settlement/reports', { auctionIds, reported: false });
    assert.equal(late.status, 409);
    assert.equal(late.data.code, 'PAYMENT_ALREADY_CONFIRMED');
});

test('manager set in settings confirms shared-account deposits and has no other admin access', async (t) => {
    const { admin, models, register, buyer, win } = await setup(t);
    const { client: manager, user } = await register('기부처 담당자');
    const { client: other } = await register('다른 참가자');
    const result = await admin('PUT', '/api/admin/settings', { designatedBeneficiary, beneficiaryManagerUserId: user.id });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data.settings.beneficiaryManager, user);
    const donor = models.donors.create({ name: '공동 기부자', donationMode: 'BENEFICIARY' });
    const auctionIds = [win(donor.id)];
    await buyer('PUT', '/api/user/settlement/reports', { auctionIds, reported: true });
    const pay = (await buyer('GET', '/api/user/settlement')).data.pay;
    assert.equal(pay[0].confirmerRole, 'MANAGER');
    assert.doesNotMatch(JSON.stringify(pay), /기부처 담당자|userId|confirmerId|beneficiaryManager/i);
    assert.equal((await manager('GET', '/api/admin/users')).status, 403);
    assert.equal((await manager('PUT', `/api/admin/settlement/${auctionIds[0]}/return`)).status, 403);
    const denied = await other('PUT', '/api/user/settlement/paid', { auctionIds, paid: true });
    assert.equal(denied.status, 404);
    assert.equal(denied.data.code, 'SETTLEMENT_NOT_FOUND');
    assert.equal((await manager('GET', '/api/user/settlement')).data.receive[0].role, 'MANAGER');
    assert.deepEqual((await manager('PUT', '/api/user/settlement/returns', { auctionIds })).data, { updated: 1 });
    assert.equal((await buyer('GET', '/api/user/settlement')).data.pay[0].returned, true);
    assert.deepEqual((await manager('PUT', '/api/user/settlement/paid', { auctionIds, paid: true })).data, { updated: 1 });
    const [item] = (await admin('GET', '/api/admin/users')).data.users[0].wonItems;
    assert.equal(item.status, 'PAID');
    assert.equal(item.confirmedBy, user.name);
    assert.equal(item.adminCanConfirm, false);
});

test('saving beneficiary details without the manager field keeps the manager', async (t) => {
    const { admin, user } = await setup(t);
    await admin('PUT', '/api/admin/settings', { beneficiaryManagerUserId: user.id });
    const saved = await admin('PUT', '/api/admin/settings', { designatedBeneficiary });
    assert.deepEqual(saved.data.settings.beneficiaryManager, user);
    assert.deepEqual(saved.data.settings.designatedBeneficiary, designatedBeneficiary);
    for (const id of [9999, String(user.id), false]) {
        const invalid = await admin('PUT', '/api/admin/settings', {
            beneficiaryManagerUserId: id, designatedBeneficiary: { ...designatedBeneficiary, name: '잘못된 변경' },
        });
        assert.equal(invalid.status, 400);
        assert.equal(invalid.data.code, 'BENEFICIARY_MANAGER_INVALID');
    }
    const settings = (await admin('GET', '/api/admin/settings')).data.settings;
    assert.deepEqual(settings.beneficiaryManager, user);
    assert.deepEqual(settings.designatedBeneficiary, designatedBeneficiary);
    const cleared = await admin('PUT', '/api/admin/settings', { beneficiaryManagerUserId: null });
    assert.equal(cleared.data.settings.beneficiaryManager, null);
});

test('settlement endpoints require login and ignore user ids in the body', async (t) => {
    const { server, register, buyer, user, win } = await setup(t);
    const { client: donor, user: owner } = await register('기부자', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount });
    const auctionIds = [win((await donor('GET', '/api/user/donor')).data.donor.id)];
    const guest = server.client();
    const { client: other } = await register('다른 계정');
    assert.equal((await guest('GET', '/api/user/settlement')).status, 401);
    assert.deepEqual((await other('GET', `/api/user/settlement?userId=${user.id}`)).data, {
        pay: [], receive: [], isConfirmer: false, pendingCount: 0,
    });
    for (const [path, body] of [
        ['reports', { auctionIds, userId: user.id, reported: true }],
        ['paid', { auctionIds, userId: owner.id, paid: true }],
        ['returns', { auctionIds, userId: owner.id }],
    ]) {
        const url = `/api/user/settlement/${path}`;
        assert.equal((await guest('PUT', url, body)).status, 401);
        const spoofed = await other('PUT', url, body);
        assert.equal(spoofed.status, 404);
        assert.equal(spoofed.data.code, 'SETTLEMENT_NOT_FOUND');
        const missing = await other('PUT', url, { ...body, auctionIds: [9999] });
        assert.equal(missing.status, 404);
        assert.deepEqual(missing.data, spoofed.data);
    }
    const invalid = await buyer('PUT', '/api/user/settlement/reports', { auctionIds, reported: 'true' });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.code, 'PAYMENT_STATUS_INVALID');
    assert.equal((await buyer('GET', '/api/user/settlement')).data.pay[0].status, 'UNPAID');
});

test('public responses never include the manager or accounts', async (t) => {
    const { server, models, admin, register, win } = await setup(t);
    const { user } = await register('비공개 담당자');
    await admin('PUT', '/api/admin/settings', { designatedBeneficiary, beneficiaryManagerUserId: user.id });
    const personal = models.donors.create({ name: '개인 기부자', donationMode: 'SELF', bankAccount });
    const shared = models.donors.create({ name: '공동 기부자', donationMode: 'BENEFICIARY' });
    win(personal.id);
    win(shared.id);
    const guest = server.client();
    for (const url of ['/api/public/state', '/api/public/items', '/api/public/ranking']) {
        const result = await guest('GET', url);
        assert.equal(result.status, 200);
        assert.doesNotMatch(JSON.stringify(result.data), /비공개 담당자|beneficiaryManager|bankAccount|SHARED-5678|SELF-1234|confirmer/i);
    }
});

test('beneficiary report lists only designated-beneficiary wins with totals', async (t) => {
    const { server, admin, models, register, buyer, user, win } = await setup(t);
    const { client: manager, user: account } = await register('기부처 담당자');
    models.settings.update({ designatedBeneficiary, beneficiaryManagerUserId: account.id });
    const shared = models.donors.create({ name: '=공동 기부자', donationMode: 'BENEFICIARY' });
    const personal = models.donors.create({ name: '개인 기부자', donationMode: 'SELF', bankAccount });
    const unpaid = win(shared.id, '=머그컵', 2000);
    win(personal.id, '개인 물품', 7000);
    const reported = win(shared.id, '책', 3000);
    const paid = win(shared.id, '가방', 5000);
    models.settlement.reportPayments(user.id, [reported, paid], true);
    models.settlement.confirmPayments(account.id, [paid], true);

    for (const url of ['/api/admin/beneficiary', '/api/admin/export/beneficiary.csv']) {
        for (const client of [server.client(), buyer, manager]) {
            assert.equal((await client('GET', url)).status, 403);
        }
    }
    const { status, data } = await admin('GET', '/api/admin/beneficiary');
    assert.equal(status, 200);
    assert.equal(data.items.length, 3);
    const { reportedAt, paidAt } = data.items[2];
    assert.ok(reportedAt && paidAt);
    const common = { provider: shared.name, buyerName: user.name, reportedAt: null, paidAt: null, confirmedBy: null };
    assert.deepEqual(data, {
        beneficiary: designatedBeneficiary.name,
        manager: account,
        totals: { total: 10000, paid: 5000, reported: 3000, unpaid: 2000 },
        items: [
            { ...common, auctionId: unpaid, title: '=머그컵', price: 2000, status: 'UNPAID' },
            { ...common, auctionId: reported, title: '책', price: 3000, status: 'REPORTED', reportedAt },
            { ...common, auctionId: paid, title: '가방', price: 5000, status: 'PAID', reportedAt, paidAt, confirmedBy: account.name },
        ],
    });

    const csv = await admin('GET', '/api/admin/export/beneficiary.csv');
    assert.equal(csv.status, 200);
    assert.equal(csv.headers.get('content-disposition'), 'attachment; filename="beneficiary.csv"');
    assert.deepEqual(csv.data.trim().split('\r\n'), [
        '물품,기부자,낙찰자,금액,상태,입금 알림 시각,입금 확인 시각,확인한 사람',
        "'=머그컵,'=공동 기부자,낙찰자,2000,입금 전,,,",
        `책,'=공동 기부자,낙찰자,3000,확인 대기,${reportedAt},,`,
        `가방,'=공동 기부자,낙찰자,5000,입금 확인됨,${reportedAt},${paidAt},기부처 담당자`,
    ]);
});

test('beneficiary report works before setup and follows the current donation mode', async (t) => {
    const { admin, models, win } = await setup(t);
    const shared = models.donors.create({ name: '공동 기부자', donationMode: 'BENEFICIARY' });
    const id = win(shared.id);
    win(models.donors.findOrCreate('미설정').id, '방식 미설정 물품');
    const { paidAt } = models.settlement.setAuctionPaid(id, true);
    const { data } = await admin('GET', '/api/admin/beneficiary');
    assert.equal(data.beneficiary, null);
    assert.equal(data.manager, null);
    assert.deepEqual(data.totals, { total: 2000, paid: 2000, reported: 0, unpaid: 0 });
    assert.equal(data.items[0].confirmedBy, null);
    const csv = await admin('GET', '/api/admin/export/beneficiary.csv');
    assert.ok(csv.data.includes(`머그컵,공동 기부자,낙찰자,2000,입금 확인됨,,${paidAt},운영자`));

    models.donors.update(shared.id, { donationMode: 'SELF', bankAccount });
    assert.deepEqual((await admin('GET', '/api/admin/beneficiary')).data, {
        beneficiary: null, manager: null, totals: { total: 0, paid: 0, reported: 0, unpaid: 0 }, items: [],
    });
});

test('beneficiary report counts only the last valid win after re-auction', async (t) => {
    const { admin, models, user } = await setup(t);
    const { id: donorId } = models.donors.create({ name: '공동 기부자', donationMode: 'BENEFICIARY' });
    const { item, auction } = startAuction(models, { donorId });
    models.auctions.placeBid(auction.id, user.id, 2000);
    models.auctions.close(auction.id);
    models.settlement.setAuctionPaid(auction.id, true);
    models.auctions.toggleStandby(item.id);
    const next = models.auctions.start(item.id);
    models.auctions.placeBid(next.id, user.id, 3000);
    models.auctions.close(next.id);
    models.auctions.toggleStandby(item.id);
    models.auctions.close(models.auctions.start(item.id).id);
    models.auctions.close(startAuction(models, { donorId, title: '미낙찰' }).auction.id);

    const { data } = await admin('GET', '/api/admin/beneficiary');
    assert.deepEqual(data.items.map((item) => item.auctionId), [next.id]);
    assert.deepEqual(data.totals, { total: 3000, paid: 0, reported: 0, unpaid: 3000 });
});

test('csv shows pending reports and who confirmed', async (t) => {
    const { admin, models, register, buyer, user, win } = await setup(t);
    const { client: donor } = await register('기부자', { registrationType: 'DONOR', donationMode: 'SELF', bankAccount });
    const first = win((await donor('GET', '/api/user/donor')).data.donor.id);
    await donor('PUT', '/api/user/name', { name: '입금 확인자' });
    const unlinked = models.donors.create({ name: '미연결', donationMode: 'SELF', bankAccount });
    const second = win(unlinked.id, '책');
    const csv = async () => (await admin('GET', '/api/admin/export/settlement.csv')).data;
    await buyer('PUT', '/api/user/settlement/reports', { auctionIds: [first, second], reported: true });
    const [reported] = (await buyer('GET', '/api/user/history')).data.history;
    const pending = await csv();
    assert.match(pending, /이름,낙찰 건수,낙찰 물품,총 금액,입금 확인액,미입금액,상태,물품별 입금 확인,물품별 기부 방식·입금 계좌/);
    assert.ok(pending.includes(`,확인 대기,머그컵: 확인 대기 (${reported.reportedAt})`));
    const returned = await admin('PUT', `/api/admin/settlement/${second}/return`);
    assert.deepEqual(returned.data, { updated: 1 });
    await donor('PUT', '/api/user/settlement/paid', { auctionIds: [first], paid: true });
    assert.match(await csv(), /,일부 입금,.*책: 미입금/);
    const later = win(unlinked.id, '필통');
    const paid = await admin('PUT', `/api/admin/users/${user.id}/paid`, { auctionIds: [second], paid: true });
    assert.deepEqual(paid.data, { updated: 1 });
    const history = (await buyer('GET', '/api/user/history')).data.history;
    assert.equal(history.find((item) => item.auctionId === later).status, 'UNPAID');
    const result = await csv();
    assert.ok(result.includes(`머그컵: 입금 확인 (${history[0].paidAt} · 입금 확인자)`));
    assert.ok(result.includes(`책: 입금 확인 (${history[1].paidAt} · 운영자)`));
});
