const { badRequest, notFound } = require('../utils/errors');
const { VALID_AUCTION_IDS } = require('./validAuctions');
const { serializeDonor } = require('./donors');

const donorForWin = (win, designatedBeneficiary) => win.donor_id ? serializeDonor({
    ...win, id: win.donor_id, name: win.provider,
}, designatedBeneficiary) : null;

/** Totals, rankings and payment tracking. Everything here is based on valid auctions only. */
module.exports = (db, settings) => {
    const validatePaid = (paid) => {
        if (typeof paid !== 'boolean') throw badRequest('PAYMENT_STATUS_INVALID', '입금 확인 여부를 선택해주세요.');
    };
    const validWins = () =>
        db
            .prepare(
                `SELECT a.id, a.winner_user_id, a.final_price, a.end_time, a.paid_at, i.title, i.provider, i.donor_id,
                        d.donation_mode, d.beneficiary, d.bank_name, d.bank_account, d.bank_holder
                 FROM auctions a JOIN items i ON i.id = a.item_id
                 LEFT JOIN donors d ON d.id = i.donor_id
                 WHERE a.id IN ${VALID_AUCTION_IDS}
                 ORDER BY a.id`
            )
            .all();

    return {
        totalDonation() {
            const row = db
                .prepare(`SELECT COALESCE(SUM(final_price), 0) AS total FROM auctions WHERE id IN ${VALID_AUCTION_IDS}`)
                .get();
            return row.total;
        },

        /** Participants ranked by the amount they owe/paid ("쇼핑왕"). */
        buyerRanking() {
            return db
                .prepare(
                    `SELECT u.id, u.name, SUM(a.final_price) AS total
                     FROM auctions a JOIN users u ON u.id = a.winner_user_id
                     WHERE a.id IN ${VALID_AUCTION_IDS}
                     GROUP BY u.id ORDER BY total DESC`
                )
                .all();
        },

        /** Item donors ranked by what their items raised ("기부왕"). */
        donorRanking() {
            return db
                .prepare(
                    `SELECT i.provider AS name, SUM(a.final_price) AS total
                     FROM auctions a JOIN items i ON i.id = a.item_id
                     WHERE a.id IN ${VALID_AUCTION_IDS}
                     GROUP BY i.provider ORDER BY total DESC`
                )
                .all();
        },

        /** A participant's own winnings. */
        userHistory(userId) {
            const designatedBeneficiary = settings.getDesignatedBeneficiary();
            return validWins()
                .filter((win) => win.winner_user_id === userId)
                .map((win) => ({
                    auctionId: win.id,
                    title: win.title,
                    provider: win.provider,
                    donor: donorForWin(win, designatedBeneficiary),
                    finalPrice: win.final_price,
                    endTime: win.end_time,
                    paid: !!win.paid_at,
                    paidAt: win.paid_at || null,
                }));
        },

        /** Admin: every participant with what they won, owe and have paid. Highest total first. */
        userSummaries() {
            const designatedBeneficiary = settings.getDesignatedBeneficiary();
            const users = new Map(
                db
                    .prepare('SELECT id, name, pin_hash IS NOT NULL AS has_pin FROM users')
                    .all()
                    .map((user) => [
                        user.id,
                        { id: user.id, name: user.name, hasPin: !!user.has_pin, total: 0, paidAmount: 0, wonItems: [] },
                    ])
            );

            for (const win of validWins()) {
                const user = users.get(win.winner_user_id);
                if (!user) continue;
                user.total += win.final_price;
                if (win.paid_at) user.paidAmount += win.final_price;
                user.wonItems.push({ auctionId: win.id, title: win.title, provider: win.provider, donor: donorForWin(win, designatedBeneficiary), price: win.final_price, paid: !!win.paid_at, paidAt: win.paid_at || null });
            }

            return [...users.values()]
                .map((user) => ({ ...user, unpaidAmount: user.total - user.paidAmount }))
                .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'));
        },

        /** Admin: mark all of a participant's current winnings as paid (or unpaid). */
        setUserPaid(userId, paid) {
            validatePaid(paid);
            if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) {
                throw notFound('USER_NOT_FOUND', '참가자를 찾을 수 없습니다.');
            }
            const paidAt = paid ? new Date().toISOString() : null;
            return db
                .prepare(`UPDATE auctions SET paid_at = ? WHERE winner_user_id = ? AND id IN ${VALID_AUCTION_IDS}
                          AND paid_at IS ${paid ? 'NULL' : 'NOT NULL'}`)
                .run(paidAt, userId).changes;
        },

        /** Admin: confirm a single effective winning auction, preserving the original confirmation time on retries. */
        setAuctionPaid(auctionId, paid) {
            validatePaid(paid);
            const win = db.prepare(`SELECT paid_at FROM auctions WHERE id = ? AND id IN ${VALID_AUCTION_IDS}`).get(auctionId);
            if (!win) throw notFound('SETTLEMENT_NOT_FOUND', '현재 정산 대상이 아닙니다. 낙찰 내역을 새로 불러와주세요.');
            const paidAt = paid ? win.paid_at || new Date().toISOString() : null;
            db.prepare('UPDATE auctions SET paid_at = ? WHERE id = ?').run(paidAt, auctionId);
            return { auctionId, paid, paidAt };
        },
    };
};
