const { badRequest, conflict, notFound, forbidden } = require('../utils/errors');
const { VALID_AUCTION_IDS, assertNoPendingReport } = require('./validAuctions');

const serializeDonor = (row, designatedBeneficiary = null) => row ? {
    id: row.id,
    name: row.name,
    donationMode: row.donation_mode || null,
    beneficiary: row.donation_mode === 'BENEFICIARY' ? designatedBeneficiary?.name || '' : '',
    bankAccount: row.donation_mode === 'BENEFICIARY' ? designatedBeneficiary?.bankAccount || null
        : row.donation_mode === 'SELF' && row.bank_account ? { bank: row.bank_name, account: row.bank_account, holder: row.bank_holder } : null,
} : null;

module.exports = (db, settings) => {
    const serialize = (row) => serializeDonor(row, settings.getDesignatedBeneficiary());
    const get = (id) => serialize(db.prepare('SELECT * FROM donors WHERE id = ?').get(id));
    const requireDonor = (id) => {
        const donor = get(id);
        if (!donor) throw notFound('DONOR_NOT_FOUND', '기부자를 찾을 수 없습니다. 목록을 새로 불러와주세요.');
        return donor;
    };
    const parseName = (input = {}) => {
        const name = String(input.name ?? '').trim();
        if (!name || name.length > 50) {
            throw badRequest('DONOR_NAME_INVALID', '기부자 이름은 1~50자로 입력해주세요.');
        }
        return name;
    };
    const checkDuplicate = (name, id = 0) => {
        if (db.prepare('SELECT id FROM donors WHERE name = ? AND id <> ?').get(name, id)) {
            throw conflict('DONOR_NAME_TAKEN', '이미 등록된 기부자 이름이에요. 본인이라면 참여자로 등록한 뒤 운영진에게 계정 연결을 요청해주세요. 동명이인은 소속 등으로 구분해주세요.');
        }
    };
    const getForUser = (userId) => {
        const donor = serialize(db.prepare('SELECT * FROM donors WHERE owner_user_id = ?').get(userId));
        return donor ? { ...donor, bankAccount: donor.donationMode === 'SELF' ? donor.bankAccount : null } : null;
    };
    const parseDetails = (input = {}, previous = {}) => {
        const name = parseName({ name: input.name === undefined ? previous.name : input.name });
        const donationMode = input.donationMode === undefined ? previous.donationMode : input.donationMode;
        if (!['SELF', 'BENEFICIARY'].includes(donationMode)) {
            throw badRequest('INVALID_DONATION_MODE', '이 기부자의 기부 방식을 선택해주세요.');
        }
        if (donationMode === 'BENEFICIARY') {
            // Only the event's designated destination is used; stale per-donor fields cannot override it.
            return { name, donationMode, beneficiary: '', bankAccount: { bank: '', account: '', holder: '' } };
        }
        const accountInput = input.bankAccount === undefined
            ? (previous.donationMode === 'SELF' ? previous.bankAccount : null) : input.bankAccount;
        const bankAccount = {
            bank: String(accountInput?.bank ?? '').trim(),
            account: String(accountInput?.account ?? '').trim(),
            holder: String(accountInput?.holder ?? '').trim(),
        };
        if (!bankAccount.bank || !bankAccount.account || !bankAccount.holder) {
            throw badRequest('BANK_ACCOUNT_REQUIRED', '입금받을 은행명, 계좌번호, 예금주를 모두 입력해주세요.');
        }
        if (bankAccount.bank.length > 30 || bankAccount.account.length > 40 || bankAccount.holder.length > 30) {
            throw badRequest('BANK_ACCOUNT_INVALID', '은행명·예금주는 30자, 계좌번호는 40자 이내로 입력해주세요.');
        }
        return { name, donationMode, beneficiary: '', bankAccount };
    };

    return {
        get: requireDonor,
        getForUser,
        requireForUser(userId) {
            const donor = getForUser(userId);
            if (!donor) throw forbidden('DONOR_REQUIRED', '물품을 등록하려면 먼저 기부자로 등록하거나 운영진에게 본인 계정 연결을 요청해주세요.');
            return donor;
        },
        createForUser(userId, input) {
            if (getForUser(userId)) throw conflict('DONOR_ALREADY_REGISTERED', '이미 기부자로 등록했어요. 내 기부자 정보를 수정해주세요.');
            return db.transaction(() => {
                const donor = this.create(input);
                this.setOwner(donor.id, userId);
                return getForUser(userId);
            })();
        },
        updateForUser(userId, input = {}) {
            const donor = getForUser(userId);
            if (!donor) throw notFound('DONOR_NOT_FOUND', '먼저 기부자로 등록해주세요.');
            this.update(donor.id, { name: input.name, donationMode: input.donationMode, bankAccount: input.bankAccount });
            return getForUser(userId);
        },
        setOwner(id, userId) {
            requireDonor(id);
            if (userId !== null) {
                if (!Number.isSafeInteger(userId) || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(userId)) {
                    throw badRequest('DONOR_OWNER_INVALID', '연결할 본인 계정을 선택해주세요.');
                }
                if (db.prepare('SELECT 1 FROM donors WHERE owner_user_id = ? AND id <> ?').get(userId, id)) {
                    throw conflict('DONOR_OWNER_TAKEN', '이 계정은 이미 다른 기부자와 연결되어 있어요.');
                }
            }
            db.prepare('UPDATE donors SET owner_user_id = ? WHERE id = ?').run(userId, id);
        },
        list() {
            return db.prepare(`
                SELECT d.*, u.name AS ownerName, COUNT(i.id) AS itemCount,
                       COALESCE(SUM(a.final_price), 0) AS total
                FROM donors d LEFT JOIN items i ON i.donor_id = d.id
                LEFT JOIN users u ON u.id = d.owner_user_id
                LEFT JOIN auctions a ON a.item_id = i.id AND a.id IN ${VALID_AUCTION_IDS}
                GROUP BY d.id ORDER BY d.id DESC
            `).all().map((row) => ({ ...serialize(row), ownerUserId: row.owner_user_id, ownerName: row.ownerName, itemCount: row.itemCount, total: row.total }));
        },
        create(input) {
            const { name, donationMode, beneficiary, bankAccount } = parseDetails(input);
            checkDuplicate(name);
            const result = db.prepare(`INSERT INTO donors (name, donation_mode, beneficiary, bank_name, bank_account, bank_holder)
                VALUES (?, ?, ?, ?, ?, ?)`).run(name, donationMode, beneficiary, bankAccount.bank, bankAccount.account, bankAccount.holder);
            return get(result.lastInsertRowid);
        },
        // CSV / legacy item imports register a name without guessing the donor's destination.
        findOrCreate(name) {
            name = parseName({ name });
            const existing = db.prepare('SELECT * FROM donors WHERE name = ?').get(name);
            if (existing) return serialize(existing);
            const result = db.prepare('INSERT INTO donors (name) VALUES (?)').run(name);
            return get(result.lastInsertRowid);
        },
        update(id, input) {
            db.transaction(() => {
                const previous = requireDonor(id);
                if (input?.donationMode !== undefined && input.donationMode !== previous.donationMode) {
                    assertNoPendingReport(db, { donorId: id });
                }
                const { name, donationMode, beneficiary, bankAccount } = parseDetails(input, previous);
                checkDuplicate(name, id);
                db.prepare(`UPDATE donors SET name = ?, donation_mode = ?, beneficiary = ?, bank_name = ?, bank_account = ?, bank_holder = ? WHERE id = ?`)
                    .run(name, donationMode, beneficiary, bankAccount.bank, bankAccount.account, bankAccount.holder, id);
                db.prepare('UPDATE items SET provider = ? WHERE donor_id = ?').run(name, id);
            })();
            return get(id);
        },
        remove(id) {
            requireDonor(id);
            if (db.prepare('SELECT 1 FROM items WHERE donor_id = ?').get(id)) {
                throw conflict('DONOR_HAS_ITEMS', '등록된 물품이 있는 기부자는 삭제할 수 없습니다. 먼저 물품의 기부자를 변경해주세요.');
            }
            db.prepare('DELETE FROM donors WHERE id = ?').run(id);
        },
    };
};

module.exports.serializeDonor = serializeDonor;
