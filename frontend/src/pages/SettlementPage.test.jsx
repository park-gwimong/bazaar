import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { api } from '../api';
import { copyToClipboard } from '../lib/clipboard';
import { socket } from '../lib/socket';
import { ToastProvider } from '../components/common/Toast';
import DemoPage from './DemoPage';
import ParticipantPage from './ParticipantPage';

vi.mock('../lib/clipboard', () => ({ copyToClipboard: vi.fn() }));
vi.mock('../lib/socket', () => ({ socket: { on: vi.fn(), off: vi.fn() } }));
vi.mock('../api', async () => ({
    ...await vi.importActual('../api'),
    api: { getSettlement: vi.fn(), reportPayments: vi.fn(), confirmPayments: vi.fn(), returnPayments: vi.fn() },
}));

HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

const empty = { pay: [], receive: [], isConfirmer: false, pendingCount: 0 };
const donor = { id: 1, name: '김나눔', donationMode: 'SELF', bankAccount: { bank: '나눔은행', account: '123-456', holder: '김나눔' } };
const win = {
    auctionId: 1, title: '머그컵', provider: donor.name, donor, finalPrice: 10000,
    status: 'UNPAID', canReport: true, confirmerRole: 'DONOR', returned: false,
};
const receipt = {
    auctionId: 5, title: '텀블러', provider: donor.name, price: 15000, buyerName: '이하늘',
    role: 'DONOR', own: false, status: 'REPORTED', reportedAt: '2026-12-21T05:20:00Z',
};
const incoming = { ...empty, receive: [receipt], isConfirmer: true, pendingCount: 1 };
const page = (id = 1, path = '/settlement') => (
    <ToastProvider>
        <ParticipantPage path={path} state={{ currentUser: id ? { id, name: donor.name } : null, totalDonation: 0, bazaarStatus: 'ENDED' }} />
    </ToastProvider>
);
const open = (data, hash = '') => {
    window.history.replaceState(null, '', '/settlement' + hash);
    api.getSettlement.mockResolvedValue(data);
    return render(page());
};
const emit = (event, payload) => act(async () => {
    const [, listener] = socket.on.mock.calls.find(([name]) => name === event);
    await listener(payload);
});

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    window.history.replaceState(null, '', '/');
});

