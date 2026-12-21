const { ITEM_STATUS, MAX_BID_AMOUNT } = require('../constants');
const { badRequest, notFound, conflict } = require('../utils/errors');
const { VALID_AUCTION_IDS, assertNoPendingReport } = require('./validAuctions');

const imageUrl = (fileName) => `/uploads/${fileName}`;

/** `imageFiles`: the item's photo file names in display order; the first is the cover. */
const serializeItem = (row, imageFiles = []) =>
    row ? {
        id: row.id,
        title: row.title,
        startPrice: row.start_price,
        provider: row.provider,
        donorId: row.donor_id || null,
        category: row.category || null,
        description: row.description || null,
        imageUrl: imageFiles.length ? imageUrl(imageFiles[0]) : null,
        images: imageFiles.map(imageUrl),
        status: row.status || ITEM_STATUS.NONE,
        likeCount: row.like_count || 0,
        liked: !!row.liked,
        ...(row.liker_names ? { likerNames: row.liker_names } : {}),
    } : null;

/** How many liker names an item carries; the rest are only counted. */
const LIKER_PREVIEW = 3;
/** The full likers list is capped; a bazaar never comes close. */
const LIKER_LIST_MAX = 500;

/** Item columns plus the like count and whether the viewer (first bound parameter, or null) liked it. */
const ITEM_WITH_LIKES = `
    SELECT i.*,
        (SELECT COUNT(*) FROM item_likes l WHERE l.item_id = i.id) AS like_count,
        EXISTS (SELECT 1 FROM item_likes l WHERE l.item_id = i.id AND l.user_id = ?) AS liked
    FROM items i`;

const text = (value, max) => String(value ?? '').trim().slice(0, max);

/** Shared validation for donor/admin registration and CSV imports. */
function parseItemInput(input = {}) {
    const title = text(input.title, 100);
    const provider = text(input.provider, 50);
    const donorId = input.donorId == null || input.donorId === '' ? null : Number(input.donorId);
    const startPrice = Number(input.startPrice);

    if (!title) throw badRequest('ITEM_TITLE_REQUIRED', '물품명을 입력해주세요.');
    if (donorId !== null && (!Number.isSafeInteger(donorId) || donorId <= 0)) {
        throw badRequest('ITEM_DONOR_INVALID', '등록된 기부자를 선택해주세요.');
    }
    if (!provider && donorId === null) throw badRequest('ITEM_PROVIDER_REQUIRED', '기부자를 선택하거나 등록해주세요.');
    if (!Number.isInteger(startPrice) || startPrice < 0 || startPrice > MAX_BID_AMOUNT) {
        throw badRequest(
            'ITEM_PRICE_INVALID',
            `시작가는 0원에서 ${MAX_BID_AMOUNT.toLocaleString('ko-KR')}원 사이의 정수로 입력해주세요.`
        );
    }

    return {
        title,
        provider,
        donorId,
        startPrice,
        category: text(input.category, 30) || null,
        description: text(input.description, 500) || null,
    };
}

/** Serializes item rows together with their photos. */
function createItemSerializer(db) {
    const imagesOf = db.prepare('SELECT file_name FROM item_images WHERE item_id = ? ORDER BY position, id');
    const imageFiles = (itemId) => imagesOf.all(itemId).map((image) => image.file_name);
    return { imageFiles, serialize: (row, extra = {}) => (row ? serializeItem({ ...row, ...extra }, imageFiles(row.id)) : null) };
}

