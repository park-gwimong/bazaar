const express = require('express');
const { BAZAAR_STATUS } = require('../constants');
const { requireAdmin } = require('../middleware/auth');
const { createAttemptLimiter } = require('../middleware/attemptLimiter');
const { toCsv } = require('../utils/csv');
const { safeEqual } = require('../utils/crypto');
const { unauthorized, conflict, tooManyRequests } = require('../utils/errors');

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
        if (req.body?.designatedBeneficiary !== undefined) broadcaster.settlement();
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

    router.put('/items/:id', (req, res) => {
        const item = models.items.update(Number(req.params.id), req.body);
        broadcaster.auction();
        broadcaster.settlement();
        broadcaster.items();
        res.json({ item });
    });

    router.delete('/items/:id', (req, res) => {
        const imageFile = models.items.remove(Number(req.params.id));
        imageStore.remove(imageFile);
        broadcaster.auction();
        broadcaster.items();
        res.json({ success: true });
    });

    router.put('/items/:id/image', (req, res) => {
        const id = Number(req.params.id);
        const fileName = imageStore.save((req.body || {}).dataUrl);
        let previous;
        try {
            previous = models.items.setImage(id, fileName);
        } catch (err) {
            imageStore.remove(fileName);
            throw err;
        }
        imageStore.remove(previous);
        broadcaster.auction();
        broadcaster.items();
        res.json({ item: models.items.get(id) });
    });

    router.delete('/items/:id/image', (req, res) => {
        const id = Number(req.params.id);
        imageStore.remove(models.items.setImage(id, null));
        broadcaster.auction();
        broadcaster.items();
        res.json({ item: models.items.get(id) });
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

    router.put('/users/:id/paid', (req, res) => {
        const updated = models.settlement.setUserPaid(Number(req.params.id), (req.body || {}).paid);
        broadcaster.settlement();
        res.json({ updated });
    });

    router.put('/settlement/:auctionId/paid', (req, res) => {
        const payment = models.settlement.setAuctionPaid(Number(req.params.auctionId), (req.body || {}).paid);
        broadcaster.settlement();
        res.json({ payment });
    });

    router.post('/users/:id/reset-pin', (req, res) => {
        models.users.resetPin(Number(req.params.id));
        res.json({ success: true });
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
                user.unpaidAmount === 0 ? '입금 완료' : user.paidAmount > 0 ? '일부 입금' : '미입금',
                user.wonItems.map((item) => `${item.title}: ${item.paidAt ? `입금 확인 (${item.paidAt})` : '미입금'}`).join(' / '),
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