describe('/settlement', () => {
    it('reports only the unpaid items shown for that account', async () => {
        const pay = [
            win, { ...win, auctionId: 2, title: '책' },
            { ...win, auctionId: 3, status: 'REPORTED', finalPrice: 7000 },
            { ...win, auctionId: 4, status: 'PAID', canReport: false },
            { ...win, auctionId: 6, donor: { ...donor, id: 2, name: '다른 기부자' } },
        ];
        let finish;
        api.reportPayments.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        open({ ...empty, pay });
        const button = await screen.findByRole('button', { name: /김나눔.*입금했어요/ });
        expect(screen.getByText('30,000원')).toBeTruthy();
        expect(screen.getByText('확인 대기 7,000원')).toBeTruthy();
        fireEvent.click(button);
        fireEvent.click(button);
        expect(api.reportPayments).toHaveBeenCalledTimes(1);
        expect(api.reportPayments).toHaveBeenCalledWith([1, 2], true);
        expect(screen.queryByText('입금 사실을 알렸어요.')).toBeNull();
        await act(async () => finish({ updated: 2 }));
        expect(screen.getByText('입금 사실을 알렸어요.')).toBeTruthy();
    });

    it('hides the report button without a bank account', async () => {
        open({ ...empty, pay: [{ ...win, donor: { ...donor, bankAccount: null }, canReport: false }] });
        expect(await screen.findByText('입금 계좌를 준비하고 있어요. 운영진에게 문의해주세요.')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /입금했어요|계좌 복사/ })).toBeNull();
    });

    it('copies the account shown for the selected payee', async () => {
        copyToClipboard.mockResolvedValueOnce();
        open({ ...empty, pay: [win] });
        fireEvent.click(await screen.findByRole('button', { name: '김나눔 계좌 복사' }));
        expect(copyToClipboard).toHaveBeenCalledWith('나눔은행 123-456 김나눔');
        expect(await screen.findByRole('button', { name: '김나눔 계좌 복사됨' })).toBeTruthy();
    });

    it('shows only the pay section to people who confirm nothing', async () => {
        open({ ...empty, pay: [win] }, '#receive');
        expect(await screen.findByRole('heading', { name: '보낼 돈' })).toBeTruthy();
        expect(screen.queryByRole('link', { name: /보낼 돈|받을 돈/ })).toBeNull();
        expect(screen.getByRole('link', { name: '낙찰 내역' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByText('기부자가 입금을 확인해요.')).toBeTruthy();
    });

    it('confirms a deposit after showing the buyer and amount', async () => {
        open(incoming, '#receive');
        fireEvent.click(await screen.findByRole('button', { name: /이하늘.*입금 확인/ }));
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getByText(/이하늘/)).toBeTruthy();
        expect(dialog.getByText('텀블러')).toBeTruthy();
        expect(dialog.getByText('15,000원')).toBeTruthy();
        expect(api.confirmPayments).not.toHaveBeenCalled();

        // A new win while the dialog is open must not be confirmed with the original deposit.
        api.getSettlement.mockResolvedValue({ ...incoming, receive: [receipt, { ...receipt, auctionId: 6, title: '새 물품', status: 'UNPAID' }] });
        await emit('auction:snapshot', { event: { type: 'end' } });
        expect(screen.getByText('새 물품')).toBeTruthy();
        expect(dialog.queryByText('새 물품')).toBeNull();
        await act(async () => fireEvent.click(dialog.getByRole('button', { name: '입금 확인' })));
        expect(api.confirmPayments).toHaveBeenCalledWith([5], true);
    });

    it('tells the buyer when a report was returned', async () => {
        open({ ...empty, pay: [{ ...win, returned: true }] });
        expect(await screen.findByText('입금이 확인되지 않았어요. 송금 내역을 확인해주세요.')).toBeTruthy();
        expect(screen.getByRole('button', { name: /입금했어요/ })).toBeTruthy();
    });

    it('splits own donations and the shared account for a donor who is also the manager', async () => {
        const own = { ...receipt, buyerName: donor.name, own: true };
        const shared = { ...own, auctionId: 6, title: '가방', role: 'MANAGER', status: 'UNPAID' };
        open({ ...incoming, pay: [win], receive: [own, shared] }, '#receive');
        const mine = within(await screen.findByRole('region', { name: '내 기부 물품' }));
        const managed = within(screen.getByRole('region', { name: '바자회 지정 기부처' }));
        expect(mine.getByText('텀블러')).toBeTruthy();
        expect(mine.getByText('본인 낙찰')).toBeTruthy();
        expect(managed.getByText('가방')).toBeTruthy();
        expect(managed.queryByText('텀블러')).toBeNull();
        expect(screen.getByRole('link', { name: /받을 돈/ }).getAttribute('aria-current')).toBe('page');
        expect(screen.queryByText(donor.bankAccount.account)).toBeNull();

        window.history.replaceState(null, '', '/settlement#pay');
        fireEvent(window, new Event('hashchange'));
        expect(screen.getByRole('link', { name: '보낼 돈' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByText(donor.bankAccount.account)).toBeTruthy();
        expect(screen.queryByText('텀블러')).toBeNull();
        expect(api.getSettlement).toHaveBeenCalledTimes(1);
    });

    it('shows the server message and reloads when the state changed meanwhile', async () => {
        const error = '이미 입금이 확인된 물품이 있어요. 내역을 새로 불러와주세요.';
        api.reportPayments.mockRejectedValueOnce({ response: { status: 409, data: { code: 'PAYMENT_ALREADY_CONFIRMED', error } } });
        open({ ...empty, pay: [win, { ...win, auctionId: 2, status: 'REPORTED' }] });
        const cancel = await screen.findByRole('button', { name: /알림 취소/ });
        api.getSettlement.mockResolvedValue({ ...empty, pay: [{ ...win, status: 'PAID', canReport: false }] });
        fireEvent.click(cancel);
        expect(await screen.findByText(error)).toBeTruthy();
        expect(api.reportPayments).toHaveBeenCalledWith([2], false);
        expect(api.getSettlement).toHaveBeenCalledTimes(2);
        expect(await screen.findByText('입금 확인됨')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /알림 취소/ })).toBeNull();
    });

    it('confirms only the selected items of a buyer', async () => {
        const book = { ...receipt, auctionId: 6, title: '책', price: 8000, status: 'UNPAID', reportedAt: null };
        open({ ...incoming, receive: [receipt, book] }, '#receive');
        fireEvent.click(await screen.findByRole('button', { name: /이하늘.*입금 확인/ }));
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getByRole('checkbox', { name: /텀블러.*15,000원.*확인 대기/ }).checked).toBe(true);
        expect(dialog.getByRole('checkbox', { name: /책.*8,000원.*입금 전/ }).checked).toBe(false);
        expect(dialog.getByText('합계 15,000원')).toBeTruthy();
        api.getSettlement.mockResolvedValue({ ...incoming, receive: [receipt, book, { ...book, auctionId: 9, title: '새 물품' }] });
        await emit('settlement:update');
        expect(dialog.getAllByRole('checkbox')).toHaveLength(2);
        await act(async () => fireEvent.click(dialog.getByRole('button', { name: '입금 확인' })));
        expect(api.confirmPayments).toHaveBeenCalledWith([5], true);
    });

    it('returns only the selected reports', async () => {
        open({ ...incoming, pendingCount: 2, receive: [
            receipt, { ...receipt, auctionId: 6, title: '책', price: 8000 },
            { ...receipt, auctionId: 7, title: '접시', status: 'UNPAID', reportedAt: null },
        ] }, '#receive');
        fireEvent.click(await screen.findByRole('button', { name: /아직 안 들어왔어요/ }));
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
        expect(dialog.queryByText('접시')).toBeNull();
        expect(dialog.getByText('합계 23,000원')).toBeTruthy();
        fireEvent.click(dialog.getByRole('checkbox', { name: /텀블러/ }));
        expect(dialog.getByText('합계 8,000원')).toBeTruthy();
        await act(async () => fireEvent.click(dialog.getByRole('button', { name: '아직 안 들어왔어요' })));
        expect(api.returnPayments).toHaveBeenCalledWith([6]);
    });

    it('disables confirmation when no item is selected', async () => {
        const unpaid = { ...receipt, status: 'UNPAID', reportedAt: null };
        open({ ...incoming, pendingCount: 0, receive: [unpaid, { ...unpaid, auctionId: 6, title: '책' }] }, '#receive');
        fireEvent.click(await screen.findByRole('button', { name: /이하늘.*입금 확인/ }));
        const dialog = within(screen.getByRole('dialog'));
        const boxes = dialog.getAllByRole('checkbox', { checked: true });
        expect(boxes).toHaveLength(2);
        boxes.forEach((box) => fireEvent.click(box));
        const confirm = dialog.getByRole('button', { name: '입금 확인' });
        expect(dialog.getByText('합계 0원')).toBeTruthy();
        expect(confirm.disabled).toBe(true);
        fireEvent.click(confirm);
        expect(api.confirmPayments).not.toHaveBeenCalled();
        fireEvent.click(boxes[0]);
        expect(confirm.disabled).toBe(false);
    });

    it.each([
        ['입금 확인', [5, 6], true],
        ['아직 안 들어왔어요', [5], null],
        ['확인 취소', [7], false],
    ])('limits %s to the applicable items for this buyer', async (label, ids, paid) => {
        open({ ...incoming, receive: [
            receipt,
            { ...receipt, auctionId: 6, title: '책', status: 'UNPAID', reportedAt: null },
            { ...receipt, auctionId: 7, title: '접시', status: 'PAID' },
            { ...receipt, auctionId: 8, buyerName: '다른 사람' },
        ] }, '#receive');
        const button = await screen.findByRole('button', { name: new RegExp(`이하늘.*${label}$`) });
        fireEvent.click(button);
        const dialog = within(screen.getByRole('dialog'));
        expect(dialog.getByText(/이하늘/)).toBeTruthy();
        expect(dialog.getByText(paid === false ? '접시' : '텀블러')).toBeTruthy();
        if (paid) fireEvent.click(dialog.getByRole('checkbox', { name: /책/ }));
        expect(dialog.getByText(paid ? '합계 30,000원' : '15,000원')).toBeTruthy();
        await act(async () => fireEvent.click(dialog.getByRole('button', { name: label })));
        if (paid === null) expect(api.returnPayments).toHaveBeenCalledWith(ids);
        else expect(api.confirmPayments).toHaveBeenCalledWith(ids, paid);
    });

    it('keeps the guest view private and clears the account on a user change', async () => {
        const { rerender } = render(page(null));
        expect(screen.getByText('로그인하면 보낼 돈과 받을 돈을 확인할 수 있어요.')).toBeTruthy();
        expect(api.getSettlement).not.toHaveBeenCalled();
        expect(socket.on).not.toHaveBeenCalled();
        api.getSettlement.mockResolvedValueOnce({ ...incoming, pay: [win] });
        rerender(page());
        expect(await screen.findByText(donor.bankAccount.account)).toBeTruthy();
        expect(screen.getByLabelText('확인할 입금 있음')).toBeTruthy();

        api.getSettlement.mockRejectedValueOnce({ response: { data: { error: '새 계정 조회 실패' } } });
        rerender(page(2));
        expect(screen.queryByText(donor.bankAccount.account)).toBeNull();
        expect(screen.queryByLabelText('확인할 입금 있음')).toBeNull();
        expect(await screen.findByText('새 계정 조회 실패')).toBeTruthy();
        expect(screen.queryByText(donor.bankAccount.account)).toBeNull();
        expect(screen.queryByText('아직 보낼 돈이 없어요.')).toBeNull();
    });

    it('ignores a late response and keeps the latest data on refresh failure', async () => {
        let finish;
        api.getSettlement.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        open({ ...empty, pay: [win] });
        await emit('connect');
        await act(async () => finish(empty));
        expect(screen.getByText(donor.bankAccount.account)).toBeTruthy();
        api.getSettlement.mockRejectedValueOnce({ response: { data: { error: '갱신 실패' } } });
        await emit('settlement:update');
        expect(screen.getByRole('alert').textContent).toBe('갱신 실패');
        expect(screen.getByText(donor.bankAccount.account)).toBeTruthy();
        await act(async () => fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' })));
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('links to pending receipts from history even without wins', async () => {
        api.getSettlement.mockResolvedValue(incoming);
        render(page(1, '/history'));
        expect(await screen.findByText('확인할 입금이 1건 있어요')).toBeTruthy();
        expect(screen.getByRole('link', { name: /받을 돈/ }).getAttribute('href')).toBe('/settlement#receive');
        expect(screen.getByRole('link', { name: '정산하기' }).getAttribute('href')).toBe('/settlement');
        expect(screen.getByText('아직 낙찰된 물품이 없어요.')).toBeTruthy();
        expect(within(screen.getByRole('navigation', { name: '주요 메뉴' })).getAllByRole('link')).toHaveLength(4);
        expect(api.getSettlement).toHaveBeenCalledTimes(1);
    });

    it('keeps bank details off the history page', async () => {
        api.getSettlement.mockResolvedValue({ ...empty, pay: [win] });
        render(page(1, '/history'));
        expect(await screen.findByText(win.title)).toBeTruthy();
        expect(screen.getByText('입금 전')).toBeTruthy();
        expect(screen.queryByText(donor.bankAccount.account)).toBeNull();
        expect(screen.queryByRole('button', { name: /계좌 복사/ })).toBeNull();
    });
});

it('keeps sample reports local and restores them after the paid preview', () => {
    window.history.replaceState(null, '', '/demo#history');
    render(<ToastProvider><DemoPage /></ToastProvider>);
    const pay = within(screen.getByRole('region', { name: '보낼 돈' }));
    const history = within(screen.getByRole('region', { name: '나의 낙찰 내역' }));
    expect(pay.queryByRole('button', { name: /복사/ })).toBeNull();
    expect(pay.getAllByText('예시 계좌 · 송금 불가')).toHaveLength(2);
    fireEvent.click(pay.getByRole('button', { name: /샘플 기부자.*입금했어요/ }));
    expect(history.getByText('확인 대기')).toBeTruthy();
    expect(pay.getByText('확인 대기 12,000원')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: '받는 분이 모두 확인한 후' }));
    expect(history.getAllByText('입금 확인됨')).toHaveLength(3);
    expect(pay.queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '확인 전 · 일부 입금' }));
    fireEvent.click(pay.getByRole('button', { name: /알림 취소/ }));
    expect(history.queryByText('확인 대기')).toBeNull();
    expect(api.getSettlement).not.toHaveBeenCalled();
    expect(api.reportPayments).not.toHaveBeenCalled();
    expect(socket.on).not.toHaveBeenCalled();
});
