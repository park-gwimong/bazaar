const express = require('express');
const { BAZAAR_STATUS } = require('../constants');
const { buildFullState } = require('../realtime/snapshot');
const { createAttemptLimiter } = require('../middleware/attemptLimiter');
const { conflict, tooManyRequests } = require('../utils/errors');

module.exports = ({ models }) => {
    const router = express.Router();
    // Keyed by name (not IP): everyone at the venue usually shares one IP address.
    const pinLimiter = createAttemptLimiter({ max: 5, windowMs: 5 * 60 * 1000 });

    router.get('/state', (req, res) => {
        res.json(buildFullState(models, req.session));
    });

    router.get('/items', (req, res) => {
        const cursor = parseInt(req.query.cursor, 10) || null;
        res.json(models.items.listPage(cursor, req.query.limit));
    });

    router.get('/ranking', (req, res) => {
        res.json({
            buyers: models.settlement.buyerRanking(),
            donors: models.settlement.donorRanking(),
        });
    });

    router.post('/enter', (req, res) => {
        if (models.settings.getStatus() === BAZAAR_STATUS.SCHEDULED) {
            throw conflict('BAZAAR_NOT_OPEN', '바자회가 아직 시작되지 않았습니다.');
        }

        const { name, pin } = req.body || {};
        const key = String(name ?? '').trim().toLowerCase();
        if (pinLimiter.isBlocked(key)) {
            throw tooManyRequests('TOO_MANY_ATTEMPTS', 'PIN을 여러 번 틀렸습니다. 5분 후 다시 시도하거나 운영진에게 문의해주세요.');
        }

        try {
            const { user } = models.users.enter(name, pin);
            pinLimiter.reset(key);
            req.session.userId = user.id;
            res.json({ user });
        } catch (err) {
            if (err.code === 'PIN_MISMATCH') pinLimiter.recordFailure(key);
            throw err;
        }
    });

    router.post('/logout', (req, res) => {
        if (req.session) delete req.session.userId;
        res.json({ success: true });
    });

    return router;
};
