import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { api } from '../../api';
import { ToastProvider } from '../common/Toast';
import SettingsTab from './SettingsTab';

vi.mock('../../api', async () => ({
    ...await vi.importActual('../../api'),
    api: { admin: { getSettings: vi.fn(), getUsers: vi.fn(), updateSettings: vi.fn() } },
}));

const state = { bazaarStatus: 'SCHEDULED', eventTitle: '바자회', auctionDuration: 60, bidIncrement: 1000 };
const manager = { id: 7, name: '김나눔' };
const beneficiary = { name: '나눔터', bankAccount: { bank: '나눔은행', account: '123-456', holder: '나눔터' } };
const open = (beneficiaryManager = null, designatedBeneficiary = beneficiary) => {
    api.admin.getSettings.mockResolvedValue({ settings: { designatedBeneficiary, beneficiaryManager } });
    api.admin.getUsers.mockResolvedValue({ users: [manager, { id: 8, name: '박하늘' }] });
    return render(<ToastProvider><SettingsTab state={state} /></ToastProvider>);
};
const save = () => act(async () => fireEvent.click(screen.getByRole('button', { name: '지정 기부처 저장' })));

afterEach(() => {
    cleanup();
    vi.resetAllMocks();
});

it('saves the selected manager together with the beneficiary', async () => {
    open();
    const select = await screen.findByRole('combobox', { name: '기부처 담당자' });
    expect(select.options[0].textContent).toBe('지정 안 함 (운영자가 확인)');
    expect(select.value).toBe('');
    fireEvent.change(select, { target: { value: '7' } });
    await save();
    expect(api.admin.updateSettings).toHaveBeenCalledWith({
        designatedBeneficiary: beneficiary, beneficiaryManagerUserId: 7,
    });
});

it('sends null when no manager is selected', async () => {
    open(manager);
    const select = await screen.findByRole('combobox', { name: '기부처 담당자' });
    expect(select.value).toBe('7');
    fireEvent.change(select, { target: { value: '' } });
    await save();
    expect(api.admin.updateSettings).toHaveBeenCalledWith({
        designatedBeneficiary: beneficiary, beneficiaryManagerUserId: null,
    });
});

it('keeps the manager when setting up the beneficiary for the first time', async () => {
    open(manager, null);
    expect((await screen.findByLabelText('기부처 담당자')).value).toBe('7');
    const { bank, account, holder } = beneficiary.bankAccount;
    for (const [label, value] of [
        ['지정 기부처 이름', beneficiary.name], ['기부처 은행명', bank], ['기부처 계좌번호', account], ['기부처 예금주', holder],
    ]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    await save();
    expect(api.admin.updateSettings).toHaveBeenCalledWith({
        designatedBeneficiary: beneficiary, beneficiaryManagerUserId: 7,
    });
});

it('offers a retry instead of saving without the account list', async () => {
    api.admin.getUsers.mockRejectedValueOnce({ response: { data: { error: '계정 조회 실패' } } });
    open(manager);
    expect((await screen.findByRole('alert')).textContent).toBe('계정 조회 실패');
    expect(screen.queryByRole('button', { name: '지정 기부처 저장' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '기부처 다시 불러오기' }));
    expect((await screen.findByLabelText('기부처 담당자')).value).toBe('7');
    expect(api.admin.getUsers).toHaveBeenCalledTimes(2);
});
