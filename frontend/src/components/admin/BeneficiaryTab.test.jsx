import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { api } from '../../api';
import { formatDate } from '../../lib/format';
import { socket } from '../../lib/socket';
import BeneficiaryTab from './BeneficiaryTab';

vi.mock('../../lib/socket', () => ({ socket: { on: vi.fn(), off: vi.fn() } }));
vi.mock('../../api', async () => ({
    ...await vi.importActual('../../api'),
    api: { admin: { getBeneficiaryReport: vi.fn(), beneficiaryCsvUrl: '/api/admin/export/beneficiary.csv' } },
}));

const unpaid = {
    auctionId: 1, title: '머그컵', provider: '김나눔', buyerName: '한가람', price: 10000,
    status: 'UNPAID', reportedAt: null, paidAt: null, confirmedBy: null,
};
const reported = { ...unpaid, auctionId: 2, title: '책', price: 3000, status: 'REPORTED', reportedAt: '2026-12-21T05:20:00Z' };
const paid = { ...unpaid, auctionId: 3, title: '접시', price: 5000, status: 'PAID', paidAt: '2026-12-21T06:00:00Z', confirmedBy: '이하늘' };
const report = {
    beneficiary: '나눔 재단', manager: { id: 7, name: '최담당' },
    totals: { total: 18000, paid: 5000, reported: 3000, unpaid: 10000 }, items: [unpaid, reported, paid],
};
const empty = { ...report, totals: { total: 0, paid: 0, reported: 0, unpaid: 0 }, items: [] };
const open = (data = report) => {
    api.admin.getBeneficiaryReport.mockResolvedValue(data);
    return render(<BeneficiaryTab state={{ totalDonation: 41000 }} />);
};
const emit = (event, payload) => act(async () => {
    const [, listener] = socket.on.mock.calls.find(([name]) => name === event);
    await listener(payload);
});
const expectTotals = () => {
    const totals = within(screen.getByLabelText('기부처 합계'));
    for (const [label, amount] of [
        ['낙찰 총액', '18,000원'], ['입금 확인', '5,000원'], ['확인 대기', '3,000원'], ['입금 전', '10,000원'],
    ]) {
        expect(totals.getByText(label).nextElementSibling.textContent).toBe(amount);
    }
};

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
});

it('shows the beneficiary, manager, payment details and totals without payment actions', async () => {
    open();
    expect(await screen.findByText('나눔 재단')).toBeTruthy();
    expect(screen.getByText('담당자: 최담당')).toBeTruthy();
    expectTotals();
    const row = within(screen.getByRole('row', { name: /머그컵/ }));
    for (const text of ['김나눔', '한가람', '10,000원', '입금 전']) expect(row.getByText(text)).toBeTruthy();
    const pending = screen.getByRole('row', { name: /책/ });
    expect(within(pending).getByText('확인 대기')).toBeTruthy();
    expect(pending.textContent).toContain(formatDate(reported.reportedAt));
    const confirmed = screen.getByRole('row', { name: /접시/ });
    expect(within(confirmed).getByText('입금 확인됨')).toBeTruthy();
    expect(confirmed.textContent).toContain('이하늘');
    expect(confirmed.textContent).toContain(formatDate(paid.paidAt));
    expect(screen.queryByRole('button', { name: /입금 확인$|확인 취소|아직 안 들어왔어요/ })).toBeNull();
});

it('filters rows while keeping all four totals and the full CSV', async () => {
    open();
    const pending = await screen.findByRole('button', { name: '확인 대기' });
    fireEvent.click(pending);
    expect(pending.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('책')).toBeTruthy();
    expect(screen.queryByText('머그컵')).toBeNull();
    expect(screen.queryByText('접시')).toBeNull();
    expectTotals();
    expect(screen.getByRole('link', { name: '기부 내역 내려받기 (CSV)' }).getAttribute('href')).toBe(api.admin.beneficiaryCsvUrl);
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    expect(screen.getByText('머그컵')).toBeTruthy();
    expect(api.admin.getBeneficiaryReport).toHaveBeenCalledTimes(1);
});

it('keeps wins before setup and distinguishes an empty filter from an empty report', async () => {
    open({
        beneficiary: null, manager: null, totals: { total: 5000, paid: 5000, reported: 0, unpaid: 0 },
        items: [{ ...paid, confirmedBy: null }],
    });
    expect(await screen.findByText('운영 설정에서 지정 기부처를 등록해주세요.')).toBeTruthy();
    expect(screen.getByText('담당자: 지정 안 함')).toBeTruthy();
    expect(screen.getByRole('row', { name: /접시/ }).textContent).toContain('운영자');
    fireEvent.click(screen.getByRole('button', { name: '입금 전' }));
    expect(screen.getByText('조건에 맞는 내역이 없어요.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '입금 확인됨' }));
    expect(screen.getByText('접시')).toBeTruthy();
});

it('retries an initial error and only shows an empty state after a successful load', async () => {
    api.admin.getBeneficiaryReport.mockRejectedValueOnce({ response: { data: { error: '기부 내역 조회 실패' } } });
    open(empty);
    expect((await screen.findByRole('alert')).textContent).toBe('기부 내역 조회 실패');
    expect(screen.queryByText('기부처 낙찰 내역이 아직 없어요.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }));
    expect(await screen.findByText('기부처 낙찰 내역이 아직 없어요.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.admin.getBeneficiaryReport).toHaveBeenCalledTimes(2);
});

it('filters all pages and keeps the filter when the auction total changes', async () => {
    const items = Array.from({ length: 20 }, (_, index) => ({ ...unpaid, auctionId: index + 1, price: 1000 }));
    const { rerender } = open({
        ...report, items: [...items, { ...reported, auctionId: 21 }],
        totals: { total: 23000, paid: 0, reported: 3000, unpaid: 20000 },
    });
    expect(await screen.findByRole('button', { name: '기부 내역 더 보기 (20/21)' })).toBeTruthy();
    expect(screen.queryByText('책')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '확인 대기' }));
    expect(screen.getByText('책')).toBeTruthy();
    api.admin.getBeneficiaryReport.mockResolvedValue({ ...report, items: [unpaid, { ...reported, title: '수첩' }, paid] });
    rerender(<BeneficiaryTab state={{ totalDonation: 42000 }} />);
    expect(await screen.findByText('수첩')).toBeTruthy();
    expect(screen.queryByText('머그컵')).toBeNull();
    expectTotals();
});

it('ignores a stale response and keeps the latest report on refresh failure', async () => {
    let finish;
    api.admin.getBeneficiaryReport.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    open();
    expect(screen.getByRole('status')).toBeTruthy();
    await emit('connect');
    await act(async () => finish(empty));
    expect(screen.getByText('머그컵')).toBeTruthy();
    api.admin.getBeneficiaryReport.mockRejectedValueOnce({ response: { data: { error: '갱신 실패' } } });
    await emit('settlement:update');
    expect(screen.getByRole('alert').textContent).toBe('갱신 실패');
    expect(screen.getByText('머그컵')).toBeTruthy();
    await emit('auction:snapshot', { event: { type: 'bid' } });
    expect(api.admin.getBeneficiaryReport).toHaveBeenCalledTimes(3);
    await emit('auction:snapshot', { event: { type: 'end' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(api.admin.getBeneficiaryReport).toHaveBeenCalledTimes(4);
});
