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
    beneficiary: 'BENEFICIARY',
    bankName: 'BANK_NAME',
    bankAccount: 'BANK_ACCOUNT',
    bankHolder: 'BANK_HOLDER',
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

    const getBankAccount = () => {
        const bank = get(KEYS.bankName) || defaults.bankName || '';
        const account = get(KEYS.bankAccount) || defaults.bankAccount || '';
        const holder = get(KEYS.bankHolder) || defaults.bankHolder || '';
        // Never show a placeholder account: people would send money to it.
        return account ? { bank, account, holder } : null;
    };

    return {
        getStatus,
        getAuctionDuration,
        getBidIncrement,
        getBankAccount,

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
                beneficiary: get(KEYS.beneficiary) || defaults.beneficiary || '',
                auctionDuration: getAuctionDuration(),
                bidIncrement: getBidIncrement(),
                maxBidAmount: MAX_BID_AMOUNT,
                bankAccount: getBankAccount(),
            };
        },

        /** Partial update from the admin dashboard. Only provided fields change. */
        update(input = {}) {
            const changes = [];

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
            if (input.beneficiary !== undefined) {
                changes.push([KEYS.beneficiary, cleanText(input.beneficiary, 80)]);
            }
            if (input.bankAccount !== undefined) {
                const { bank, account, holder } = input.bankAccount || {};
                changes.push([KEYS.bankName, cleanText(bank, 30)]);
                changes.push([KEYS.bankAccount, cleanText(account, 40)]);
                changes.push([KEYS.bankHolder, cleanText(holder, 30)]);
            }

            db.transaction(() => changes.forEach(([key, value]) => set(key, value)))();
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
