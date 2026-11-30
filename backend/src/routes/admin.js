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

    router.put('/settings', (req, res) => {
        models.settings.update(req.body);
        broadcaster.settings();
        res.json({ settings: models.settings.getPublic() });
    });

    // --- Items ---
    router.get('/items', (req, res) => {
        res.json({ items: models.items.listWithResults() });
    });

    router.post('/items', (req, res) => {
        res.status(201).json({ item: models.items.create(req.body) });
    });

    router.post('/items/bulk', (req, res) => {
        res.status(201).json({ count: models.items.createBulk((req.body || {}).items) });
    });

    router.put('/items/:id', (req, res) => {
        const item = models.items.update(Number(req.params.id), req.body);
        broadcaster.auction();
        res.json({ item });
    });

    router.delete('/items/:id', (req, res) => {
        const imageFile = models.items.remove(Number(req.params.id));
        imageStore.remove(imageFile);
        broadcaster.auction();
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
        res.json({ item: models.items.get(id) });
    });

    router.delete('/items/:id/image', (req, res) => {
        const id = Number(req.params.id);
        imageStore.remove(models.items.setImage(id, null));
        broadcaster.auction();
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
        const updated = models.settlement.setUserPaid(Number(req.params.id), !!(req.body || {}).paid);
        res.json({ updated });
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
            ]);
        const csv = toCsv(['이름', '낙찰 건수', '낙찰 물품', '총 금액', '입금 확인액', '미입금액', '상태'], rows);

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="settlement.csv"');
        res.send(csv);
    });

    return router;
};
