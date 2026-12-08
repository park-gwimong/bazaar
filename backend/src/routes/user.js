const express = require('express');
const { BAZAAR_STATUS } = require('../constants');
const { requireUser } = require('../middleware/auth');
const { conflict } = require('../utils/errors');

module.exports = ({ models, broadcaster, imageStore }) => {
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

    router.get('/donor', (req, res) => {
        res.json({ donor: models.donors.getForUser(req.session.userId), designatedBeneficiaryName: models.settings.getDesignatedBeneficiary()?.name || '' });
    });
    router.post('/donor', (req, res) => {
        const { name, donationMode, bankAccount } = req.body || {};
        const donor = models.donors.createForUser(req.session.userId, { name, donationMode, bankAccount });
        broadcaster.settlement();
        res.status(201).json({ donor });
    });
    router.put('/donor', (req, res) => {
        const donor = models.donors.updateForUser(req.session.userId, req.body || {});
        broadcaster.auction();
        broadcaster.settlement();
        broadcaster.items();
        res.json({ donor });
    });

    router.get('/items', (req, res) => {
        const donor = models.donors.requireForUser(req.session.userId);
        res.json(models.items.listForDonor(donor.id, parseInt(req.query.cursor, 10) || null, req.query.limit, req.session.userId));
    });
    router.get('/items/liked', (req, res) => {
        res.json(models.items.listLikedBy(req.session.userId, parseInt(req.query.cursor, 10) || null, req.query.limit));
    });
    // Likes are personal and frequent, so they are not broadcast; counts refresh with the next item update.
    router.put('/items/:id/like', (req, res) => {
        res.json(models.items.setLike(Number(req.params.id), req.session.userId, true));
    });
    router.delete('/items/:id/like', (req, res) => {
        res.json(models.items.setLike(Number(req.params.id), req.session.userId, false));
    });
    router.post('/items', (req, res) => {
        const donor = models.donors.requireForUser(req.session.userId);
        const { title, startPrice, category, description, dataUrl } = req.body || {};
        const imageFile = dataUrl == null ? null : imageStore.save(dataUrl);
        let item;
        try {
            // Ownership and the initial auction state never come from the request body.
            item = models.items.create({ title, startPrice, category, description, donorId: donor.id }, imageFile);
        } catch (err) {
            imageStore.remove(imageFile);
            throw err;
        }
        broadcaster.items();
        res.status(201).json({ item });
    });
    router.put('/items/:id', (req, res) => {
        const donor = models.donors.requireForUser(req.session.userId);
        const { title, startPrice, category, description, dataUrl, removeImage } = req.body || {};
        const imageFile = dataUrl != null ? imageStore.save(dataUrl) : removeImage === true ? null : undefined;
        let result;
        try {
            result = models.items.updateForDonor(Number(req.params.id), donor.id, { title, startPrice, category, description }, imageFile);
        } catch (err) {
            if (imageFile) imageStore.remove(imageFile);
            throw err;
        }
        imageStore.remove(result.previousImage);
        broadcaster.items();
        res.json({ item: result.item });
    });
    router.delete('/items/:id', (req, res) => {
        const donor = models.donors.requireForUser(req.session.userId);
        imageStore.remove(models.items.removeForDonor(Number(req.params.id), donor.id));
        broadcaster.items();
        res.json({ success: true });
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
