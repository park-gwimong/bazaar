const { ITEM_STATUS, MAX_BID_AMOUNT } = require('../constants');
const { badRequest, notFound, conflict } = require('../utils/errors');
const { VALID_AUCTION_IDS } = require('./validAuctions');

const serializeItem = (row) =>
    row ? {
        id: row.id,
        title: row.title,
        startPrice: row.start_price,
        provider: row.provider,
        category: row.category || null,
        description: row.description || null,
        imageUrl: row.image_path ? `/uploads/${row.image_path}` : null,
        status: row.status || ITEM_STATUS.NONE,
    } : null;

const text = (value, max) => String(value ?? '').trim().slice(0, max);

/** Validates and normalises item input from the admin form or a CSV import. */
function parseItemInput(input = {}) {
    const title = text(input.title, 100);
    const provider = text(input.provider, 50);
    const startPrice = Number(input.startPrice);

    if (!title) throw badRequest('ITEM_TITLE_REQUIRED', '물품명을 입력해주세요.');
    if (!provider) throw badRequest('ITEM_PROVIDER_REQUIRED', '기부자를 입력해주세요.');
    if (!Number.isInteger(startPrice) || startPrice < 0 || startPrice > MAX_BID_AMOUNT) {
        throw badRequest(
            'ITEM_PRICE_INVALID',
            `시작가는 0원에서 ${MAX_BID_AMOUNT.toLocaleString('ko-KR')}원 사이의 정수로 입력해주세요.`
        );
    }

    return {
        title,
        provider,
        startPrice,
        category: text(input.category, 30) || null,
        description: text(input.description, 500) || null,
    };
}

module.exports = (db) => {
    const getRow = (id) => db.prepare('SELECT * FROM items WHERE id = ?').get(id);
    const requireRow = (id) => {
        const row = getRow(id);
        if (!row) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
        return row;
    };

    const insert = (item) =>
        db
            .prepare(
                `INSERT INTO items (title, start_price, provider, category, description, status)
                 VALUES (?, ?, ?, ?, ?, '${ITEM_STATUS.NONE}')`
            )
            .run(item.title, item.startPrice, item.provider, item.category, item.description);

    return {
        get: (id) => serializeItem(getRow(id)),

        /** Admin list: every item with its auction outcome so far. */
        listWithResults() {
            const lastAuction = db.prepare(`
                SELECT a.id, a.final_price, a.winner_user_id, u.name AS winner_name
                FROM auctions a LEFT JOIN users u ON u.id = a.winner_user_id
                WHERE a.item_id = ? AND a.status = 'CLOSED'
                ORDER BY a.id DESC LIMIT 1
            `);
            const validResult = db.prepare(`
                SELECT a.id, a.final_price, a.paid_at, u.id AS winner_id, u.name AS winner_name
                FROM auctions a JOIN users u ON u.id = a.winner_user_id
                WHERE a.item_id = ? AND a.id IN ${VALID_AUCTION_IDS}
            `);
            const highestBid = db.prepare(`
                SELECT b.amount, u.name AS user_name
                FROM bids b
                JOIN users u ON u.id = b.user_id
                JOIN auctions a ON a.id = b.auction_id
                WHERE a.item_id = ? AND a.status = 'RUNNING'
                ORDER BY b.amount DESC LIMIT 1
            `);

            return db
                .prepare('SELECT * FROM items ORDER BY id DESC')
                .all()
                .map((row) => {
                    const last = lastAuction.get(row.id);
                    const valid = validResult.get(row.id);
                    const bid = row.status === ITEM_STATUS.RUNNING ? highestBid.get(row.id) : null;
                    return {
                        ...serializeItem(row),
                        hasBeenAuctioned: !!last,
                        lastAuctionUnsold: !!last && !last.winner_user_id,
                        result: valid
                            ? {
                                  auctionId: valid.id,
                                  winnerId: valid.winner_id,
                                  winnerName: valid.winner_name,
                                  finalPrice: valid.final_price,
                                  paid: !!valid.paid_at,
                              }
                            : null,
                        currentHighestBid: bid ? { userName: bid.user_name, amount: bid.amount } : null,
                    };
                });
        },

        /** Public preview list (newest first), cursor-paginated by id. */
        listPage(cursor, limit = 10) {
            const size = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
            const rows = cursor
                ? db.prepare('SELECT * FROM items WHERE id < ? ORDER BY id DESC LIMIT ?').all(cursor, size)
                : db.prepare('SELECT * FROM items ORDER BY id DESC LIMIT ?').all(size);
            return {
                items: rows.map(serializeItem),
                nextCursor: rows.length === size ? rows[rows.length - 1].id : null,
            };
        },

        create(input) {
            const result = insert(parseItemInput(input));
            return serializeItem(getRow(result.lastInsertRowid));
        },

        /** All-or-nothing import. Reports the 1-based row number of the first invalid row. */
        createBulk(inputs) {
            if (!Array.isArray(inputs) || inputs.length === 0) {
                throw badRequest('ITEMS_REQUIRED', '등록할 물품이 없습니다.');
            }
            if (inputs.length > 1000) throw badRequest('ITEMS_TOO_MANY', '한 번에 1,000개까지 등록할 수 있습니다.');

            const parsed = inputs.map((input, index) => {
                try {
                    return parseItemInput(input);
                } catch (err) {
                    throw badRequest(err.code || 'ITEM_INVALID', `${index + 1}번째 물품: ${err.message}`);
                }
            });
            db.transaction(() => parsed.forEach(insert))();
            return parsed.length;
        },

        update(id, input) {
            const row = requireRow(id);
            const next = parseItemInput(input);
            const auctioned = row.status === ITEM_STATUS.RUNNING || row.status === ITEM_STATUS.CLOSED;
            if (auctioned && next.startPrice !== row.start_price) {
                throw conflict('ITEM_PRICE_LOCKED', '경매가 진행 중이거나 종료된 물품은 시작가를 변경할 수 없습니다.');
            }
            db.prepare(
                'UPDATE items SET title = ?, start_price = ?, provider = ?, category = ?, description = ? WHERE id = ?'
            ).run(next.title, next.startPrice, next.provider, next.category, next.description, id);
            return serializeItem(getRow(id));
        },

        /** Sets (or clears, with null) the image file name. Returns the previous file name. */
        setImage(id, fileName) {
            const row = requireRow(id);
            db.prepare('UPDATE items SET image_path = ? WHERE id = ?').run(fileName, id);
            return row.image_path || null;
        },

        /** Deletes an item with its auctions and bids. Returns the image file name to clean up. */
        remove(id) {
            const row = requireRow(id);
            if (row.status === ITEM_STATUS.RUNNING) {
                throw conflict('ITEM_RUNNING', '경매가 진행 중인 물품은 삭제할 수 없습니다. 먼저 경매를 종료해주세요.');
            }
            db.transaction(() => {
                db.prepare('DELETE FROM bids WHERE auction_id IN (SELECT id FROM auctions WHERE item_id = ?)').run(id);
                db.prepare('DELETE FROM auctions WHERE item_id = ?').run(id);
                db.prepare('DELETE FROM items WHERE id = ?').run(id);
            })();
            return row.image_path || null;
        },
    };
};

module.exports.serializeItem = serializeItem;
module.exports.parseItemInput = parseItemInput;
