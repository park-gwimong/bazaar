const { buildAuctionSnapshot, buildSettings } = require('./snapshot');

/**
 * Pushes state to every connected client. The WebSocket is broadcast-only:
 * clients change things through the REST API, where the session is verified.
 */
function createBroadcaster(io, models) {
    return {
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
