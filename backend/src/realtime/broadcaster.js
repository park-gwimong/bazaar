const { buildAuctionSnapshot, buildSettings } = require('./snapshot');

/**
 * Pushes state to every connected client. The WebSocket is broadcast-only:
 * clients change things through the REST API, where the session is verified.
 */
function createBroadcaster(io, models) {
    return {
        // Catalogs and donor/admin item lists refresh without exposing account information.
        items() {
            io.emit('items:update');
        },
        // Invalidate authenticated settlement views without broadcasting participant details.
        settlement() {
            io.emit('settlement:update');
        },
        /** Event-wide settings changed (status, title, timers, bank account). */
        settings() {
            io.emit('settings:update', buildSettings(models));
        },

        /**
         * The auction area changed. `event` describes what happened so clients can animate it:
         * { type: 'bid', extended } | { type: 'start' } | { type: 'end' } | { type: 'standby' } | { type: 'timer' }
         */
        auction(event = null) {
            io.emit('auction:snapshot', { ...buildAuctionSnapshot(models), event });
        },
    };
}

module.exports = { createBroadcaster };
