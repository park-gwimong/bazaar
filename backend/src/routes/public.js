const express = require('express');
const { buildFullState } = require('../realtime/snapshot');
const { createAttemptLimiter } = require('../middleware/attemptLimiter');
const { tooManyRequests } = require('../utils/errors');

module.exports = ({ models, broadcaster }) => {
    const router = express.Router();
    // Keyed by name (not IP): everyone at the venue usually shares one IP address.
    const pinLimiter = createAttemptLimiter({ max: 5, windowMs: 5 * 60 * 1000 });

    router.get('/state', (req, res) => {
        res.json(buildFullState(models, req.session));
    });

    router.get('/items', (req, res) => {
        const cursor = parseInt(req.query.cursor, 10) || null;
        res.json(models.items.listPage(cursor, req.query.limit, req.session?.userId || null));
    });

    router.get('/items/:id', (req, res) => {
        res.json({ item: models.items.getDetail(Number(req.params.id), req.session?.userId || null) });
    });

    router.get('/items/:id/likers', (req, res) => {
        res.json(models.items.listLikers(Number(req.params.id), req.session?.userId || null));
    });

    router.get('/ranking', (req, res) => {
        res.json({
            buyers: models.settlement.buyerRanking(),
            donors: models.settlement.donorRanking(),
        });
    });

    const login = (allowCreate) => (req, res) => {
        const { name, pin } = req.body || {};
        const key = String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
        if (pinLimiter.isBlocked(key)) {
            throw tooManyRequests('TOO_MANY_ATTEMPTS', 'PIN을 여러 번 틀렸습니다. 5분 후 다시 시도하거나 운영진에게 문의해주세요.');
        }

        try {
            const { user } = models.users.enter(name, pin, { allowCreate });
            pinLimiter.reset(key);
            req.session.userId = user.id;
            res.json({ user });
        } catch (err) {
            if (['PIN_MISMATCH', 'ACCOUNT_NOT_FOUND'].includes(err.code)) pinLimiter.recordFailure(key);
            throw err;
        }
    };
    router.post('/enter', login(true));
    router.post('/login', login(false));
    router.post('/register', (req, res) => {
        const user = models.register(req.body || {});
        req.session.userId = user.id;
        broadcaster.settlement();
        res.status(201).json({ user });
    });

    router.post('/logout', (req, res) => {
        if (req.session) delete req.session.userId;
        res.json({ success: true });
    });

    return router;
};
