const createSettings = require('./settings');
const createUsers = require('./users');
const createItems = require('./items');
const createAuctions = require('./auctions');
const createSettlement = require('./settlement');
const createDonors = require('./donors');
const { badRequest } = require('../utils/errors');

/** Builds the data-access layer on top of an open database. */
function createModels(db, { defaults } = {}) {
    const settings = createSettings(db, defaults);
    const donors = createDonors(db, settings);
    const users = createUsers(db);
    return {
        settings,
        users,
        donors,
        register: db.transaction((input = {}) => {
            if (!['PARTICIPANT', 'DONOR'].includes(input.registrationType)) {
                throw badRequest('REGISTRATION_TYPE_INVALID', '참여자 또는 기부자를 선택해주세요.');
            }
            const user = users.register(input.name, input.pin);
            if (input.registrationType === 'DONOR') {
                donors.createForUser(user.id, { name: user.name, donationMode: input.donationMode, bankAccount: input.bankAccount });
            }
            return user;
        }),
        items: createItems(db, donors),
        auctions: createAuctions(db, settings),
        settlement: createSettlement(db, settings),
    };
}

module.exports = { createModels };
