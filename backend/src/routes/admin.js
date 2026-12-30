const express = require('express');
const { BAZAAR_STATUS } = require('../constants');
const { requireAdmin } = require('../middleware/auth');
const { createAttemptLimiter } = require('../middleware/attemptLimiter');
const { toCsv } = require('../utils/csv');
const { safeEqual } = require('../utils/crypto');
const { unauthorized, conflict, tooManyRequests } = require('../utils/errors');

const paymentLabels = { PAID: '입금 완료', REPORTED: '확인 대기', PARTIAL: '일부 입금', UNPAID: '미입금' };
const itemPaymentLabels = { UNPAID: '입금 전', REPORTED: '확인 대기', PAID: '입금 확인됨' };
const formatPayment = (item) => {
    if (item.status === 'PAID') return `입금 확인 (${item.paidAt} · ${item.confirmedBy ?? '운영자'})`;
    if (item.status === 'REPORTED') return `확인 대기 (${item.reportedAt})`;
    return '미입금';
};

module.exports = ({ config, models, broadcaster, imageStore }) => {
    const router = express.Router();
    const loginLimiter = createAttemptLimiter({ max: 10, windowMs: 5 * 60 * 1000 });

    // --- Session ---
    router.post('/login', (req, res) => {
        const key = req.ip || 'unknown';
        if (loginLimiter.isBlocked(key)) {
            throw tooManyRequests('TOO_MANY_ATTEMPTS', '로그인 시도가 너무 많습니다. 5분 후 다시 시도해주세요.');
        }
        if (!safeEqual((req.body || {}).password ?? '', config.adminPassword)) {
            loginLimiter.recordFailure(key);
            throw unauthorized('INVALID_PASSWORD', '비밀번호가 올바르지 않습니다.');
        }
        loginLimiter.reset(key);
        req.session.isAdmin = true;
        res.json({ success: true });
    });

    router.post('/logout', (req, res) => {
        if (req.session) delete req.session.isAdmin;
        res.json({ success: true });
    });

    router.use(requireAdmin);

    // --- Bazaar ---
    router.put('/bazaar/status', (req, res) => {
        const { status } = req.body || {};
        models.settings.setStatus(status);
        // Leaving LIVE settles whatever is still running, so no bids are lost.
        if (status !== BAZAAR_STATUS.LIVE) models.auctions.closeAll();
        broadcaster.settings();
        broadcaster.auction();
        res.json({ success: true });
    });

    router.get('/settings', (req, res) => {
        res.json({ settings: models.settings.getAdmin() });
    });

    router.put('/settings', (req, res) => {
        models.settings.update(req.body);
        broadcaster.settings();
        if (req.body?.designatedBeneficiary !== undefined || req.body?.beneficiaryManagerUserId !== undefined) {
            broadcaster.settlement();
        }
        res.json({ settings: models.settings.getAdmin() });
    });

    // --- Registered item donors ---
    router.get('/donors', (req, res) => {
        res.json({ donors: models.donors.list(), designatedBeneficiary: models.settings.getDesignatedBeneficiary() });
    });
    router.post('/donors', (req, res) => {
        res.status(201).json({ donor: models.donors.create(req.body) });
    });
    router.put('/donors/:id', (req, res) => {
        const donor = models.donors.update(Number(req.params.id), req.body);
        broadcaster.auction();
        broadcaster.settlement();
        broadcaster.items();
        res.json({ donor });
    });
    router.put('/donors/:id/owner', (req, res) => {
        models.donors.setOwner(Number(req.params.id), (req.body || {}).userId);
        broadcaster.settlement();
        res.json({ success: true });
    });
    router.delete('/donors/:id', (req, res) => {
        models.donors.remove(Number(req.params.id));
        broadcaster.settlement();
        res.json({ success: true });
    });

    // --- Items ---
    router.get('/items', (req, res) => {
        res.json({ items: models.items.listWithResults() });
    });

    router.post('/items', (req, res) => {
        const item = models.items.create(req.body);
        broadcaster.items();
        res.status(201).json({ item });
    });

    router.post('/items/bulk', (req, res) => {
        const count = models.items.createBulk((req.body || {}).items);
        broadcaster.items();
        res.status(201).json({ count });
    });

    // Photos change with the rest of the item; see the user route for the `images` format.
    router.put('/items/:id', (req, res) => {
        const { images, ...input } = req.body || {};
        const { item } = imageStore.withImageList(images, (stored) => models.items.update(Number(req.params.id), input, stored));
        broadcaster.auction();
        broadcaster.settlement();
        broadcaster.items();
        res.json({ item });
    });

    router.delete('/items/:id', (req, res) => {
        imageStore.removeAll(models.items.remove(Number(req.params.id)));
        broadcaster.auction();
        broadcaster.settlement();
        broadcaster.items();
        res.json({ success: true });
    });

    // --- Auction control ---
    router.post('/auction/standby', (req, res) => {
        const result = models.auctions.toggleStandby(Number((req.body || {}).itemId));
        broadcaster.auction({ type: 'standby' });
        res.json(result);
    });

    router.post('/auction/start', (req, res) => {
        if (models.settings.getStatus() !== BAZAAR_STATUS.LIVE) {
            throw conflict('BAZAAR_NOT_LIVE', '바자회를 먼저 시작(LIVE)해주세요.');
        }
        const auction = models.auctions.start(Number((req.body || {}).itemId));
        broadcaster.auction({ type: 'start' });
        res.json({ auction });
    });

    router.post('/auction/close', (req, res) => {
        const auction = models.auctions.closeByItem(Number((req.body || {}).itemId));
        if (auction) broadcaster.auction({ type: 'end' });
        res.json({ auction });
    });

    router.post('/auction/extend', (req, res) => {
        const auction = models.auctions.extend(Number((req.body || {}).auctionId));
        broadcaster.auction({ type: 'timer' });
        res.json({ auction });
    });

    // --- Participants & settlement ---
    router.get('/users', (req, res) => {
        res.json({ users: models.settlement.userSummaries() });
    });

    router.get('/beneficiary', (req, res) => {
        res.json(models.settlement.beneficiaryReport());
    });

    router.put('/users/:id/paid', (req, res) => {
        const { paid, auctionIds } = req.body || {};
        const updated = models.settlement.setUserPaid(Number(req.params.id), paid, auctionIds);
        broadcaster.settlement();
        res.json({ updated });
    });

    router.put('/settlement/:auctionId/paid', (req, res) => {
        const payment = models.settlement.setAuctionPaid(Number(req.params.auctionId), (req.body || {}).paid);
        broadcaster.settlement();
        res.json({ payment });
    });

    router.put('/settlement/:auctionId/return', (req, res) => {
        const result = models.settlement.returnAuction(Number(req.params.auctionId));
        broadcaster.settlement();
        res.json(result);
    });

    router.post('/users/:id/reset-pin', (req, res) => {
        models.users.resetPin(Number(req.params.id));
        res.json({ success: true });
    });

    router.get('/export/beneficiary.csv', (req, res) => {
        const { items } = models.settlement.beneficiaryReport();
        const rows = items.map((item) => [
            item.title, item.provider, item.buyerName, item.price, itemPaymentLabels[item.status],
            item.reportedAt, item.paidAt, item.status === 'PAID' ? item.confirmedBy ?? '운영자' : '',
        ]);
        const csv = toCsv(['물품', '기부자', '낙찰자', '금액', '상태', '입금 알림 시각', '입금 확인 시각', '확인한 사람'], rows);

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="beneficiary.csv"');
        res.send(csv);
    });

    router.get('/export/settlement.csv', (req, res) => {
        const rows = models.settlement
            .userSummaries()
            .filter((user) => user.wonItems.length > 0)
            .map((user) => [
                user.name,
                user.wonItems.length,
                user.wonItems.map((item) => `${item.title}(${item.price})`).join(' / '),
                user.total,
                user.paidAmount,
                user.unpaidAmount,
                paymentLabels[user.paymentStatus],
                user.wonItems.map((item) => `${item.title}: ${formatPayment(item)}`).join(' / '),
                user.wonItems.map((item) => {
                    const donor = item.donor;
                    const mode = donor?.donationMode === 'SELF' ? '자체 기부' : donor?.donationMode === 'BENEFICIARY' ? `바자회 지정 기부처: ${donor.beneficiary || '설정 전'}` : '기부 정보 미설정';
                    const bank = donor?.bankAccount;
                    return `${item.title}: ${item.provider} / ${mode} / ${bank ? `${bank.bank} ${bank.account} ${bank.holder}` : '계좌 미등록'}`;
                }).join(' | '),
            ]);
        const csv = toCsv(['이름', '낙찰 건수', '낙찰 물품', '총 금액', '입금 확인액', '미입금액', '상태', '물품별 입금 확인', '물품별 기부 방식·입금 계좌'], rows);

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="settlement.csv"');
        res.send(csv);
    });

    return router;
};
