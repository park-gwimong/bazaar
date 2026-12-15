module.exports = {
    BAZAAR_STATUS: Object.freeze({ SCHEDULED: 'SCHEDULED', LIVE: 'LIVE', ENDED: 'ENDED' }),
    ITEM_STATUS: Object.freeze({ NONE: 'NONE', STANDBY: 'STANDBY', RUNNING: 'RUNNING', CLOSED: 'CLOSED' }),
    AUCTION_STATUS: Object.freeze({ RUNNING: 'RUNNING', CLOSED: 'CLOSED' }),

    MAX_BID_AMOUNT: 999999,
    DEFAULT_AUCTION_DURATION_SECONDS: 120,
    DEFAULT_BID_INCREMENT: 100,
    // Admin "extend" button.
    MANUAL_EXTEND_SECONDS: 30,
    // A bid placed with this much time (or less) left pushes the deadline back.
    SNIPE_WINDOW_MS: 5000,
    SNIPE_EXTEND_MS: 5000,

    NAME_MAX_LENGTH: 20,
    PIN_PATTERN: /^\d{4}$/,
    MAX_IMAGE_BYTES: 2 * 1024 * 1024,
    MAX_ITEM_IMAGES: 5,
};
