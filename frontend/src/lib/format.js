export const formatNumber = (value) => Number(value || 0).toLocaleString('ko-KR');

export const formatWon = (value) => `${formatNumber(value)}원`;

/** Seconds -> an explicit duration, keeping the full number of minutes. */
export const formatTime = (seconds) => {
    const safe = Math.max(0, Math.floor(seconds));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return m > 0 ? `${formatNumber(m)}분 ${s}초` : `${s}초`;
};

/** Splits the time until the event into total hours (never days), minutes and seconds, rounded up. */
export const splitCountdown = (milliseconds) => {
    const total = Math.max(0, Math.ceil(milliseconds / 1000));
    return { hours: Math.floor(total / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
};

/** Event countdown: "71시간 59분 9초", dropping the hours in the final hour. */
export const formatStartCountdown = (milliseconds) => {
    const { hours, minutes, seconds } = splitCountdown(milliseconds);
    return hours > 0 ? `${formatNumber(hours)}시간 ${minutes}분 ${seconds}초` : formatTime(minutes * 60 + seconds);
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

/** "2026년 12월 21일 (월) 오후 3:00" in the viewer's time zone. */
export const formatStartTime = (value) => {
    const date = parseServerDate(value);
    if (!date) return '';
    const day = date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
    const weekday = date.toLocaleDateString('ko-KR', { weekday: 'short' });
    const time = date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
    return `${day} (${weekday}) ${time}`;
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
