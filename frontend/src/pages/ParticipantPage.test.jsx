import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '../components/common/Toast';
import ParticipantPage from './ParticipantPage';

vi.mock('../lib/socket', () => ({ socket: { on: vi.fn(), off: vi.fn() } }));
vi.mock('../api', () => ({
    api: { getSettlement: vi.fn().mockResolvedValue({ pay: [], receive: [], isConfirmer: false, pendingCount: 0 }) },
    errorMessage: () => '', errorCode: () => null,
}));

// jsdom has no modal dialogs or popovers.
HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
HTMLElement.prototype.showPopover ??= function showPopover() {};
HTMLElement.prototype.hidePopover ??= function hidePopover() {};

const page = (state) => (
    <ToastProvider>
        <ParticipantPage
            path="/auction"
            state={{
                bazaarStatus: 'SCHEDULED', eventTitle: '연말 바자회', clockOffset: 0, totalDonation: 0, currentUser: null,
                startTime: new Date(Date.now() + 2 * 3600 * 1000).toISOString(), ...state,
            }}
            lastEvent={null} refresh={() => {}} setUser={() => {}}
        />
    </ToastProvider>
);

afterEach(cleanup);

describe('/auction before the event', () => {
    it('shows guests the countdown together with registration', () => {
        const { rerender } = render(page());
        expect(screen.getByRole('timer')).toBeTruthy();
        expect(screen.getByRole('button', { name: '참여자로 등록하기' })).toBeTruthy();
        expect(screen.getByRole('button', { name: '기부자로 등록하기' })).toBeTruthy();
        expect(screen.getByRole('button', { name: '로그인하기' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: '먼저 로그인해주세요' })).toBeNull();
        expect(screen.queryByRole('heading', { name: '미리 등록하고 함께해요' })).toBeNull();

        rerender(page({ bazaarStatus: 'LIVE' }));
        expect(screen.getByRole('heading', { name: '먼저 로그인해주세요' })).toBeTruthy();
    });

    it('keeps a half-filled registration when the event starts', () => {
        const { rerender } = render(page());
        fireEvent.click(screen.getByRole('button', { name: '참여자로 등록하기' }));
        fireEvent.change(document.getElementById('enter-name'), { target: { value: '김나눔' } });

        rerender(page({ bazaarStatus: 'LIVE' }));
        expect(screen.queryByRole('timer')).toBeNull();
        expect(document.getElementById('enter-name').value).toBe('김나눔');
    });

    it('replaces the countdown for participants as soon as the event starts', () => {
        const currentUser = { id: 1, name: '김나눔' };
        const { rerender } = render(page({ currentUser }));
        expect(screen.getByRole('timer')).toBeTruthy();

        rerender(page({ currentUser, bazaarStatus: 'LIVE' }));
        expect(screen.queryByRole('timer')).toBeNull();
        expect(screen.getByText('다음 경매를 준비하고 있어요')).toBeTruthy();
    });
});
