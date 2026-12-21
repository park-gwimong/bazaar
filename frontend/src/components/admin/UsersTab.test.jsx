import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { api } from '../../api';
import { socket } from '../../lib/socket';
import { ToastProvider } from '../common/Toast';
import UsersTab from './UsersTab';

vi.mock('../../lib/socket', () => ({ socket: { on: vi.fn(), off: vi.fn() } }));
vi.mock('../../api', async () => ({
    ...await vi.importActual('../../api'),
    api: { admin: {
        getUsers: vi.fn(), setUserPaid: vi.fn(), setAuctionPaid: vi.fn(), returnPayment: vi.fn(),
        resetUserPin: vi.fn(), settlementCsvUrl: '/api/admin/export/settlement.csv',
    } },
}));

HTMLDialogElement.prototype.showModal ??= function showModal() { this.setAttribute('open', ''); };
HTMLDialogElement.prototype.close ??= function close() { this.removeAttribute('open'); };

const bankAccount = { bank: '나눔은행', account: '111-222', holder: '김나눔' };
const donor = { id: 1, name: '김나눔', donationMode: 'SELF', bankAccount };
const win = {
    auctionId: 1, title: '머그컵', provider: donor.name, donor, price: 10000, status: 'UNPAID',
    adminCanConfirm: true, confirmer: { role: 'ADMIN', name: null }, confirmedBy: null,
};
const reported = { ...win, auctionId: 2, title: '책', price: 3000, status: 'REPORTED', reportedAt: '2026-12-21T05:20:00Z' };
const paid = { ...win, auctionId: 3, title: '접시', price: 5000, status: 'PAID', paidAt: '2026-12-21T06:00:00Z' };
const linked = {
    ...win, auctionId: 4, title: '모자', provider: '이기부', adminCanConfirm: false, confirmer: { role: 'DONOR', name: '이하늘' },
    donor: { ...donor, id: 2, name: '이기부', bankAccount: { ...bankAccount, account: '333-444', holder: '이기부' } },
};
const managed = {
    ...reported, auctionId: 5, title: '가방', provider: '박나눔', adminCanConfirm: false, confirmer: { role: 'MANAGER', name: '최담당' },
    donor: { id: 3, donationMode: 'BENEFICIARY', beneficiary: '나눔터', bankAccount: { ...bankAccount, account: '555-666', holder: '나눔터' } },
};
const confirmed = { ...linked, auctionId: 6, title: '수첩', status: 'PAID', paidAt: paid.paidAt, confirmedBy: '이하늘' };
const buyer = {
    id: 8, name: '한가람', hasPin: true, total: 41000, paidAmount: 15000, unpaidAmount: 26000, reportedAmount: 6000,
    paymentStatus: 'REPORTED', wonItems: [win, reported, paid, linked, managed, confirmed],
};
const open = (users = [buyer]) => {
    api.admin.getUsers.mockResolvedValue({ users });
    return render(<ToastProvider><UsersTab state={{ totalDonation: 41000 }} /></ToastProvider>);
};
const clickDialog = async (label) => {
    const dialog = within(screen.getByRole('dialog'));
    await act(async () => fireEvent.click(dialog.getByRole('button', { name: label })));
};

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
});

it('replaces the button with the confirmer when someone else confirms', async () => {
    const reassigned = { ...confirmed, auctionId: 7, title: '화분', confirmedBy: null };
    open([{ ...buyer, wonItems: [linked, managed, confirmed, reassigned] }]);
    expect(await screen.findByText('기부자 이하늘 님 확인 대기')).toBeTruthy();
    expect(screen.getByText('담당자 최담당 님 확인 대기')).toBeTruthy();
    expect(screen.getByText('이하늘 님이 확인')).toBeTruthy();
    expect(screen.getByText('운영자가 확인')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /입금 확인|확인 취소|아직 안 들어왔어요/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'PIN 초기화' })).toBeTruthy();
});

it('sends only admin-confirmable auctions in bulk and says how many are excluded', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: '전체 입금 확인' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('받는 분이 직접 확인하는 2건은 제외돼요.')).toBeTruthy();
    expect(dialog.getByText(/111-222/)).toBeTruthy();
    expect(dialog.getByText(/13,000원/)).toBeTruthy();
    expect(dialog.queryByText(/333-444|555-666|5,000원/)).toBeNull();
    expect(api.admin.setUserPaid).not.toHaveBeenCalled();

    // The live list can change while the organizer checks the deposit.
    const next = { ...win, auctionId: 7, title: '새 물품' };
    api.admin.getUsers.mockResolvedValue({ users: [{ ...buyer, wonItems: [...buyer.wonItems, next] }] });
    const [, reload] = socket.on.mock.calls.find(([event]) => event === 'settlement:update');
    await act(async () => reload());
    expect(screen.getByText('새 물품')).toBeTruthy();
    expect(dialog.getByText(/13,000원/)).toBeTruthy();
    await clickDialog('전체 확인');
    expect(api.admin.setUserPaid).toHaveBeenCalledWith(buyer.id, true, [1, 2]);
});

