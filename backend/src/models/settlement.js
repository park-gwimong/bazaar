const { badRequest, conflict, forbidden, notFound } = require('../utils/errors');
const { VALID_AUCTION_IDS } = require('./validAuctions');
const { serializeDonor } = require('./donors');

const donorForWin = (win, designatedBeneficiary) => win.donor_id ? serializeDonor({
    ...win, id: win.donor_id, name: win.provider,
}, designatedBeneficiary) : null;

const confirmerForWin = (win, manager) => {
    if (win.donation_mode === 'SELF' && win.owner_user_id) {
        return { role: 'DONOR', userId: win.owner_user_id, name: win.owner_name };
    }
    if (win.donation_mode === 'BENEFICIARY' && manager) {
        return { role: 'MANAGER', userId: manager.id, name: manager.name };
    }
    return { role: 'ADMIN', userId: null, name: null };
};

const statusForWin = (win) => win.paid_at ? 'PAID' : win.payment_reported_at ? 'REPORTED' : 'UNPAID';
const paymentStatus = (user) => {
    if (!user.wonItems.length) return 'NONE';
    if (user.paidAmount === user.total) return 'PAID';
    if (user.reportedAmount > 0) return 'REPORTED';
    return user.paidAmount > 0 ? 'PARTIAL' : 'UNPAID';
};

const itemDetails = (win) => ({
    auctionId: win.id,
    title: win.title,
    provider: win.provider,
    status: win.status,
    reportedAt: win.payment_reported_at,
    paidAt: win.paid_at,
});

const isBuyer = (userId) => (win) => win.winner_user_id === userId;
const isConfirmer = (userId) => (win) => win.confirmer.userId !== null && win.confirmer.userId === userId;
const adminCanConfirm = (win) => win.confirmer.role === 'ADMIN';
const historyFor = (wins, userId) => wins.filter(isBuyer(userId)).map((win) => ({
    ...itemDetails(win),
    donor: win.donor,
    finalPrice: win.final_price,
    endTime: win.end_time,
    paid: win.status === 'PAID',
    returned: !!win.payment_returned_at,
    confirmerRole: win.confirmer.role,
    canReport: !!win.donor?.bankAccount && win.status !== 'PAID',
}));

const settlementNotFound = () => notFound('SETTLEMENT_NOT_FOUND', '현재 정산 대상이 아닙니다. 낙찰 내역을 새로 불러와주세요.');
const validatePaid = (paid) => {
    if (typeof paid !== 'boolean') throw badRequest('PAYMENT_STATUS_INVALID', '입금 확인 여부를 선택해주세요.');
};
const requireAdminConfirmer = (win) => {
    if (!adminCanConfirm(win)) {
        throw forbidden('CONFIRMER_REQUIRED', '이 입금은 받는 분이 직접 확인해요. 내역을 새로 불러와주세요.');
    }
};
const requireUnconfirmed = (win) => {
    if (win.status === 'PAID') {
        throw conflict('PAYMENT_ALREADY_CONFIRMED', '이미 입금이 확인된 물품이 있어요. 내역을 새로 불러와주세요.');
    }
};

