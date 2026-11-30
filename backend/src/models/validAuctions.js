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

module.exports = { VALID_AUCTION_IDS };
