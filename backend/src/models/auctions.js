const {
    ITEM_STATUS,
    AUCTION_STATUS,
    MAX_BID_AMOUNT,
    MANUAL_EXTEND_SECONDS,
    SNIPE_WINDOW_MS,
    SNIPE_EXTEND_MS,
} = require('../constants');
const { badRequest, unauthorized, notFound, conflict } = require('../utils/errors');
const { createItemSerializer } = require('./items');

const won = (amount) => `${amount.toLocaleString('ko-KR')}원`;

const serializeAuction = (row) =>
    row ? {
        id: row.id,
        itemId: row.item_id,
        status: row.status,
        endsAt: row.ends_at,
        endTime: row.end_time,
        finalPrice: row.final_price,
        winnerUserId: row.winner_user_id,
    } : null;

module.exports = (db, settings) => {
    const getAuctionRow = (id) => db.prepare('SELECT * FROM auctions WHERE id = ?').get(id);
    const { serialize: serializeItem } = createItemSerializer(db);
    const getItemRow = (id) => db.prepare('SELECT * FROM items WHERE id = ?').get(id);
    const getRunningRow = () =>
        db.prepare("SELECT * FROM auctions WHERE status = 'RUNNING' ORDER BY id DESC LIMIT 1").get();
    const setItemStatus = (itemId, status) =>
        db.prepare('UPDATE items SET status = ? WHERE id = ?').run(status, itemId);

    /** The status an item returns to when it stops being on standby. */
    const restingStatus = (itemId) =>
        db.prepare("SELECT 1 FROM auctions WHERE item_id = ? AND status = 'CLOSED' LIMIT 1").get(itemId)
            ? ITEM_STATUS.CLOSED
            : ITEM_STATUS.NONE;

    const assertNothingRunning = () => {
        const running = db.prepare("SELECT id, title FROM items WHERE status = 'RUNNING' LIMIT 1").get();
        if (running) {
            throw conflict('AUCTION_RUNNING', `다른 경매가 진행 중입니다 (${running.title}). 먼저 종료해주세요.`, {
                runningItem: running,
            });
        }
    };

    /** One row per bidder (their best bid), highest first. */
    const leaderboard = (auctionId) =>
        db
            .prepare(
                `SELECT b.user_id AS userId, u.name AS userName, MAX(b.amount) AS amount
                 FROM bids b JOIN users u ON u.id = b.user_id
                 WHERE b.auction_id = ?
                 GROUP BY b.user_id
                 ORDER BY amount DESC`
            )
            .all(auctionId);

    const close = db.transaction((auctionId) => {
        const auction = getAuctionRow(auctionId);
        if (!auction || auction.status !== AUCTION_STATUS.RUNNING) return null;

        const top = db
            .prepare('SELECT user_id, amount FROM bids WHERE auction_id = ? ORDER BY amount DESC, id ASC LIMIT 1')
            .get(auctionId);

        db.prepare(
            "UPDATE auctions SET status = 'CLOSED', end_time = ?, winner_user_id = ?, final_price = ? WHERE id = ?"
        ).run(new Date().toISOString(), top ? top.user_id : null, top ? top.amount : null, auctionId);
        setItemStatus(auction.item_id, ITEM_STATUS.CLOSED);

        return serializeAuction(getAuctionRow(auctionId));
    });

    return {
        leaderboard,
        close,

        /** The single running auction with its item and leaderboard, or null. */
        getActive() {
            const auction = getRunningRow();
            if (!auction) return null;
            return {
                auction: serializeAuction(auction),
                item: serializeItem(getItemRow(auction.item_id)),
                bids: leaderboard(auction.id),
            };
        },

        getStandbyItem() {
            return serializeItem(db.prepare("SELECT * FROM items WHERE status = 'STANDBY' LIMIT 1").get());
        },

        /** The most recently closed auction: what the "result" screen shows between auctions. */
        getLastResult() {
            const auction = db.prepare("SELECT * FROM auctions WHERE status = 'CLOSED' ORDER BY id DESC LIMIT 1").get();
            if (!auction) return null;
            const winner = auction.winner_user_id
                ? db.prepare('SELECT id, name FROM users WHERE id = ?').get(auction.winner_user_id)
                : null;
            return {
                auction: serializeAuction(auction),
                item: serializeItem(getItemRow(auction.item_id)),
                winner: winner || null,
            };
        },

        /** Puts an item on standby ("coming next"), or takes it off if it already is. */
        toggleStandby: db.transaction((itemId) => {
            assertNothingRunning();
            const item = getItemRow(itemId);
            if (!item) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');

            if (item.status === ITEM_STATUS.STANDBY) {
                setItemStatus(itemId, restingStatus(itemId));
                return { standby: false };
            }

            const others = db.prepare("SELECT id FROM items WHERE status = 'STANDBY'").all();
            others.forEach((other) => setItemStatus(other.id, restingStatus(other.id)));
            setItemStatus(itemId, ITEM_STATUS.STANDBY);
            return { standby: true };
        }),

        /** Starts a new auction for the item that is on standby. */
        start: db.transaction((itemId) => {
            assertNothingRunning();
            const item = getItemRow(itemId);
            if (!item) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
            if (item.status !== ITEM_STATUS.STANDBY) {
                throw conflict('ITEM_NOT_STANDBY', '대기 상태의 물품만 경매를 시작할 수 있습니다.');
            }

            const endsAt = new Date(Date.now() + settings.getAuctionDuration() * 1000).toISOString();
            const result = db
                .prepare("INSERT INTO auctions (item_id, status, start_time, ends_at) VALUES (?, 'RUNNING', ?, ?)")
                .run(itemId, new Date().toISOString(), endsAt);
            setItemStatus(itemId, ITEM_STATUS.RUNNING);
            return serializeAuction(getAuctionRow(result.lastInsertRowid));
        }),

        closeByItem(itemId) {
            const running = db
                .prepare("SELECT id FROM auctions WHERE item_id = ? AND status = 'RUNNING' ORDER BY id DESC LIMIT 1")
                .get(itemId);
            return running ? close(running.id) : null;
        },

        /** Closes every running auction (with winners), and clears standby. Used when the bazaar ends or resets. */
        closeAll: db.transaction(() => {
            const running = db.prepare("SELECT id FROM auctions WHERE status = 'RUNNING'").all();
            const closed = running.map((row) => close(row.id)).filter(Boolean);
            // Defensive: items flagged RUNNING without a running auction row.
            db.prepare("UPDATE items SET status = 'CLOSED' WHERE status = 'RUNNING'").run();
            db.prepare("SELECT id FROM items WHERE status = 'STANDBY'")
                .all()
                .forEach((item) => setItemStatus(item.id, restingStatus(item.id)));
            return closed;
        }),

        /** Closes auctions whose deadline has passed. Returns the closed auctions. */
        closeExpired(now = new Date()) {
            const expired = db
                .prepare("SELECT id FROM auctions WHERE status = 'RUNNING' AND ends_at IS NOT NULL AND ends_at <= ?")
                .all(now.toISOString());
            return expired.map((row) => close(row.id)).filter(Boolean);
        },

        /** Admin: push the deadline back. */
        extend(auctionId, seconds = MANUAL_EXTEND_SECONDS) {
            const auction = getAuctionRow(auctionId);
            if (!auction) throw notFound('AUCTION_NOT_FOUND', '경매를 찾을 수 없습니다.');
            if (auction.status !== AUCTION_STATUS.RUNNING) {
                throw conflict('AUCTION_NOT_RUNNING', '진행 중인 경매만 연장할 수 있습니다.');
            }
            const base = Math.max(auction.ends_at ? new Date(auction.ends_at).getTime() : 0, Date.now());
            const endsAt = new Date(base + seconds * 1000).toISOString();
            db.prepare('UPDATE auctions SET ends_at = ? WHERE id = ?').run(endsAt, auctionId);
            return serializeAuction(getAuctionRow(auctionId));
        },

        /**
         * Places a bid. The first bid must be at least the start price; every later bid must
         * beat the current highest by at least the configured increment. Bids are append-only,
         * so the full bidding history is kept.
         */
        placeBid: db.transaction((auctionId, userId, rawAmount, now = new Date()) => {
            const amount = Number(rawAmount);
            if (!Number.isInteger(amount) || amount <= 0) {
                throw badRequest('BID_INVALID', '입찰 금액을 숫자로 입력해주세요.');
            }
            if (amount > MAX_BID_AMOUNT) {
                throw badRequest('BID_EXCEEDS_MAX', `최대 입찰 금액은 ${won(MAX_BID_AMOUNT)}입니다.`);
            }

            const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId);
            if (!user) throw unauthorized('USER_NOT_FOUND', '참가자 정보를 찾을 수 없습니다. 다시 입장해주세요.');

            const auction = getAuctionRow(auctionId);
            const deadline = auction && auction.ends_at ? new Date(auction.ends_at).getTime() : null;
            if (!auction || auction.status !== AUCTION_STATUS.RUNNING || (deadline && now.getTime() >= deadline)) {
                throw conflict('AUCTION_NOT_RUNNING', '진행 중인 경매가 아닙니다.');
            }

            const item = getItemRow(auction.item_id);
            const { highest } = db.prepare('SELECT MAX(amount) AS highest FROM bids WHERE auction_id = ?').get(auctionId);
            const increment = settings.getBidIncrement();
            const minAllowed = highest === null ? item.start_price || increment : highest + increment;
            if (amount < minAllowed) {
                throw conflict('BID_TOO_LOW', `${won(minAllowed)} 이상으로 입찰해주세요.`, { minAllowed });
            }

            db.prepare('INSERT INTO bids (auction_id, user_id, amount, created_at) VALUES (?, ?, ?, ?)').run(
                auctionId,
                userId,
                amount,
                now.toISOString()
            );

            // Anti-sniping: a last-second bid gives everyone a little more time.
            let extended = false;
            let endsAt = auction.ends_at;
            if (deadline && deadline - now.getTime() <= SNIPE_WINDOW_MS) {
                endsAt = new Date(deadline + SNIPE_EXTEND_MS).toISOString();
                db.prepare('UPDATE auctions SET ends_at = ? WHERE id = ?').run(endsAt, auctionId);
                extended = true;
            }

            return { auctionId, userId, userName: user.name, amount, previousHighest: highest, extended, endsAt };
        }),
    };
};

module.exports.serializeAuction = serializeAuction;