/** Totals, rankings and payment tracking. Everything here is based on valid auctions only. */
module.exports = (db, settings) => {
    const validWins = ({
        ids, userId, manager = settings.getBeneficiaryManager(), beneficiary = settings.getDesignatedBeneficiary(),
    } = {}) => {
        const params = [];
        let filter = '';
        if (ids) {
            filter = `AND a.id IN (${ids.map(() => '?').join(', ')})`;
            params.push(...ids);
        } else if (userId !== undefined && manager?.id !== userId) {
            filter = 'AND (a.winner_user_id = ? OR d.owner_user_id = ?)';
            params.push(userId, userId);
        }
        return db.prepare(`
            SELECT a.id, a.winner_user_id, a.final_price, a.end_time, a.paid_at, a.payment_reported_at,
                   a.payment_returned_at, buyer.name AS buyer_name, paid_by.name AS confirmed_by,
                   i.title, i.provider, i.donor_id, d.donation_mode, d.beneficiary, d.bank_name,
                   d.bank_account, d.bank_holder, owner.id AS owner_user_id, owner.name AS owner_name
            FROM auctions a JOIN items i ON i.id = a.item_id
            JOIN users buyer ON buyer.id = a.winner_user_id
            LEFT JOIN donors d ON d.id = i.donor_id
            LEFT JOIN users owner ON owner.id = d.owner_user_id
            LEFT JOIN users paid_by ON paid_by.id = a.paid_by_user_id
            WHERE a.id IN ${VALID_AUCTION_IDS} ${filter}
            ORDER BY a.id
        `).all(...params).map((win) => ({
            ...win,
            donor: donorForWin(win, beneficiary),
            confirmer: confirmerForWin(win, manager),
            status: statusForWin(win),
        }));
    };

    const selectedWins = (auctionIds, matches) => {
        const ids = Array.isArray(auctionIds) && auctionIds.length <= 200 ? [...new Set(auctionIds)] : [];
        if (!ids.length || ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
            throw badRequest('AUCTION_IDS_INVALID', '정산할 물품을 1개 이상 200개 이하로 선택해주세요.');
        }
        const wins = validWins({ ids });
        if (wins.length !== ids.length || !wins.every(matches)) throw settlementNotFound();
        return wins;
    };
    const adminWin = (auctionId) => {
        if (!Number.isSafeInteger(auctionId) || auctionId <= 0) throw settlementNotFound();
        const [win] = validWins({ ids: [auctionId] });
        if (!win) throw settlementNotFound();
        requireAdminConfirmer(win);
        return win;
    };

    const saveReport = db.prepare('UPDATE auctions SET payment_reported_at = ?, payment_returned_at = ? WHERE id = ?');
    const confirm = db.prepare('UPDATE auctions SET paid_at = ?, paid_by_user_id = ?, payment_returned_at = NULL WHERE id = ?');
    const undo = db.prepare('UPDATE auctions SET paid_at = NULL, paid_by_user_id = NULL WHERE id = ?');

    const setReported = (win, reported, now) => {
        requireUnconfirmed(win);
        if (reported && !win.donor?.bankAccount) {
            throw conflict('BANK_ACCOUNT_NOT_READY', '입금 계좌가 아직 준비되지 않았어요. 운영진에게 문의해주세요.');
        }
        if ((win.status === 'REPORTED') === reported) return 0;
        return saveReport.run(reported ? now : null, null, win.id).changes;
    };
    const returnPayment = (win, now) => {
        requireUnconfirmed(win);
        if (win.status !== 'REPORTED') return 0;
        return saveReport.run(null, now, win.id).changes;
    };
    const setPaid = (win, paid, now) => {
        if ((win.status === 'PAID') === paid) return 0;
        return paid ? confirm.run(now, win.confirmer.userId, win.id).changes : undo.run(win.id).changes;
    };
    const updateAll = (wins, change) => {
        const now = new Date().toISOString();
        return wins.reduce((updated, win) => updated + change(win, now), 0);
    };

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
            return historyFor(validWins({ userId }), userId);
        },

        userSettlement(userId) {
            const manager = settings.getBeneficiaryManager();
            const wins = validWins({ userId, manager });
            const receive = wins.filter(isConfirmer(userId)).map((win) => ({
                ...itemDetails(win),
                price: win.final_price,
                buyerName: win.buyer_name,
                own: win.winner_user_id === userId,
                role: win.confirmer.role,
            }));
            return {
                pay: historyFor(wins, userId),
                receive,
                isConfirmer: manager?.id === userId ||
                    !!db.prepare("SELECT 1 FROM donors WHERE owner_user_id = ? AND donation_mode = 'SELF'").get(userId),
                pendingCount: receive.filter((item) => item.status === 'REPORTED').length,
            };
        },

        reportPayments: db.transaction((userId, auctionIds, reported) => {
            if (typeof reported !== 'boolean') throw badRequest('PAYMENT_STATUS_INVALID', '입금 알림 여부를 선택해주세요.');
            const wins = selectedWins(auctionIds, isBuyer(userId));
            return { updated: updateAll(wins, (win, now) => setReported(win, reported, now)) };
        }),

        confirmPayments: db.transaction((userId, auctionIds, paid) => {
            validatePaid(paid);
            const wins = selectedWins(auctionIds, isConfirmer(userId));
            return { updated: updateAll(wins, (win, now) => setPaid(win, paid, now)) };
        }),

        returnPayments: db.transaction((userId, auctionIds) => {
            const wins = selectedWins(auctionIds, isConfirmer(userId));
            return { updated: updateAll(wins, returnPayment) };
        }),

        beneficiaryReport() {
            const beneficiary = settings.getDesignatedBeneficiary();
            const manager = settings.getBeneficiaryManager();
            const totals = { total: 0, paid: 0, reported: 0, unpaid: 0 };
            const items = [];
            for (const win of validWins({ beneficiary, manager })) {
                if (win.donation_mode !== 'BENEFICIARY') continue;
                totals.total += win.final_price;
                totals[win.status.toLowerCase()] += win.final_price;
                items.push({
                    ...itemDetails(win),
                    buyerName: win.buyer_name,
                    price: win.final_price,
                    confirmedBy: win.confirmed_by,
                });
            }
            return { beneficiary: beneficiary?.name ?? null, manager, totals, items };
        },

        /** Admin: every participant with what they won, owe and have paid. Highest total first. */
        userSummaries() {
            const users = new Map(
                db
                    .prepare('SELECT id, name, pin_hash IS NOT NULL AS has_pin FROM users')
                    .all()
                    .map((user) => [
                        user.id,
                        { id: user.id, name: user.name, hasPin: !!user.has_pin, total: 0, paidAmount: 0, reportedAmount: 0, wonItems: [] },
                    ])
            );

            for (const win of validWins()) {
                const user = users.get(win.winner_user_id);
                if (!user) continue;
                user.total += win.final_price;
                if (win.status === 'PAID') user.paidAmount += win.final_price;
                if (win.status === 'REPORTED') user.reportedAmount += win.final_price;
                user.wonItems.push({
                    ...itemDetails(win),
                    donor: win.donor,
                    price: win.final_price,
                    paid: win.status === 'PAID',
                    confirmer: { role: win.confirmer.role, name: win.confirmer.name },
                    adminCanConfirm: adminCanConfirm(win),
                    confirmedBy: win.confirmed_by,
                });
            }

            return [...users.values()]
                .map((user) => ({ ...user, unpaidAmount: user.total - user.paidAmount, paymentStatus: paymentStatus(user) }))
                .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'));
        },

        setUserPaid: db.transaction((userId, paid, auctionIds) => {
            validatePaid(paid);
            if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) {
                throw notFound('USER_NOT_FOUND', '참가자를 찾을 수 없습니다.');
            }
            let wins;
            if (auctionIds === undefined) {
                wins = validWins({ userId }).filter(isBuyer(userId)).filter(adminCanConfirm);
            } else {
                wins = selectedWins(auctionIds, isBuyer(userId));
                wins.forEach(requireAdminConfirmer);
            }
            return updateAll(wins, (win, now) => setPaid(win, paid, now));
        }),

        setAuctionPaid: db.transaction((auctionId, paid) => {
            validatePaid(paid);
            const win = adminWin(auctionId);
            const paidAt = paid ? win.paid_at || new Date().toISOString() : null;
            setPaid(win, paid, paidAt);
            return { auctionId, paid, paidAt };
        }),

        returnAuction: db.transaction((auctionId) => ({
            updated: returnPayment(adminWin(auctionId), new Date().toISOString()),
        })),
    };
};
