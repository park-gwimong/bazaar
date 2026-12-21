import { describe, expect, it } from 'vitest';
import { formatStartCountdown, formatStartTime, splitCountdown } from './format';

const HOUR = 3600 * 1000;

describe('splitCountdown', () => {
    it('keeps total hours instead of splitting days', () => {
        expect(splitCountdown(72 * HOUR)).toEqual({ hours: 72, minutes: 0, seconds: 0 });
    });

    it('rounds up so it never shows zero before the start, and never goes negative', () => {
        expect(splitCountdown(1)).toEqual({ hours: 0, minutes: 0, seconds: 1 });
        expect(splitCountdown(-5)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
    });
});

describe('formatStartCountdown', () => {
    it.each([
        [1, '1초'],
        [3599_000, '59분 59초'],
        [3599_001, '1시간 0분 0초'],
        [(71 * 3600 + 59 * 60 + 9) * 1000, '71시간 59분 9초'],
        [1234 * HOUR, '1,234시간 0분 0초'],
    ])('formats %i ms as %s', (ms, expected) => {
        expect(formatStartCountdown(ms)).toBe(expected);
    });
});

describe('formatStartTime', () => {
    it('is empty for a missing or unreadable time', () => {
        expect(formatStartTime(null)).toBe('');
        expect(formatStartTime('not a date')).toBe('');
    });
});