it('limits the bulk undo amount, exclusions and ids to paid items', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: '전체 확인 취소' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('받는 분이 직접 확인하는 1건은 제외돼요.')).toBeTruthy();
    expect(dialog.getByText(/111-222/)).toBeTruthy();
    expect(dialog.getByText(/5,000원/)).toBeTruthy();
    expect(dialog.queryByText(/333-444|555-666|13,000원/)).toBeNull();
    await clickDialog('확인 취소');
    expect(api.admin.setUserPaid).toHaveBeenCalledWith(buyer.id, false, [3]);
});

it('filters participants waiting for confirmation', async () => {
    const other = {
        ...buyer, id: 9, name: '김겨울', total: 10000, paidAmount: 0, unpaidAmount: 10000, reportedAmount: 0,
        paymentStatus: 'UNPAID', wonItems: [win],
    };
    open([buyer, other]);
    expect(await screen.findByText(other.name)).toBeTruthy();
    // The server marks the buyer and two items REPORTED even though some other items are paid.
    expect(screen.getAllByText('확인 대기')).toHaveLength(3);
    expect(screen.queryByText('일부 입금')).toBeNull();
    fireEvent.click(screen.getByLabelText('미입금자만 보기'));
    expect(screen.getByText(other.name)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('확인 대기만 보기'));
    expect(screen.getByText(buyer.name)).toBeTruthy();
    expect(screen.queryByText(other.name)).toBeNull();
    expect(screen.getByText('51,000원')).toBeTruthy();
    expect(screen.getByRole('link', { name: /정산표 내려받기/ }).getAttribute('href')).toBe(api.admin.settlementCsvUrl);
});

it('keeps paging, name search and PIN reset available without any wins', async () => {
    const users = Array.from({ length: 21 }, (_, index) => ({
        id: index + 1, name: `참가자 ${index + 1}`, hasPin: true, wonItems: [], paymentStatus: 'NONE',
        total: 0, paidAmount: 0, unpaidAmount: 0, reportedAmount: 0,
    }));
    open(users);
    const more = await screen.findByRole('button', { name: '참가자 더 보기 (20/21)' });
    expect(screen.queryByText('참가자 21')).toBeNull();
    fireEvent.click(more);
    expect(screen.getByText('참가자 21')).toBeTruthy();
    const search = screen.getByLabelText('이름 검색');
    fireEvent.change(search, { target: { value: '21' } });
    fireEvent.click(screen.getByRole('button', { name: 'PIN 초기화' }));
    await clickDialog('초기화');
    expect(api.admin.resetUserPin).toHaveBeenCalledWith(21);
    fireEvent.click(screen.getByRole('button', { name: '이름 검색 지우기' }));
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('button', { name: '참가자 더 보기 (20/21)' })).toBeTruthy();
});

it('returns only an admin-confirmable report and reloads after a permission change', async () => {
    const error = '이 입금은 받는 분이 직접 확인해요. 내역을 새로 불러와주세요.';
    api.admin.returnPayment.mockRejectedValueOnce({ response: { status: 403, data: { error } } });
    open();
    fireEvent.click(await screen.findByRole('button', { name: /아직 안 들어왔어요/ }));
    expect(within(screen.getByRole('dialog')).getByText(/책/)).toBeTruthy();
    await clickDialog('아직 안 들어왔어요');
    expect(api.admin.returnPayment).toHaveBeenCalledWith(2);
    expect(api.admin.getUsers).toHaveBeenCalledTimes(2);
    expect(screen.getByText(error)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('confirms and undoes single items using the auction endpoint', async () => {
    open();
    const confirm = await screen.findByRole('button', { name: '한가람 머그컵 입금 확인' });
    await act(async () => fireEvent.click(confirm));
    expect(api.admin.setAuctionPaid).toHaveBeenCalledWith(1, true);
    fireEvent.click(screen.getByRole('button', { name: '한가람 접시 입금 확인 취소' }));
    await clickDialog('확인 취소');
    expect(api.admin.setAuctionPaid).toHaveBeenCalledWith(3, false);
    expect(api.admin.setUserPaid).not.toHaveBeenCalled();
});
