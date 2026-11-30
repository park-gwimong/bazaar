/**
 * Small in-memory limiter for failed login attempts.
 * After `max` failures within `windowMs`, the key is blocked until the window passes.
 */
function createAttemptLimiter({ max, windowMs }) {
    const failures = new Map(); // key -> timestamps of recent failures

    const recent = (key, now) => {
        const list = (failures.get(key) || []).filter((time) => now - time < windowMs);
        if (list.length > 0) failures.set(key, list);
        else failures.delete(key);
        return list;
    };

    return {
        isBlocked: (key, now = Date.now()) => recent(key, now).length >= max,
        recordFailure(key, now = Date.now()) {
            failures.set(key, [...recent(key, now), now]);
        },
        reset: (key) => failures.delete(key),
    };
}

module.exports = { createAttemptLimiter };
