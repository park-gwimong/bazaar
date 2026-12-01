import React, { useId } from 'react';

export const EMPTY_DONOR = { name: '', donationMode: 'SELF', bankAccount: { bank: '', account: '', holder: '' } };
export const toPayload = (form) => ({ name: form.name, donationMode: form.donationMode, ...(form.donationMode === 'SELF' ? { bankAccount: form.bankAccount } : {}) });

export default function DonorFields({ form, onChange, designatedBeneficiary, showName = true }) {
    const id = useId();
    const set = (key) => (event) => onChange({ ...form, [key]: event.target.value });
    const setBank = (key) => (event) => onChange({ ...form, bankAccount: { ...form.bankAccount, [key]: event.target.value } });
    return <>
        {showName && <div>
            <label htmlFor={`${id}-name`} className="field-label">기부자 이름</label>
            <input id={`${id}-name`} className="field" value={form.name} onChange={set('name')} maxLength={50} placeholder="이름 또는 단체명" aria-describedby={`${id}-name-help`} required />
            <p id={`${id}-name-help`} className="field-help">같은 이름은 한 번만 등록해요. 동명이인은 소속 등으로 구분해주세요.</p>
        </div>}
        <fieldset>
            <legend className="field-label">기부 방식</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                    { value: 'SELF', title: '자체 기부', description: '기부자가 직접 기부해요.' },
                    { value: 'BENEFICIARY', title: '기부처에 기부', description: '바자회 지정 기부처에 기부해요.' },
                ].map((option) => <label key={option.value} className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer ${form.donationMode === option.value ? 'border-primary bg-primary/5' : 'border-gray-200'}`}>
                    <input className="mt-1 accent-primary shrink-0" type="radio" name={`${id}-mode`} aria-label={option.title} value={option.value} checked={form.donationMode === option.value} onChange={set('donationMode')} required />
                    <span><span className="block font-bold text-sm">{option.title}</span><span className="block text-sm text-gray-500 mt-1">{option.description}</span></span>
                </label>)}
            </div>
        </fieldset>
        {form.donationMode === 'BENEFICIARY' && <div className="notice flex-col">
            <p className="font-semibold">{designatedBeneficiary ? `바자회 지정 기부처: ${designatedBeneficiary.name}` : '바자회에서 지정한 기부처에 기부해요.'}</p>
            <p>기부처와 계좌는 바자회 운영진이 등록해요. 기부자는 이 방식만 선택하면 돼요.</p>
        </div>}
        {form.donationMode === 'SELF' && <div className="bg-gray-50 rounded-2xl p-4 sm:p-5 space-y-4">
            <div><h3 className="font-bold">기부자 입금 계좌</h3><p className="field-help">이 기부자의 물품을 낙찰받은 참가자에게 안내할 계좌예요.</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label htmlFor={`${id}-bank`} className="field-label">은행명</label><input id={`${id}-bank`} className="field" value={form.bankAccount.bank} onChange={setBank('bank')} maxLength={30} placeholder="은행명 입력" required /></div>
                <div><label htmlFor={`${id}-holder`} className="field-label">예금주</label><input id={`${id}-holder`} className="field" value={form.bankAccount.holder} onChange={setBank('holder')} maxLength={30} placeholder="예금주 입력" required /></div>
            </div>
            <div><label htmlFor={`${id}-account`} className="field-label">계좌번호</label><input id={`${id}-account`} className="field font-mono" value={form.bankAccount.account} onChange={setBank('account')} maxLength={40} placeholder="계좌번호 입력" required /></div>
        </div>}
    </>;
}
