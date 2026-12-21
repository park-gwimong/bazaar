const crypto = require('crypto');
const {
    BAZAAR_STATUS,
    DEFAULT_AUCTION_DURATION_SECONDS,
    DEFAULT_BID_INCREMENT,
    MAX_BID_AMOUNT,
} = require('../constants');
const { badRequest } = require('../utils/errors');

const KEYS = {
    status: 'BAZAAR_STATUS',
    startTime: 'BAZAAR_START_TIME',
    auctionDuration: 'AUCTION_DURATION',
    bidIncrement: 'BID_INCREMENT',
    eventTitle: 'EVENT_TITLE',
    designatedBeneficiary: 'DESIGNATED_BENEFICIARY',
    beneficiaryManagerUserId: 'BENEFICIARY_MANAGER_USER_ID',
    sessionSecret: 'SESSION_SECRET',
};

const cleanText = (value, max) => String(value ?? '').trim().slice(0, max);

module.exports = (db, defaults = {}) => {
    const get = (key) => {
        const row = db.prepare('SELECT value FROM config WHERE key = ?').get(key);
        return row ? row.value : null;
    };
    const set = (key, value) => {
        db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run(key, String(value));
    };

    const seedDefaults = () => {
        if (!get(KEYS.startTime)) {
            set(KEYS.startTime, new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString());
        }
        if (!get(KEYS.status)) set(KEYS.status, BAZAAR_STATUS.SCHEDULED);
        if (!get(KEYS.auctionDuration)) set(KEYS.auctionDuration, DEFAULT_AUCTION_DURATION_SECONDS);
    };
    seedDefaults();

    const getStatus = () => get(KEYS.status) || BAZAAR_STATUS.SCHEDULED;
    const getAuctionDuration = () => parseInt(get(KEYS.auctionDuration), 10) || DEFAULT_AUCTION_DURATION_SECONDS;
    const getBidIncrement = () => parseInt(get(KEYS.bidIncrement), 10) || DEFAULT_BID_INCREMENT;
    const getDesignatedBeneficiary = () => {
        const value = get(KEYS.designatedBeneficiary);
        return value ? JSON.parse(value) : null;
    };
    const getBeneficiaryManager = () => db.prepare(`
        SELECT id, name FROM users WHERE id = (SELECT value FROM config WHERE key = ?)
    `).get(KEYS.beneficiaryManagerUserId) || null;

    return {
        getStatus,
        getAuctionDuration,
        getBidIncrement,
        getDesignatedBeneficiary,
        getBeneficiaryManager,

        setStatus(status) {
            if (!Object.values(BAZAAR_STATUS).includes(status)) {
                throw badRequest('INVALID_STATUS', '알 수 없는 바자회 상태입니다.');
            }
            set(KEYS.status, status);
        },

        /** Everything a client needs to render, safe to expose publicly. */
        getPublic() {
            return {
                bazaarStatus: getStatus(),
                startTime: get(KEYS.startTime),
                eventTitle: get(KEYS.eventTitle) || defaults.eventTitle || '자선 바자회',
                auctionDuration: getAuctionDuration(),
                bidIncrement: getBidIncrement(),
                maxBidAmount: MAX_BID_AMOUNT,
            };
        },

        getAdmin() {
            return {
                ...this.getPublic(),
                designatedBeneficiary: getDesignatedBeneficiary(),
                beneficiaryManager: getBeneficiaryManager(),
            };
        },

        /** Partial update from the admin dashboard. Only provided fields change. */
        update(input = {}) {
            const changes = [];
            if (['donationMode', 'beneficiary', 'bankAccount'].some((key) => input[key] !== undefined)) {
                throw badRequest('DONATION_SETTINGS_MOVED', '기부 방식과 입금 계좌는 기부자 메뉴에서 각각 설정해주세요.');
            }
            if (input.designatedBeneficiary !== undefined) {
                const name = String(input.designatedBeneficiary?.name ?? '').trim();
                if (!name || name.length > 80) {
                    throw badRequest('BENEFICIARY_REQUIRED', '바자회 지정 기부처 이름을 1~80자로 입력해주세요.');
                }
                const account = input.designatedBeneficiary?.bankAccount;
                const bankAccount = {
                    bank: String(account?.bank ?? '').trim(),
                    account: String(account?.account ?? '').trim(),
                    holder: String(account?.holder ?? '').trim(),
                };
                if (!bankAccount.bank || !bankAccount.account || !bankAccount.holder) {
                    throw badRequest('BANK_ACCOUNT_REQUIRED', '지정 기부처의 은행명, 계좌번호, 예금주를 모두 입력해주세요.');
                }
                if (bankAccount.bank.length > 30 || bankAccount.account.length > 40 || bankAccount.holder.length > 30) {
                    throw badRequest('BANK_ACCOUNT_INVALID', '은행명·예금주는 30자, 계좌번호는 40자 이내로 입력해주세요.');
                }
                changes.push([KEYS.designatedBeneficiary, JSON.stringify({ name, bankAccount })]);
            }
            if (input.beneficiaryManagerUserId !== undefined) {
                const id = input.beneficiaryManagerUserId;
                if (id !== null && (!Number.isSafeInteger(id) || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(id))) {
                    throw badRequest('BENEFICIARY_MANAGER_INVALID', '담당자로 지정할 계정을 선택해주세요.');
                }
                changes.push([KEYS.beneficiaryManagerUserId, id]);
            }

            if (input.startTime !== undefined) {
                const date = new Date(input.startTime);
                if (Number.isNaN(date.getTime())) throw badRequest('INVALID_START_TIME', '시작 시간이 올바르지 않습니다.');
                changes.push([KEYS.startTime, date.toISOString()]);
            }
            if (input.auctionDuration !== undefined) {
                const seconds = Number(input.auctionDuration);
                if (!Number.isInteger(seconds) || seconds < 10 || seconds > 3600) {
                    throw badRequest('INVALID_DURATION', '경매 시간은 10초에서 3600초 사이로 입력해주세요.');
                }
                changes.push([KEYS.auctionDuration, seconds]);
            }
            if (input.bidIncrement !== undefined) {
                const increment = Number(input.bidIncrement);
                if (!Number.isInteger(increment) || increment < 1 || increment > 100000) {
                    throw badRequest('INVALID_INCREMENT', '최소 인상폭은 1원에서 100,000원 사이로 입력해주세요.');
                }
                changes.push([KEYS.bidIncrement, increment]);
            }
            if (input.eventTitle !== undefined) {
                const title = cleanText(input.eventTitle, 80);
                if (!title) throw badRequest('INVALID_TITLE', '행사명을 입력해주세요.');
                changes.push([KEYS.eventTitle, title]);
            }

            db.transaction(() => {
                for (const [key, value] of changes) {
                    if (value === null) db.prepare('DELETE FROM config WHERE key = ?').run(key);
                    else set(key, value);
                }
            })();
        },

        /** Session signing secret. Generated once and persisted so sessions survive restarts. */
        getSessionSecret() {
            let secret = get(KEYS.sessionSecret);
            if (!secret) {
                secret = crypto.randomBytes(32).toString('hex');
                set(KEYS.sessionSecret, secret);
            }
            return secret;
        },
    };
};
