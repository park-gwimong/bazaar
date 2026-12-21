const { conflict } = require('../utils/errors');

/**
 * The auctions that count for settlement: for each item, the most recent closed auction
 * that actually has a winner. Re-auctioning an item replaces its earlier result only once
 * the new auction ends with a winner; an unsold re-auction leaves the earlier result intact.
 */
const VALID_AUCTION_IDS = `(
    SELECT MAX(id) FROM auctions
    WHERE status = 'CLOSED' AND winner_user_id IS NOT NULL
    GROUP BY item_id
)`;

function hasPendingReport(db, { donorId, itemId }) {
    return !!db.prepare(`
        SELECT 1 FROM auctions a JOIN items i ON i.id = a.item_id
        WHERE ${donorId !== undefined ? 'i.donor_id' : 'i.id'} = ?
          AND a.id IN ${VALID_AUCTION_IDS}
          AND a.payment_reported_at IS NOT NULL AND a.paid_at IS NULL
        LIMIT 1
    `).get(donorId ?? itemId);
}

function assertNoPendingReport(db, target) {
    if (hasPendingReport(db, target)) {
        throw conflict('PAYMENT_PENDING', '입금 확인을 기다리는 물품이 있어요. 먼저 입금 확인을 처리한 뒤 변경해주세요.');
    }
}

module.exports = { VALID_AUCTION_IDS, hasPendingReport, assertNoPendingReport };
