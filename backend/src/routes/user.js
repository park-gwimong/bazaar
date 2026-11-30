const express = require('express');
const { BAZAAR_STATUS } = require('../constants');
const { requireUser } = require('../middleware/auth');
const { conflict } = require('../utils/errors');

module.exports = ({ models, broadcaster }) => {
    const router = express.Router();
    router.use(requireUser);

    router.put('/name', (req, res) => {
        const name = models.users.rename(req.session.userId, (req.body || {}).name);
        // Names appear in the live leaderboard, so refresh it for everyone.
        broadcaster.auction();
        res.json({ user: { id: req.session.userId, name } });
    });

    router.get('/history', (req, res) => {
        res.json({ history: models.settlement.userHistory(req.session.userId) });
    });

    /** Place a bid. The bidder is always the session user, never a value sent by the client. */
    router.post('/bids', (req, res) => {
        if (models.settings.getStatus() !== BAZAAR_STATUS.LIVE) {
            throw conflict('BAZAAR_NOT_LIVE', '바자회가 진행 중이 아닙니다.');
        }
        const { auctionId, amount } = req.body || {};
        const bid = models.auctions.placeBid(auctionId, req.session.userId, amount);
        broadcaster.auction({ type: 'bid', extended: bid.extended, userId: bid.userId, amount: bid.amount });
        res.json({ bid });
    });

    return router;
};
