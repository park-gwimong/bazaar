/**
 * Builds the payloads sent to clients, both over REST and over WebSocket.
 * Clients never patch state themselves: every change ships a complete snapshot,
 * so a client that missed events (locked phone, flaky Wi-Fi) only needs the next one.
 */

/** The live auction area: what is running, what is next, and the last result. */
function buildAuctionSnapshot(models) {
    const activeAuction = models.auctions.getActive();
    const standbyItem = activeAuction ? null : models.auctions.getStandbyItem();
    const lastResult = activeAuction || standbyItem ? null : models.auctions.getLastResult();

    return {
        // Lets clients correct for a wrong device clock when showing the countdown.
        serverTime: Date.now(),
        activeAuction,
        standbyItem,
        lastResult,
        totalDonation: models.settlement.totalDonation(),
    };
}

/** Event-wide settings. Bank details stay behind authenticated endpoints. */
function buildSettings(models) {
    return { serverTime: Date.now(), ...models.settings.getPublic(), designatedBeneficiaryName: models.settings.getDesignatedBeneficiary()?.name || '' };
}

/** Everything a client needs on load or reconnect. */
function buildFullState(models, session = {}) {
    return {
        ...buildSettings(models),
        ...buildAuctionSnapshot(models),
        currentUser: session.userId ? models.users.get(session.userId) : null,
        isAdmin: !!session.isAdmin,
    };
}

module.exports = { buildAuctionSnapshot, buildSettings, buildFullState };
