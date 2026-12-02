export const formatNumber = (value) => Number(value || 0).toLocaleString('ko-KR');

export const formatWon = (value) => `${formatNumber(value)}원`;

/** Seconds -> an explicit duration, keeping the full number of minutes. */
export const formatTime = (seconds) => {
    const safe = Math.max(0, Math.floor(seconds));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return m > 0 ? `${formatNumber(m)}분 ${s}초` : `${s}초`;
};

/** Event countdown: total hours and minutes, with seconds only in the final hour. */
export const formatStartCountdown = (milliseconds) => {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    if (seconds < 3600) return formatTime(seconds);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${formatNumber(hours)}시간 ${minutes}분`;
};

/**
 * Parses a server timestamp. Older rows were written by SQLite as "YYYY-MM-DD HH:MM:SS" in UTC
 * without a zone marker, which browsers would otherwise read as local time.
 */
export const parseServerDate = (value) => {
    if (!value) return null;
    const text = String(value);
    const iso = text.includes('T') ? text : `${text.replace(' ', 'T')}Z`;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDate = (value) => {
    const date = parseServerDate(value);
    return date ? date.toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
};

/** ISO string -> value for <input type="datetime-local"> in the viewer's time zone. */
export const toLocalInputValue = (iso) => {
    const date = parseServerDate(iso);
    if (!date) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
};
