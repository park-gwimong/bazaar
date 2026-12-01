import React, { useState } from 'react';
import { api } from '../../api';
import useMyDonor from '../../hooks/useMyDonor';
import Form from '../common/Form';
import DonorFields, { EMPTY_DONOR, toPayload } from '../common/DonorFields';
import { useToast } from '../common/Toast';

export default function MyDonorSection({ user, onBusyChange }) {
    const { donor, setDonor, beneficiaryName, error, retry } = useMyDonor();
    const [form, setForm] = useState(EMPTY_DONOR);
    const [editing, setEditing] = useState(false);
    const toast = useToast();
    const edit = () => {
        setForm(donor ? { name: donor.name, donationMode: donor.donationMode || '', bankAccount: donor.bankAccount || EMPTY_DONOR.bankAccount } : { ...EMPTY_DONOR, name: user.name });
        setEditing(true);
    };
    const save = async () => {
        onBusyChange(true);
        try {
            const data = await (donor ? api.updateMyDonor(toPayload(form)) : api.createMyDonor(toPayload(form)));
            setDonor(data.donor);
            setEditing(false);
            toast.success(donor ? '내 기부자 정보를 저장했어요.' : '기부자로 등록했어요. 이제 물품을 직접 등록할 수 있어요.');
        } finally { onBusyChange(false); }
    };
    return <section className="panel p-4 sm:p-5 mb-7 space-y-4" aria-labelledby="my-donor-title">
        <h3 id="my-donor-title" className="font-bold">내 기부자 정보</h3>
        {error ? <div className="notice notice-error flex-col"><p role="alert">{error}</p><button className="btn btn-secondary" onClick={retry}>다시 불러오기</button></div> : donor === undefined ? <p role="status" className="text-sm text-gray-500">기부자 정보를 불러오고 있어요...</p> : editing ? <Form noValidate onSubmit={save}>
            <DonorFields form={form} onChange={setForm} designatedBeneficiary={beneficiaryName ? { name: beneficiaryName } : null} />
            <p className="field-help">기부자 이름은 물품에 표시돼요. 로그인 이름은 아래에서 따로 변경할 수 있어요. 계좌는 운영진과 해당 물품 낙찰자에게 안내돼요.</p>
            <div className="flex flex-wrap gap-2"><button className="btn btn-primary">{donor ? '기부자 정보 저장' : '기부자 등록 완료'}</button><button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>취소</button></div>
        </Form> : <>
            {donor ? <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2"><strong className="break-words">{donor.name}</strong><span className={`badge ${donor.donationMode ? 'badge-blue' : 'badge-amber'}`}>{donor.donationMode === 'SELF' ? '자체 기부' : donor.donationMode === 'BENEFICIARY' ? '기부처에 기부' : '기부 방식 설정 필요'}</span></div>
                {donor.donationMode === 'SELF' && donor.bankAccount && <p className="text-sm text-gray-600 break-all">{donor.bankAccount.bank} {donor.bankAccount.account} · {donor.bankAccount.holder}</p>}
                {donor.donationMode === 'BENEFICIARY' && <p className="text-sm text-gray-600 break-words">바자회 지정 기부처: {beneficiaryName || '운영진이 등록 중이에요.'}</p>}
                <p className="field-help">물품은 기부 물품 메뉴에서 등록하고 확인할 수 있어요. 입금 계좌 변경은 낙찰자 안내에도 반영돼요.</p>
            </div> : <p className="text-sm text-gray-500">물품도 기부하고 싶으신가요? 현재 계정으로 기부자 등록을 추가할 수 있어요. 운영진이 이미 등록했다면 계정 연결을 요청해주세요.</p>}
            <div className="flex flex-wrap gap-2"><button className="btn btn-soft" onClick={edit}>{donor ? '내 기부자 정보 수정' : '기부자로도 등록하기'}</button>{donor && <a href="/items/mine" className="btn btn-secondary">내 기부 물품 보기</a>}</div>
        </>}
    </section>;
}
