import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import ScheduledIntro from './ScheduledIntro';

const NOW = Date.parse('2026-12-21T06:00:00.000Z');
const startsIn = (seconds) => new Date(NOW + seconds * 1000).toISOString();
const label = () => screen.getByRole('timer').getAttribute('aria-label');
const cells = () => [...screen.getByRole('timer').querySelectorAll('.countdown-value')].map((cell) => cell.textContent);
const advance = (ms) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('ScheduledIntro', () => {
    it('ticks every second', () => {
        render(<ScheduledIntro eventTitle="연말 바자회" startTime={startsIn(71 * 3600 + 59 * 60 + 9)} clockOffset={0} />);
        expect(screen.getByRole('heading', { level: 1, name: /연말 바자회,\s*곧 시작돼요/ })).toBeTruthy();
        expect(label()).toBe('바자회 시작까지 총 71시간 59분 9초 남음');
        expect(cells()).toEqual(['71', '59', '09']);

        advance(1000);
        expect(label()).toBe('바자회 시작까지 총 71시간 59분 8초 남음');
        expect(cells()).toEqual(['71', '59', '08']);
    });

    it('keeps the hour cell in the final hour and separates thousands', () => {
        const { rerender } = render(<ScheduledIntro eventTitle="연말 바자회" startTime={startsIn(65)} clockOffset={0} />);
        expect(cells()).toEqual(['00', '01', '05']);
        rerender(<ScheduledIntro eventTitle="연말 바자회" startTime={startsIn(1234 * 3600)} clockOffset={0} />);
        expect(cells()).toEqual(['1,234', '00', '00']);
    });

    it('waits for the organizers once the time has passed', () => {
        render(<ScheduledIntro eventTitle="연말 바자회" startTime={startsIn(2)} clockOffset={0} />);
        advance(2250);
        expect(screen.queryByRole('timer')).toBeNull();
        expect(screen.getByText('곧 시작합니다')).toBeTruthy();
    });

    it('follows the server clock when the device clock is wrong', () => {
        render(<ScheduledIntro eventTitle="연말 바자회" startTime={startsIn(300)} clockOffset={60_000} />);
        expect(cells()).toEqual(['00', '04', '00']);
    });

    it.each([[null], ['not a date']])('shows only a notice when the start time is %s', (startTime) => {
        render(<ScheduledIntro eventTitle="연말 바자회" startTime={startTime} clockOffset={0} />);
        expect(screen.getByText('시작 시간을 준비하고 있어요')).toBeTruthy();
        expect(screen.queryByRole('timer')).toBeNull();
        expect(screen.queryByText(/시작 예정/)).toBeNull();
    });
});
