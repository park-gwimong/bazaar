const createSettings = require('./settings');
const createUsers = require('./users');
const createItems = require('./items');
const createAuctions = require('./auctions');
const createSettlement = require('./settlement');

/** Builds the data-access layer on top of an open database. */
function createModels(db, { defaults } = {}) {
    const settings = createSettings(db, defaults);
    return {
        settings,
        users: createUsers(db),
        items: createItems(db),
        auctions: createAuctions(db, settings),
        settlement: createSettlement(db),
    };
}

module.exports = { createModels };