module.exports = (db, donors) => {
    const { imageFiles, serialize } = createItemSerializer(db);
    const getRow = (id) => db.prepare('SELECT * FROM items WHERE id = ?').get(id);
    const requireRow = (id) => {
        const row = getRow(id);
        if (!row) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
        return row;
    };
    /** Another donor's item reads as missing so ids of foreign items are not confirmed. */
    const requireOwnedEditable = (id, donorId) => {
        const row = Number.isSafeInteger(id) ? getRow(id) : null;
        if (!row || row.donor_id !== donorId) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
        if ((row.status || ITEM_STATUS.NONE) !== ITEM_STATUS.NONE) {
            throw conflict('ITEM_LOCKED', '경매 순서에 오른 물품은 수정하거나 삭제할 수 없어요. 운영진에게 문의해주세요.');
        }
        return row;
    };

    // Like SNS feeds, the viewer is left out of the names: the client shows them as "회원님" from `liked`.
    const recentLikers = db.prepare(`
        SELECT u.name FROM item_likes l JOIN users u ON u.id = l.user_id
        WHERE l.item_id = ? AND l.user_id IS NOT ? ORDER BY l.created_at DESC, l.rowid DESC LIMIT ${LIKER_PREVIEW}
    `);
    const likerNames = (itemId, viewerId) => recentLikers.all(itemId, viewerId).map((row) => row.name);
    /** Serializes list rows with the names of their most recent likers other than the viewer. */
    const withLikers = (viewerId) => (row) => serialize(row, { liker_names: row.like_count ? likerNames(row.id, viewerId) : [] });

    const resolveDonor = (item) => item.donorId ? donors.get(item.donorId) : donors.findOrCreate(item.provider);
    const insert = (item) => {
        const donor = resolveDonor(item);
        return db
            .prepare(
                `INSERT INTO items (title, start_price, provider, donor_id, category, description, status)
                 VALUES (?, ?, ?, ?, ?, ?, '${ITEM_STATUS.NONE}')`
            )
            .run(item.title, item.startPrice, donor.name, donor.id, item.category, item.description);
    };

    const insertImage = db.prepare('INSERT INTO item_images (item_id, file_name, position) VALUES (?, ?, ?)');
    /**
     * Replaces the item's photos with `images` ({ files, created } from the image store), in that order.
     * A file not created by this request must already belong to the item, so a client cannot claim
     * another item's photo. Returns the file names the item no longer uses. Call inside a transaction.
     */
    const replaceImages = (itemId, images) => {
        const current = imageFiles(itemId);
        const created = new Set(images.created);
        const files = images.files;
        if (new Set(files).size !== files.length || files.some((file) => !created.has(file) && !current.includes(file))) {
            throw badRequest('IMAGES_INVALID', '사진 정보가 바뀌었어요. 화면을 새로고침한 뒤 다시 시도해주세요.');
        }
        db.prepare('DELETE FROM item_images WHERE item_id = ?').run(itemId);
        files.forEach((file, position) => insertImage.run(itemId, file, position));
        return current.filter((file) => !files.includes(file));
    };

    return {
        get: (id) => serialize(getRow(id)),

        /** One item for the public detail page, with likes like the catalog. `viewerId` marks the viewer's like. */
        getDetail(id, viewerId = null) {
            const row = Number.isSafeInteger(id) ? db.prepare(`${ITEM_WITH_LIKES} WHERE i.id = ?`).get(viewerId, id) : null;
            if (!row) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
            return withLikers(viewerId)(row);
        },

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
                        ...serialize(row),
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

        /** Public preview list (newest first), cursor-paginated by id. `viewerId` marks the viewer's likes. */
        listPage(cursor, limit = 10, viewerId = null) {
            const size = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);
            const rows = cursor
                ? db.prepare(`${ITEM_WITH_LIKES} WHERE i.id < ? ORDER BY i.id DESC LIMIT ?`).all(viewerId, cursor, size)
                : db.prepare(`${ITEM_WITH_LIKES} ORDER BY i.id DESC LIMIT ?`).all(viewerId, size);
            return {
                items: rows.map(withLikers(viewerId)),
                nextCursor: rows.length === size ? rows[rows.length - 1].id : null,
            };
        },

        /** The caller must resolve donorId from the authenticated account for self-service lists. */
        listForDonor(donorId, cursor, limit = 9, viewerId = null) {
            const size = Math.min(Math.max(parseInt(limit, 10) || 9, 1), 50);
            const rows = cursor
                ? db.prepare(`${ITEM_WITH_LIKES} WHERE i.donor_id = ? AND i.id < ? ORDER BY i.id DESC LIMIT ?`).all(viewerId, donorId, cursor, size + 1)
                : db.prepare(`${ITEM_WITH_LIKES} WHERE i.donor_id = ? ORDER BY i.id DESC LIMIT ?`).all(viewerId, donorId, size + 1);
            return { items: rows.slice(0, size).map(withLikers(viewerId)), nextCursor: rows.length > size ? rows[size - 1].id : null };
        },

        /** Items the user liked (newest item first), cursor-paginated by id. */
        listLikedBy(userId, cursor, limit = 9) {
            const size = Math.min(Math.max(parseInt(limit, 10) || 9, 1), 50);
            const mine = 'EXISTS (SELECT 1 FROM item_likes m WHERE m.item_id = i.id AND m.user_id = ?)';
            const rows = cursor
                ? db.prepare(`${ITEM_WITH_LIKES} WHERE ${mine} AND i.id < ? ORDER BY i.id DESC LIMIT ?`).all(userId, userId, cursor, size + 1)
                : db.prepare(`${ITEM_WITH_LIKES} WHERE ${mine} ORDER BY i.id DESC LIMIT ?`).all(userId, userId, size + 1);
            return { items: rows.slice(0, size).map(withLikers(userId)), nextCursor: rows.length > size ? rows[size - 1].id : null };
        },

        /** Everyone who liked the item, most recent first, with the viewer marked. */
        listLikers(id, viewerId = null) {
            if (!Number.isSafeInteger(id) || !getRow(id)) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
            const likers = db.prepare(`
                SELECT u.id, u.name FROM item_likes l JOIN users u ON u.id = l.user_id
                WHERE l.item_id = ? ORDER BY l.created_at DESC, l.rowid DESC LIMIT ${LIKER_LIST_MAX}
            `).all(id);
            const { count } = db.prepare('SELECT COUNT(*) AS count FROM item_likes WHERE item_id = ?').get(id);
            return { likers: likers.map((row) => ({ name: row.name, me: row.id === viewerId })), total: count };
        },

        /** Adds or removes the user's like. Idempotent. Returns the item's like state for that user and its most recent other likers. */
        setLike(id, userId, liked) {
            if (!Number.isSafeInteger(id) || !getRow(id)) throw notFound('ITEM_NOT_FOUND', '물품을 찾을 수 없습니다.');
            if (liked) db.prepare('INSERT OR IGNORE INTO item_likes (user_id, item_id) VALUES (?, ?)').run(userId, id);
            else db.prepare('DELETE FROM item_likes WHERE user_id = ? AND item_id = ?').run(userId, id);
            const { count } = db.prepare('SELECT COUNT(*) AS count FROM item_likes WHERE item_id = ?').get(id);
            return { itemId: id, liked: !!liked, likeCount: count, likerNames: likerNames(id, userId) };
        },

        /** `images`: { files, created } from the image store, or null for no photos. */
        create(input, images = null) {
            const id = db.transaction(() => {
                const itemId = insert(parseItemInput(input)).lastInsertRowid;
                if (images) replaceImages(itemId, images);
                return itemId;
            })();
            return serialize(getRow(id));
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
            db.transaction(() => parsed.forEach((item, index) => {
                try { insert(item); } catch (err) {
                    throw badRequest(err.code || 'ITEM_INVALID', `${index + 1}번째 물품: ${err.message}`);
                }
            }))();
            return parsed.length;
        },

        /**
         * Administrator edit. `images`: null keeps the photos, otherwise { files, created } replaces them.
         * Returns the updated item and the photo files it no longer uses.
         */
        update(id, input, images = null) {
            const removedImages = db.transaction(() => {
                const row = requireRow(id);
                const next = parseItemInput(input);
                const auctioned = row.status === ITEM_STATUS.RUNNING || row.status === ITEM_STATUS.CLOSED;
                if (auctioned && next.startPrice !== row.start_price) {
                    throw conflict('ITEM_PRICE_LOCKED', '경매가 진행 중이거나 종료된 물품은 시작가를 변경할 수 없습니다.');
                }
                const donor = resolveDonor(next);
                if (donor.id !== row.donor_id) assertNoPendingReport(db, { itemId: id });
                db.prepare(
                    'UPDATE items SET title = ?, start_price = ?, provider = ?, donor_id = ?, category = ?, description = ? WHERE id = ?'
                ).run(next.title, next.startPrice, donor.name, donor.id, next.category, next.description, id);
                return images ? replaceImages(id, images) : [];
            })();
            return { item: serialize(getRow(id)), removedImages };
        },

        /**
         * Donor self-service edit. Only the donor's own items that are not yet queued for auction can change.
         * `images`: null keeps the photos, otherwise { files, created } replaces them.
         * Returns the updated item and the photo files it no longer uses.
         */
        updateForDonor(id, donorId, input, images = null) {
            const next = parseItemInput({ ...input, donorId, provider: '' });
            const removedImages = db.transaction(() => {
                requireOwnedEditable(id, donorId);
                db.prepare(
                    'UPDATE items SET title = ?, start_price = ?, category = ?, description = ? WHERE id = ?'
                ).run(next.title, next.startPrice, next.category, next.description, id);
                return images ? replaceImages(id, images) : [];
            })();
            return { item: serialize(getRow(id)), removedImages };
        },

        /** Donor self-service delete; same ownership and status rules as updateForDonor. Returns the photo files to clean up. */
        removeForDonor(id, donorId) {
            return db.transaction(() => {
                requireOwnedEditable(id, donorId);
                const files = imageFiles(id);
                db.prepare('DELETE FROM items WHERE id = ?').run(id);
                return files;
            })();
        },

        /** Deletes an item with its auctions and bids. Returns the photo files to clean up. */
        remove(id) {
            const row = requireRow(id);
            if (row.status === ITEM_STATUS.RUNNING) {
                throw conflict('ITEM_RUNNING', '경매가 진행 중인 물품은 삭제할 수 없습니다. 먼저 경매를 종료해주세요.');
            }
            return db.transaction(() => {
                const files = imageFiles(id);
                db.prepare('DELETE FROM bids WHERE auction_id IN (SELECT id FROM auctions WHERE item_id = ?)').run(id);
                db.prepare('DELETE FROM auctions WHERE item_id = ?').run(id);
                db.prepare('DELETE FROM items WHERE id = ?').run(id);
                return files;
            })();
        },
    };
};

module.exports.createItemSerializer = createItemSerializer;
module.exports.parseItemInput = parseItemInput;
