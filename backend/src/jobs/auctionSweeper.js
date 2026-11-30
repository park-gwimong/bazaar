/**
 * Closes auctions when their deadline passes and announces the result.
 * Returns a function that stops the sweeper.
 */
function startAuctionSweeper(models, broadcaster, { intervalMs = 500 } = {}) {
    const timer = setInterval(() => {
        try {
            const closed = models.auctions.closeExpired();
            if (closed.length > 0) broadcaster.auction({ type: 'end' });
        } catch (err) {
            console.error('Failed to close expired auctions:', err);
        }
    }, intervalMs);
    timer.unref();

    return () => clearInterval(timer);
}

module.exports = { startAuctionSweeper };
